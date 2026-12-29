import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import { getPagination, buildPaginationMeta, paginatedResponse } from "../../utils/paginate.js";
import * as coursesQueries from "../courses/courses.queries.js";
import * as enrollmentsQueries from "../enrollments/enrollments.queries.js";
import * as reviewsQueries from "./reviews.queries.js";

const ADMIN_ROLES = ["admin", "super_admin"];
const isAdmin = (role) => ADMIN_ROLES.includes(role);

export const createReview = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }

    const enrollment = await enrollmentsQueries.findEnrollment(req.user.id, course.id);
    if (!enrollment || enrollment.status !== "completed") {
        throw new AppError(403, "You can only review a course after completing it");
    }

    const existing = await reviewsQueries.findReview(course.id, req.user.id);
    if (existing) {
        throw new AppError(409, "You have already reviewed this course");
    }

    const review = await reviewsQueries.createReview({ courseId: course.id, studentId: req.user.id, ...req.body });
    res.status(201).json({ success: true, data: review });
});

export const listCourseReviews = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }

    const { page, limit, offset } = getPagination(req.query);
    const sort = ["newest", "oldest", "highest", "lowest"].includes(req.query.sort) ? req.query.sort : "newest";
    const rating = req.query.rating ? Number(req.query.rating) : null;
    const { rows, total, summary } = await reviewsQueries.listByCourse({ courseId: course.id, limit, offset, sort, rating });

    res.json({ success: true, data: rows, summary, pagination: buildPaginationMeta(total, page, limit) });
});

/**
 * Tells the frontend exactly what to render for the current student: already
 * reviewed (and with what), eligible to review (completed the course, hasn't
 * reviewed yet), or neither - avoids guessing from a failed POST.
 */
export const getMyReviewStatus = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }

    const [enrollment, existing] = await Promise.all([
        enrollmentsQueries.findEnrollment(req.user.id, course.id),
        reviewsQueries.findReview(course.id, req.user.id)
    ]);

    res.json({
        success: true,
        data: {
            review: existing || null,
            eligible: Boolean(enrollment && enrollment.status === "completed" && !existing)
        }
    });
});

export const updateReview = asyncHandler(async (req, res) => {
    const review = await reviewsQueries.findReviewById(req.params.id);
    if (!review) {
        throw new AppError(404, "Review not found");
    }
    if (review.student_id !== req.user.id) {
        throw new AppError(403, "You can only edit your own review");
    }

    const updated = await reviewsQueries.updateReview(review.id, req.body);
    res.json({ success: true, data: updated });
});

export const deleteReview = asyncHandler(async (req, res) => {
    const review = await reviewsQueries.findReviewById(req.params.id);
    if (!review) {
        throw new AppError(404, "Review not found");
    }
    if (review.student_id !== req.user.id && !isAdmin(req.user.role)) {
        throw new AppError(403, "You don't have permission to delete this review");
    }

    await reviewsQueries.deleteReview(review.id);
    res.json({ success: true, data: null });
});

// Admin-wide moderation queue - every review across every course.
export const listAllReviews = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const rating = req.query.rating ? Number(req.query.rating) : undefined;
    const status = ["pending", "approved", "rejected"].includes(req.query.status) ? req.query.status : undefined;
    const { rows, total } = await reviewsQueries.listAllReviews({ limit, offset, rating, courseId: req.query.courseId, status });
    res.json(paginatedResponse(rows, total, page, limit));
});

export const approveReview = asyncHandler(async (req, res) => {
    const review = await reviewsQueries.findReviewById(req.params.id);
    if (!review) {
        throw new AppError(404, "Review not found");
    }

    const updated = await reviewsQueries.setStatus(review.id, { status: "approved", reviewedBy: req.user.id });
    res.json({ success: true, data: updated });
});

export const rejectReview = asyncHandler(async (req, res) => {
    const review = await reviewsQueries.findReviewById(req.params.id);
    if (!review) {
        throw new AppError(404, "Review not found");
    }

    const updated = await reviewsQueries.setStatus(review.id, {
        status: "rejected",
        reviewedBy: req.user.id,
        rejectionReason: req.body.reason
    });
    res.json({ success: true, data: updated });
});
