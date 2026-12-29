import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import { getPagination, paginatedResponse } from "../../utils/paginate.js";
import { logActivity } from "../../utils/activityLog.js";
import { notifyUser } from "../../utils/notify.js";
import { sendMail } from "../email/mailer.js";
import { enrollmentStatusEmail } from "../email/templates.js";
import * as coursesQueries from "../courses/courses.queries.js";
import * as usersQueries from "../users/users.queries.js";
import * as enrollmentsQueries from "./enrollments.queries.js";
import * as quizzesQueries from "../quizzes/quizzes.queries.js";
import { issueCertificateForStudent } from "../certificates/certificates.controller.js";
import { checkAndMaybeIssueSpecializationCertificates } from "../learningPaths/learningPaths.controller.js";
import { recordActivity } from "../gamification/gamification.controller.js";

/**
 * The single shared "is this course actually finished?" check - every
 * published lesson completed, every lesson quiz in the course passed, AND
 * (when the course sets a duration_hours estimate) enough study time logged.
 * Used by completeLesson, the quiz module after a passing attempt, and
 * trackTime below - any of these can be the last thing standing between a
 * student and their certificate.
 */
export async function checkAndMaybeIssueCertificate({ enrollment, course, studentId }) {
    if (enrollment.status === "completed") return enrollment;

    const [totalLessons, completedLessons, quizzesPassed] = await Promise.all([
        enrollmentsQueries.countPublishedLessonsInCourse(course.id),
        enrollmentsQueries.countCompletedLessonsForEnrollment(enrollment.id),
        quizzesQueries.allQuizzesPassedForCourse(course.id, studentId)
    ]);

    const requiredMinutes = course.duration_hours ? Math.round(course.duration_hours * 60) : 0;
    const enoughTimeSpent = enrollment.time_spent_minutes >= requiredMinutes;

    if (totalLessons > 0 && completedLessons >= totalLessons && quizzesPassed && enoughTimeSpent) {
        const updated = await enrollmentsQueries.markEnrollmentCompleted(enrollment.id);
        await issueCertificateForStudent({ course, studentId });
        await checkAndMaybeIssueSpecializationCertificates({ studentId, courseId: course.id });
        return updated;
    }
    return enrollment;
}

const ADMIN_ROLES = ["admin", "super_admin"];
const isAdmin = (role) => ADMIN_ROLES.includes(role);

async function assertCanManageCourseEnrollments(course, user) {
    if (isAdmin(user.role)) return;
    if (course.instructor_id !== user.id) {
        throw new AppError(403, "You do not have permission to manage enrollments for this course");
    }
}

async function notifyEnrollmentStatus(enrollment, status, reason) {
    const [student, course] = await Promise.all([
        usersQueries.findSafeUserById(enrollment.student_id),
        coursesQueries.findCourseById(enrollment.course_id)
    ]);
    if (!student || !course) return;

    await sendMail({
        to: student.email,
        ...enrollmentStatusEmail({ name: student.name, courseTitle: course.title, status, reason })
    }).catch((error) => console.error("Failed to send enrollment status email:", error.message));

    await notifyUser({
        userId: student.id,
        type: "enrollment",
        title: status === "approved" ? "Enrollment confirmed" : "Enrollment request update",
        message: status === "approved"
            ? `You're enrolled in "${course.title}"`
            : (reason || `Your enrollment request for "${course.title}" was not approved`)
    });
}

export const enroll = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.id);
    if (!course || course.status !== "published") {
        throw new AppError(404, "Course not found");
    }
    if (Number(course.price) > 0) {
        throw new AppError(409, "This course requires payment - submit your proof of payment instead of enrolling directly");
    }

    let desiredStatus = course.requires_enrollment_approval ? "pending" : "approved";
    if (course.capacity) {
        const approvedCount = await enrollmentsQueries.countApprovedEnrollments(course.id);
        if (approvedCount >= course.capacity) {
            desiredStatus = "waitlisted";
        }
    }

    const existing = await enrollmentsQueries.findEnrollment(req.user.id, course.id);

    let enrollment;
    if (!existing) {
        enrollment = await enrollmentsQueries.createEnrollment({
            studentId: req.user.id,
            courseId: course.id,
            status: desiredStatus
        });
    } else if (["pending", "approved", "completed", "waitlisted"].includes(existing.status)) {
        throw new AppError(409, "You are already enrolled in this course");
    } else {
        // Re-enrolling after a previous cancellation/rejection updates the same row,
        // since UNIQUE(student_id, course_id) blocks a second insert (PROJECT_PLAN.md §9.11).
        enrollment = await enrollmentsQueries.reactivateEnrollment(existing.id, desiredStatus);
    }

    if (desiredStatus === "approved") {
        await notifyEnrollmentStatus(enrollment, "approved");
    }

    res.status(201).json({ success: true, data: enrollment });
});

