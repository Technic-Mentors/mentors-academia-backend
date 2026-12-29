import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import { notifyUsers } from "../../utils/notify.js";
import * as coursesQueries from "../courses/courses.queries.js";
import * as enrollmentsQueries from "../enrollments/enrollments.queries.js";
import * as announcementsQueries from "./announcements.queries.js";

const ADMIN_ROLES = ["admin", "super_admin"];
const isAdmin = (role) => ADMIN_ROLES.includes(role);

function assertOwnerOrAdmin(course, user) {
    if (isAdmin(user.role)) return;
    if (course.instructor_id !== user.id) {
        throw new AppError(403, "You do not have permission to manage this course's announcements");
    }
}

export const listAnnouncements = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.courseId);
    if (!course) {
        throw new AppError(404, "Course not found");
    }

    const isOwnerOrAdmin = isAdmin(req.user.role) || course.instructor_id === req.user.id;
    if (!isOwnerOrAdmin) {
        const enrollment = await enrollmentsQueries.findEnrollment(req.user.id, course.id);
        if (!enrollment || !enrollmentsQueries.hasCourseAccess(enrollment)) {
            throw new AppError(403, "You must be enrolled in this course to see its announcements");
        }
    }

    const announcements = await announcementsQueries.listByCourseId(course.id);
    res.json({ success: true, data: announcements });
});

export const createAnnouncement = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.courseId);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    assertOwnerOrAdmin(course, req.user);

    const title = (req.body.title || "").trim();
    const message = (req.body.message || "").trim();
    if (!title || !message) {
        throw new AppError(400, "Give the announcement a title and a message");
    }

    const announcement = await announcementsQueries.create({
        courseId: course.id,
        instructorId: req.user.id,
        title,
        message
    });

    const studentIds = await enrollmentsQueries.listApprovedStudentIdsForCourse(course.id);
    await notifyUsers(studentIds, {
        type: "announcement",
        title: `New announcement: ${course.title}`,
        message: title
    });

    res.status(201).json({ success: true, data: announcement });
});

export const deleteAnnouncement = asyncHandler(async (req, res) => {
    const announcement = await announcementsQueries.findById(req.params.id);
    if (!announcement) {
        throw new AppError(404, "Announcement not found");
    }
    const course = await coursesQueries.findCourseById(announcement.course_id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    assertOwnerOrAdmin(course, req.user);

    await announcementsQueries.deleteById(announcement.id);
    res.json({ success: true, data: null });
});
