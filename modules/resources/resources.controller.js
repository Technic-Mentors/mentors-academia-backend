import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import { buildFileUrl } from "../../utils/fileUrl.js";
import * as coursesQueries from "../courses/courses.queries.js";
import * as resourcesQueries from "./resources.queries.js";

const ADMIN_ROLES = ["admin", "super_admin"];
const isAdmin = (role) => ADMIN_ROLES.includes(role);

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

function assertOwnerOrAdmin(course, user) {
    if (isAdmin(user.role)) return;
    if (course.instructor_id !== user.id) {
        throw new AppError(403, "You do not have permission to manage this course's resources");
    }
}

export const listResources = asyncHandler(async (req, res) => {
    const { lesson } = await getLessonAndOwningCourse(req.params.lessonId);
    const resources = await resourcesQueries.listByLessonId(lesson.id);
    res.json({ success: true, data: resources });
});

export const createResource = asyncHandler(async (req, res) => {
    const { lesson, course } = await getLessonAndOwningCourse(req.params.lessonId);
    assertOwnerOrAdmin(course, req.user);

    if (!req.file) {
        throw new AppError(400, "Attach a file to upload");
    }
    const title = (req.body.title || req.file.originalname).trim();
    const resource = await resourcesQueries.create({
        lessonId: lesson.id,
        title,
        fileUrl: buildFileUrl(req, req.file),
        fileSize: req.file.size
    });
    res.status(201).json({ success: true, data: resource });
});

export const deleteResource = asyncHandler(async (req, res) => {
    const resource = await resourcesQueries.findById(req.params.id);
    if (!resource) {
        throw new AppError(404, "Resource not found");
    }
    const { course } = await getLessonAndOwningCourse(resource.lesson_id);
    assertOwnerOrAdmin(course, req.user);

    await resourcesQueries.deleteById(resource.id);
    res.json({ success: true, data: null });
});
