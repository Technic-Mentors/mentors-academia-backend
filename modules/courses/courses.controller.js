import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import slugify from "../../utils/slugify.js";
import { getPagination, paginatedResponse } from "../../utils/paginate.js";
import { logActivity } from "../../utils/activityLog.js";
import { notifyUser, notifyUsers } from "../../utils/notify.js";
import { buildFileUrl, getDefaultCourseThumbnailUrl } from "../../utils/fileUrl.js";
import { sendMail } from "../email/mailer.js";
import { courseReviewDecisionEmail } from "../email/templates.js";
import * as categoriesQueries from "../categories/categories.queries.js";
import * as usersQueries from "../users/users.queries.js";
import * as quizzesQueries from "../quizzes/quizzes.queries.js";
import * as discussionsQueries from "../discussions/discussions.queries.js";
import * as coursesQueries from "./courses.queries.js";

const ADMIN_ROLES = ["admin", "super_admin"];
const isAdmin = (role) => ADMIN_ROLES.includes(role);

function assertOwnerOrAdmin(course, user) {
    if (isAdmin(user.role)) return;
    if (course.instructor_id !== user.id) {
        throw new AppError(403, "You do not have permission to manage this course");
    }
}

async function generateUniqueSlug(title) {
    const base = slugify(title);
    let candidate = base;
    let suffix = 2;

    while (await coursesQueries.slugExists(candidate)) {
        candidate = `${base}-${suffix}`;
        suffix += 1;
    }
    return candidate;
}

export const createCourse = asyncHandler(async (req, res) => {
    const category = await categoriesQueries.findCategoryById(req.body.categoryId);
    if (!category) {
        throw new AppError(400, "Category not found");
    }

    const slug = await generateUniqueSlug(req.body.title);
    const course = await coursesQueries.createCourse({
        ...req.body,
        slug,
        instructorId: req.user.id,
        // Price is admin-only - silently dropped if a non-admin instructor sends it.
        price: isAdmin(req.user.role) ? req.body.price : undefined,
        thumbnailUrl: buildFileUrl(req, req.file) || getDefaultCourseThumbnailUrl()
    });

    res.status(201).json({ success: true, data: course });
});

export const listCourses = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const { rows, total } = await coursesQueries.listPublishedCourses({
        limit,
        offset,
        search: req.query.search?.trim() || null,
        categoryId: req.query.category ? Number(req.query.category) : null,
        level: req.query.level || null,
        sort: req.query.sort,
        order: req.query.order
    });
    res.json(paginatedResponse(rows, total, page, limit));
});

export const listMyCourses = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const { rows, total } = await coursesQueries.listCoursesByInstructor({
        instructorId: req.user.id,
        limit,
        offset,
        status: req.query.status || null,
        search: req.query.search?.trim() || null,
        dateFrom: req.query.dateFrom,
        dateTo: req.query.dateTo
    });
    res.json(paginatedResponse(rows, total, page, limit));
});

export const getMyCourseStats = asyncHandler(async (req, res) => {
    const stats = await coursesQueries.getInstructorCourseStats(req.user.id);
    res.json({ success: true, data: stats });
});

export const listCoursesForAdmin = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const { rows, total } = await coursesQueries.listCoursesForAdmin({
        limit,
        offset,
        status: req.query.status || null,
        search: req.query.search?.trim() || null,
        dateFrom: req.query.dateFrom,
        dateTo: req.query.dateTo
    });
    res.json(paginatedResponse(rows, total, page, limit));
});

async function buildCurriculum(courseId) {
    const [modules, lessons] = await Promise.all([
        coursesQueries.listModulesByCourse(courseId),
        coursesQueries.listLessonsByCourse(courseId)
    ]);

    return modules.map((module) => ({
        ...module,
        lessons: lessons.filter((lesson) => lesson.module_id === module.id)
    }));
}

export const getCourseBySlug = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseBySlug(req.params.slug);
    if (!course) {
        throw new AppError(404, "Course not found");
    }

    const isOwnerOrAdmin = req.user && (isAdmin(req.user.role) || course.instructor_id === req.user.id);
    if (course.status !== "published" && !isOwnerOrAdmin) {
        throw new AppError(404, "Course not found");
    }

    const curriculum = await buildCurriculum(course.id);
    // A lesson's video is only sent to the public/an unenrolled visitor when
    // it's explicitly marked as a free preview - enrolled-only video access
    // goes through GET /enrollments/:id/progress instead. The owner/admin
    // editor view still needs every lesson's real video_url to edit it.
    const visibleCurriculum = isOwnerOrAdmin
        ? curriculum
        : curriculum.map((module) => ({
              ...module,
              lessons: module.lessons.map((lesson) => (lesson.is_preview ? lesson : { ...lesson, video_url: null }))
          }));
    res.json({ success: true, data: { ...course, curriculum: visibleCurriculum } });
});

