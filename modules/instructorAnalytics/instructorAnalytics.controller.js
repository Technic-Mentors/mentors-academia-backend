import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import * as coursesQueries from "../courses/courses.queries.js";
import * as instructorAnalyticsQueries from "./instructorAnalytics.queries.js";

const ADMIN_ROLES = ["admin", "super_admin"];
const isAdmin = (role) => ADMIN_ROLES.includes(role);

async function loadOwnedCourse(courseId, user) {
    const course = await coursesQueries.findCourseById(courseId);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    if (!isAdmin(user.role) && course.instructor_id !== user.id) {
        throw new AppError(403, "You do not have permission to view analytics for this course");
    }
    return course;
}

export const getStudentPerformance = asyncHandler(async (req, res) => {
    await loadOwnedCourse(req.params.courseId, req.user);
    const [students, topics] = await Promise.all([
        instructorAnalyticsQueries.listStudentPerformance(req.params.courseId),
        instructorAnalyticsQueries.listTopicDifficulty(req.params.courseId)
    ]);
    res.json({ success: true, data: { students, topics } });
});

export const getCourseEngagement = asyncHandler(async (req, res) => {
    await loadOwnedCourse(req.params.courseId, req.user);
    const [lessons, summary, enrollmentTrend] = await Promise.all([
        instructorAnalyticsQueries.listLessonEngagement(req.params.courseId),
        instructorAnalyticsQueries.getEngagementSummary(req.params.courseId),
        instructorAnalyticsQueries.getEnrollmentTrendForCourse(req.params.courseId)
    ]);
    res.json({ success: true, data: { lessons, summary, enrollmentTrend } });
});