/**
 * Called whenever an approved seat frees up (a student cancels). Promotes the
 * oldest waitlisted enrollment into the course's normal approval flow - not
 * auto-approved, just no longer blocked by capacity, mirroring the
 * desiredStatus logic in enroll() above.
 */
export async function promoteFromWaitlist(course) {
    const next = await enrollmentsQueries.getOldestWaitlisted(course.id);
    if (!next) return;

    const desiredStatus = course.requires_enrollment_approval ? "pending" : "approved";
    const updated = await enrollmentsQueries.setEnrollmentStatus(next.id, { status: desiredStatus });

    if (desiredStatus === "approved") {
        await notifyEnrollmentStatus(updated, "approved");
    } else {
        await notifyUser({
            userId: updated.student_id,
            type: "enrollment",
            title: "A seat opened up!",
            message: `A spot in "${course.title}" is now open - your enrollment request is pending approval.`
        });
    }
}

export const listMyEnrollments = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const { rows, total } = await enrollmentsQueries.listEnrollmentsForStudent({
        studentId: req.user.id,
        limit,
        offset,
        status: req.query.status || null,
        search: req.query.search?.trim() || null,
        dateFrom: req.query.dateFrom,
        dateTo: req.query.dateTo
    });
    const withProgress = rows.map((row) => ({
        ...row,
        percent_complete: row.total_lessons > 0 ? Math.round((row.completed_lessons / row.total_lessons) * 100) : 0
    }));
    res.json(paginatedResponse(withProgress, total, page, limit));
});

export const listCourseEnrollments = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    await assertCanManageCourseEnrollments(course, req.user);

    const { page, limit, offset } = getPagination(req.query);
    const [{ rows, total }, totalLessons] = await Promise.all([
        enrollmentsQueries.listEnrollmentsForCourse({
            courseId: course.id,
            limit,
            offset,
            status: req.query.status || null
        }),
        enrollmentsQueries.countPublishedLessonsInCourse(course.id)
    ]);

    const withProgress = rows.map((row) => ({
        ...row,
        percent_complete: totalLessons > 0 ? Math.round((row.completed_lessons / totalLessons) * 100) : 0
    }));

    res.json(paginatedResponse(withProgress, total, page, limit));
});