export const getRecommendedCourses = asyncHandler(async (req, res) => {
    const rows = await coursesQueries.listRecommendedCourses(req.params.id);
    res.json({ success: true, data: rows });
});

export const getRecommendationsForMe = asyncHandler(async (req, res) => {
    const rows = await coursesQueries.listRecommendationsForStudent(req.user.id);
    res.json({ success: true, data: rows });
});

export const updateCourse = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    assertOwnerOrAdmin(course, req.user);

    if (!isAdmin(req.user.role) && !["draft", "rejected"].includes(course.status)) {
        throw new AppError(409, "A course can only be edited while it is a draft or has been sent back for changes");
    }

    if (req.body.categoryId) {
        const category = await categoriesQueries.findCategoryById(req.body.categoryId);
        if (!category) {
            throw new AppError(400, "Category not found");
        }
    }

    const fieldMap = {
        title: "title",
        categoryId: "category_id",
        level: "level",
        durationText: "duration_text",
        durationHours: "duration_hours",
        description: "description",
        outcomes: "outcomes",
        prerequisites: "prerequisites",
        targetAudience: "target_audience",
        requiresEnrollmentApproval: "requires_enrollment_approval",
        capacity: "capacity"
    };

    const fields = {};
    for (const [bodyKey, column] of Object.entries(fieldMap)) {
        if (req.body[bodyKey] !== undefined) {
            fields[column] = req.body[bodyKey];
        }
    }
    // Price is admin-only - an instructor's own edit silently can't touch it.
    if (isAdmin(req.user.role) && req.body.price !== undefined) {
        fields.price = req.body.price;
    }
    if (req.body.title) {
        fields.slug = await generateUniqueSlug(req.body.title);
    }
    if (req.file) {
        fields.thumbnail_url = buildFileUrl(req, req.file);
    }

    const updated = await coursesQueries.updateCourse(course.id, fields);
    res.json({ success: true, data: updated });
});

export const submitForReview = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    assertOwnerOrAdmin(course, req.user);

    if (!["draft", "rejected"].includes(course.status)) {
        throw new AppError(409, "Only a draft or rejected course can be submitted for review");
    }

    const updated = await coursesQueries.setCourseStatus(course.id, { status: "pending_review" });

    await logActivity({
        userId: req.user.id,
        action: "course.submit_review",
        entityType: "course",
        entityId: course.id,
        req
    });

    const adminIds = await usersQueries.listAdminIds();
    await notifyUsers(adminIds, {
        type: "course_review",
        title: "Course submitted for review",
        message: `"${course.title}" is ready for review`
    });

    res.json({ success: true, data: updated });
});

export const publishCourse = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    if (course.status !== "pending_review") {
        throw new AppError(409, "Only a course pending review can be published");
    }

    const updated = await coursesQueries.setCourseStatus(course.id, { status: "published" });

    await logActivity({
        userId: req.user.id,
        action: "course.publish",
        entityType: "course",
        entityId: course.id,
        req
    });

    const instructor = await usersQueries.findSafeUserById(course.instructor_id);
    if (instructor) {
        await sendMail({
            to: instructor.email,
            ...courseReviewDecisionEmail({ name: instructor.name, courseTitle: course.title, published: true })
        }).catch((error) => console.error("Failed to send course-published email:", error.message));
    }
    await notifyUser({
        userId: course.instructor_id,
        type: "course_review",
        title: "Course published",
        message: `"${course.title}" has been published`
    });

    res.json({ success: true, data: updated });
});

export const rejectCourse = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    if (course.status !== "pending_review") {
        throw new AppError(409, "Only a course pending review can be rejected");
    }

    const updated = await coursesQueries.setCourseStatus(course.id, {
        status: "rejected",
        rejectionReason: req.body.reason
    });

    await logActivity({
        userId: req.user.id,
        action: "course.reject",
        entityType: "course",
        entityId: course.id,
        metadata: { reason: req.body.reason },
        req
    });

    const instructor = await usersQueries.findSafeUserById(course.instructor_id);
    if (instructor) {
        await sendMail({
            to: instructor.email,
            ...courseReviewDecisionEmail({
                name: instructor.name,
                courseTitle: course.title,
                published: false,
                reason: req.body.reason
            })
        }).catch((error) => console.error("Failed to send course-rejected email:", error.message));
    }
    await notifyUser({
        userId: course.instructor_id,
        type: "course_review",
        title: "Course sent back for changes",
        message: req.body.reason || `"${course.title}" needs changes before it can be published`
    });

    res.json({ success: true, data: updated });
});

