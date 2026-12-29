import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import slugify from "../../utils/slugify.js";
import { getPagination, paginatedResponse } from "../../utils/paginate.js";
import { buildFileUrl } from "../../utils/fileUrl.js";
import { notifyUser } from "../../utils/notify.js";
import * as coursesQueries from "../courses/courses.queries.js";
import * as enrollmentsQueries from "../enrollments/enrollments.queries.js";
import * as usersQueries from "../users/users.queries.js";
import * as certificatesQueries from "../certificates/certificates.queries.js";
import { renderCertificatePdf, resolveUploadedImagePath } from "../certificates/certificatePdf.js";
import * as learningPathsQueries from "./learningPaths.queries.js";

async function generateUniqueSlug(title) {
    const base = slugify(title);
    let candidate = base;
    let suffix = 2;
    while (await learningPathsQueries.slugExists(candidate)) {
        candidate = `${base}-${suffix}`;
        suffix += 1;
    }
    return candidate;
}

async function withCourses(path) {
    const courses = await learningPathsQueries.listCoursesForPath(path.id);
    return { ...path, courses };
}

export const listPaths = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const { rows, total } = await learningPathsQueries.listPublishedPaths({ limit, offset });
    res.json(paginatedResponse(rows, total, page, limit));
});

export const listPathsForAdmin = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const { rows, total } = await learningPathsQueries.listPathsForAdmin({
        limit,
        offset,
        dateFrom: req.query.dateFrom,
        dateTo: req.query.dateTo,
        status: req.query.status
    });
    res.json(paginatedResponse(rows, total, page, limit));
});

export const getPathBySlug = asyncHandler(async (req, res) => {
    const path = await learningPathsQueries.findPathBySlug(req.params.slug);
    if (!path || (path.status !== "published" && !(req.user && ["admin", "super_admin"].includes(req.user.role)))) {
        throw new AppError(404, "Learning path not found");
    }
    res.json({ success: true, data: await withCourses(path) });
});

export const createPath = asyncHandler(async (req, res) => {
    const slug = await generateUniqueSlug(req.body.title);
    const path = await learningPathsQueries.createPath({
        title: req.body.title,
        slug,
        description: req.body.description,
        thumbnailUrl: buildFileUrl(req, req.file)
    });
    res.status(201).json({ success: true, data: await withCourses(path) });
});

export const updatePath = asyncHandler(async (req, res) => {
    const path = await learningPathsQueries.findPathById(req.params.id);
    if (!path) {
        throw new AppError(404, "Learning path not found");
    }

    const fields = {};
    if (req.body.title) {
        fields.title = req.body.title;
        fields.slug = await generateUniqueSlug(req.body.title);
    }
    if (req.body.description !== undefined) fields.description = req.body.description;
    if (req.body.status) fields.status = req.body.status;
    if (req.file) fields.thumbnail_url = buildFileUrl(req, req.file);

    const updated = await learningPathsQueries.updatePath(path.id, fields);
    res.json({ success: true, data: await withCourses(updated) });
});

export const deletePath = asyncHandler(async (req, res) => {
    const path = await learningPathsQueries.findPathById(req.params.id);
    if (!path) {
        throw new AppError(404, "Learning path not found");
    }
    await learningPathsQueries.deletePath(path.id);
    res.json({ success: true, data: null });
});

export const setPathCourses = asyncHandler(async (req, res) => {
    const path = await learningPathsQueries.findPathById(req.params.id);
    if (!path) {
        throw new AppError(404, "Learning path not found");
    }
    const courseIds = Array.isArray(req.body.courseIds) ? req.body.courseIds.map(Number) : [];
    if (courseIds.length === 0) {
        throw new AppError(400, "A learning path needs at least one course");
    }
    for (const courseId of courseIds) {
        const course = await coursesQueries.findCourseById(courseId);
        if (!course || course.status !== "published") {
            throw new AppError(400, `Course ${courseId} isn't a published course`);
        }
    }

    await learningPathsQueries.setPathCourses(path.id, courseIds);
    res.json({ success: true, data: await withCourses(path) });
});