async function loadEnrollmentWithCourse(id) {
    const enrollment = await enrollmentsQueries.findEnrollmentById(id);
    if (!enrollment) {
        throw new AppError(404, "Enrollment not found");
    }
    const course = await coursesQueries.findCourseById(enrollment.course_id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    return { enrollment, course };
}

export const approveEnrollment = asyncHandler(async (req, res) => {
    const { enrollment, course } = await loadEnrollmentWithCourse(req.params.id);
    await assertCanManageCourseEnrollments(course, req.user);

    if (enrollment.status !== "pending") {
        throw new AppError(409, "Only a pending enrollment can be approved");
    }

    const updated = await enrollmentsQueries.setEnrollmentStatus(enrollment.id, {
        status: "approved",
        approvedBy: req.user.id
    });

    await logActivity({
        userId: req.user.id,
        action: "enrollment.approve",
        entityType: "enrollment",
        entityId: enrollment.id,
        req
    });
    await notifyEnrollmentStatus(updated, "approved");

    res.json({ success: true, data: updated });
});

export const rejectEnrollment = asyncHandler(async (req, res) => {
    const { enrollment, course } = await loadEnrollmentWithCourse(req.params.id);
    await assertCanManageCourseEnrollments(course, req.user);

    if (enrollment.status !== "pending") {
        throw new AppError(409, "Only a pending enrollment can be rejected");
    }

    const updated = await enrollmentsQueries.setEnrollmentStatus(enrollment.id, {
        status: "rejected",
        approvedBy: req.user.id
    });

    await logActivity({
        userId: req.user.id,
        action: "enrollment.reject",
        entityType: "enrollment",
        entityId: enrollment.id,
        metadata: { reason: req.body.reason },
        req
    });
    await notifyEnrollmentStatus(updated, "rejected", req.body.reason);

    res.json({ success: true, data: updated });
});

export const cancelEnrollment = asyncHandler(async (req, res) => {
    const enrollment = await enrollmentsQueries.findEnrollmentById(req.params.id);
    if (!enrollment) {
        throw new AppError(404, "Enrollment not found");
    }
    if (enrollment.student_id !== req.user.id) {
        throw new AppError(403, "You can only cancel your own enrollment");
    }
    if (!["pending", "approved", "waitlisted"].includes(enrollment.status)) {
        throw new AppError(409, "This enrollment can no longer be cancelled");
    }

    const wasApproved = enrollment.status === "approved";
    const updated = await enrollmentsQueries.setEnrollmentStatus(enrollment.id, { status: "cancelled" });

    // Only an approved enrollment ever counted toward capacity - cancelling a
    // pending/waitlisted one frees nothing, so there's no seat to promote into.
    if (wasApproved) {
        const course = await coursesQueries.findCourseById(enrollment.course_id);
        if (course && course.capacity) {
            await promoteFromWaitlist(course);
        }
    }

    res.json({ success: true, data: updated });
});

// --- progress ---

export const completeLesson = asyncHandler(async (req, res) => {
    const lesson = await coursesQueries.findLessonById(req.params.id);
    if (!lesson) {
        throw new AppError(404, "Lesson not found");
    }

    const enrollment = await enrollmentsQueries.findEnrollment(req.user.id, lesson.course_id);
    if (!enrollment || !enrollmentsQueries.hasCourseAccess(enrollment)) {
        throw new AppError(403, "You must be enrolled in this course to track progress");
    }

    if (lesson.release_at && new Date(lesson.release_at) > new Date()) {
        throw new AppError(403, "This lesson is not available yet");
    }

    await enrollmentsQueries.upsertLessonProgress({
        enrollmentId: enrollment.id,
        lessonId: lesson.id,
        status: "completed"
    });

    const [totalLessons, completedLessons] = await Promise.all([
        enrollmentsQueries.countPublishedLessonsInCourse(lesson.course_id),
        enrollmentsQueries.countCompletedLessonsForEnrollment(enrollment.id)
    ]);

    let finalEnrollment = enrollment;
    const course = await coursesQueries.findCourseById(lesson.course_id);
    if (course) {
        finalEnrollment = await checkAndMaybeIssueCertificate({ enrollment, course, studentId: req.user.id });
    }
    // Runs last so this lesson's own course-completion (and any certificate
    // it just triggered) is already reflected when badges are checked.
    await recordActivity(req.user.id);

    res.json({
        success: true,
        data: {
            enrollment: finalEnrollment,
            percentComplete: totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0
        }
    });
});

export const getProgress = asyncHandler(async (req, res) => {
    const { enrollment, course } = await loadEnrollmentWithCourse(req.params.id);

    const isOwner = enrollment.student_id === req.user.id;
    if (!isOwner) {
        await assertCanManageCourseEnrollments(course, req.user);
    }

    const [lessons, totalLessons, completedLessons] = await Promise.all([
        enrollmentsQueries.listProgressForEnrollment(enrollment.id),
        enrollmentsQueries.countPublishedLessonsInCourse(course.id),
        enrollmentsQueries.countCompletedLessonsForEnrollment(enrollment.id)
    ]);

    res.json({
        success: true,
        data: {
            enrollment,
            course: {
                title: course.title,
                description: course.description,
                level: course.level,
                totalLessons
            },
            lessons,
            percentComplete: totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0,
            timeSpentMinutes: enrollment.time_spent_minutes,
            requiredMinutes: course.duration_hours ? Math.round(course.duration_hours * 60) : null
        }
    });
});

/**
 * A heartbeat the student's course player pings roughly once a minute while
 * the page is open and visible, crediting one minute of study time - the
 * simplest reliable way to track "time spent" without instrumenting video
 * playback directly. Rate-limited server-side so rapid-fire calls can't
 * inflate it.
 */
export const trackTime = asyncHandler(async (req, res) => {
    const enrollment = await enrollmentsQueries.findEnrollmentById(req.params.id);
    if (!enrollment) {
        throw new AppError(404, "Enrollment not found");
    }
    if (enrollment.student_id !== req.user.id) {
        throw new AppError(403, "You can only track your own study time");
    }
    if (!enrollmentsQueries.hasCourseAccess(enrollment)) {
        throw new AppError(403, "This enrollment isn't active");
    }

    const lastTracked = enrollment.last_tracked_at ? new Date(enrollment.last_tracked_at).getTime() : 0;
    if (Date.now() - lastTracked < 55_000) {
        return res.json({ success: true, data: { timeSpentMinutes: enrollment.time_spent_minutes } });
    }

    const updated = await enrollmentsQueries.trackTime(enrollment.id, 1);

    const course = await coursesQueries.findCourseById(enrollment.course_id);
    const finalEnrollment = course
        ? await checkAndMaybeIssueCertificate({ enrollment: updated, course, studentId: req.user.id })
        : updated;
    await recordActivity(req.user.id);

    res.json({ success: true, data: { timeSpentMinutes: finalEnrollment.time_spent_minutes } });
});