export const archiveCourse = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    assertOwnerOrAdmin(course, req.user);

    if (course.status !== "published") {
        throw new AppError(409, "Only a published course can be archived");
    }

    const updated = await coursesQueries.setCourseStatus(course.id, { status: "archived" });
    res.json({ success: true, data: updated });
});

export const restoreCourse = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    if (!isAdmin(req.user.role)) {
        throw new AppError(403, "Only an admin can restore an archived course");
    }
    if (course.status !== "archived") {
        throw new AppError(409, "Only an archived course can be restored");
    }

    const updated = await coursesQueries.setCourseStatus(course.id, { status: "published" });
    await logActivity({ userId: req.user.id, action: "course.restore", entityType: "course", entityId: course.id, req });
    res.json({ success: true, data: updated });
});

// --- curriculum: modules ---

export const createModule = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.courseId);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    assertOwnerOrAdmin(course, req.user);

    const module = await coursesQueries.createModule({ courseId: course.id, ...req.body });
    res.status(201).json({ success: true, data: module });
});

async function getModuleAndOwningCourse(moduleId) {
    const module = await coursesQueries.findModuleById(moduleId);
    if (!module) {
        throw new AppError(404, "Module not found");
    }
    const course = await coursesQueries.findCourseById(module.course_id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    return { module, course };
}

export const updateModule = asyncHandler(async (req, res) => {
    const { module, course } = await getModuleAndOwningCourse(req.params.id);
    assertOwnerOrAdmin(course, req.user);

    const updated = await coursesQueries.updateModule(module.id, req.body);
    res.json({ success: true, data: updated });
});

export const deleteModule = asyncHandler(async (req, res) => {
    const { module, course } = await getModuleAndOwningCourse(req.params.id);
    assertOwnerOrAdmin(course, req.user);

    await quizzesQueries.deleteQuizzesForModule(module.id);
    await discussionsQueries.deleteQuestionsForModule(module.id);
    await coursesQueries.deleteModuleWithLessons(module.id);
    res.json({ success: true, data: null });
});

// --- curriculum: lessons ---

export const createLesson = asyncHandler(async (req, res) => {
    const { module, course } = await getModuleAndOwningCourse(req.params.moduleId);
    assertOwnerOrAdmin(course, req.user);

    const lesson = await coursesQueries.createLesson({
        moduleId: module.id,
        courseId: course.id,
        ...req.body,
        videoUrl: buildFileUrl(req, req.file) || req.body.videoUrl || null
    });
    res.status(201).json({ success: true, data: lesson });
});

async function getLessonAndOwningCourse(lessonId) {
    const lesson = await coursesQueries.findLessonById(lessonId);
    if (!lesson) {
        throw new AppError(404, "Lesson not found");
    }
    const course = await coursesQueries.findCourseById(lesson.course_id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    return { lesson, course };
}

export const updateLesson = asyncHandler(async (req, res) => {
    const { lesson, course } = await getLessonAndOwningCourse(req.params.id);
    assertOwnerOrAdmin(course, req.user);

    const fieldMap = {
        title: "title",
        description: "description",
        contentType: "content_type",
        durationSeconds: "duration_seconds",
        position: "position",
        isPreview: "is_preview",
        releaseAt: "release_at"
    };
    const fields = {};
    for (const [bodyKey, column] of Object.entries(fieldMap)) {
        if (req.body[bodyKey] === undefined) continue;
        if (bodyKey === "isPreview") fields[column] = req.body[bodyKey] ? 1 : 0;
        else if (bodyKey === "releaseAt") fields[column] = req.body[bodyKey] || null;
        else fields[column] = req.body[bodyKey];
    }
    if (req.file) {
        fields.video_url = buildFileUrl(req, req.file);
    } else if (req.body.videoUrl !== undefined) {
        fields.video_url = req.body.videoUrl || null;
    }

    const updated = await coursesQueries.updateLesson(lesson.id, fields);
    res.json({ success: true, data: updated });
});

export const deleteLesson = asyncHandler(async (req, res) => {
    const { lesson, course } = await getLessonAndOwningCourse(req.params.id);
    assertOwnerOrAdmin(course, req.user);

    await quizzesQueries.deleteQuizForLesson(lesson.id);
    await discussionsQueries.deleteAllQuestionsForLesson(lesson.id);
    await coursesQueries.deleteLesson(lesson.id);
    res.json({ success: true, data: null });
});

export const publishLesson = asyncHandler(async (req, res) => {
    const { lesson, course } = await getLessonAndOwningCourse(req.params.id);
    assertOwnerOrAdmin(course, req.user);

    const nextStatus = lesson.status === "published" ? "draft" : "published";
    const updated = await coursesQueries.setLessonStatus(lesson.id, nextStatus);
    res.json({ success: true, data: updated });
});