/**
 * Joining a path auto-enrolls the student in every free course it contains
 * (same create-or-reactivate logic as a direct course enroll). A priced
 * course is left alone - the student pays for it the normal way from its own
 * course page - so the response reports which courses still need payment.
 */
export const enrollInPath = asyncHandler(async (req, res) => {
    const path = await learningPathsQueries.findPathBySlug(req.params.slug);
    if (!path || path.status !== "published") {
        throw new AppError(404, "Learning path not found");
    }

    let pathEnrollment = await learningPathsQueries.findPathEnrollment(req.user.id, path.id);
    if (!pathEnrollment) {
        pathEnrollment = await learningPathsQueries.createPathEnrollment(req.user.id, path.id);
    }

    const courses = await learningPathsQueries.listCoursesForPath(path.id);
    const needsPayment = [];
    for (const course of courses) {
        if (Number(course.price) > 0) {
            needsPayment.push({ id: course.id, title: course.title, slug: course.slug, price: course.price });
            continue;
        }
        const existing = await enrollmentsQueries.findEnrollment(req.user.id, course.id);
        if (!existing) {
            await enrollmentsQueries.createEnrollment({ studentId: req.user.id, courseId: course.id, status: "approved" });
        } else if (["cancelled", "rejected"].includes(existing.status)) {
            await enrollmentsQueries.reactivateEnrollment(existing.id, "approved");
        }
    }

    res.status(201).json({ success: true, data: { pathEnrollment, needsPayment } });
});

export const listMyPathEnrollments = asyncHandler(async (req, res) => {
    const rows = await learningPathsQueries.listMyPathEnrollments(req.user.id);
    res.json({ success: true, data: rows });
});

async function signingDetails() {
    const settings = await certificatesQueries.getCertificateSettings();
    return {
        signerName: settings.signer_name,
        signerTitle: settings.signer_title,
        signatureImagePath: resolveUploadedImagePath(settings.signature_image_url)
    };
}

/**
 * The single shared "has this student finished the whole specialization?"
 * check - called after a course inside a path is marked completed (see
 * enrollments.controller.js checkAndMaybeIssueCertificate). Issues the
 * combined certificate once, the same way a single course's certificate is
 * only ever issued once.
 */
export async function checkAndMaybeIssueSpecializationCertificates({ studentId, courseId }) {
    const pathIds = await learningPathsQueries.countPublishedPathsContainingCourse(courseId);
    for (const pathId of pathIds) {
        const existing = await learningPathsQueries.findSpecializationCertificate(pathId, studentId);
        if (existing) continue;

        const allDone = await learningPathsQueries.allCoursesCompletedForPath(pathId, studentId);
        if (!allDone) continue;

        const path = await learningPathsQueries.findPathById(pathId);
        const student = await usersQueries.findSafeUserById(studentId);
        const issuedAt = new Date();
        const certificateNumber = `MA-PATH-${pathId}-${studentId}-${issuedAt.getTime()}`;
        const filename = await renderCertificatePdf({
            studentName: student?.name || "Student",
            courseTitle: path.title,
            certificateNumber,
            issuedAt,
            ...(await signingDetails()),
            eyebrowText: "CERTIFICATE OF SPECIALIZATION",
            completionPhrase: "has successfully completed the specialization",
            medallionLine1: "LEARNING",
            medallionLine2: "PATH"
        });
        const pdfUrl = `${process.env.BACKEND_PUBLIC_URL}/uploads/documents/${filename}`;

        await learningPathsQueries.createSpecializationCertificate({ pathId, studentId, certificateNumber, pdfUrl });
        const pathEnrollment = await learningPathsQueries.findPathEnrollment(studentId, pathId);
        if (pathEnrollment) await learningPathsQueries.markPathEnrollmentCompleted(pathEnrollment.id);

        await notifyUser({
            userId: studentId,
            type: "certificate",
            title: "Your specialization certificate is ready",
            message: `Your certificate for "${path.title}" has been issued.`
        });
    }
}

export const listMySpecializationCertificates = asyncHandler(async (req, res) => {
    const rows = await learningPathsQueries.listMySpecializationCertificates(req.user.id);
    res.json({ success: true, data: rows });
});
