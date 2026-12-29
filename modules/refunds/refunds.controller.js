import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import { getPagination, paginatedResponse } from "../../utils/paginate.js";
import { logActivity } from "../../utils/activityLog.js";
import { notifyUser, notifyUsers } from "../../utils/notify.js";
import * as coursesQueries from "../courses/courses.queries.js";
import * as usersQueries from "../users/users.queries.js";
import * as enrollmentsQueries from "../enrollments/enrollments.queries.js";
import { promoteFromWaitlist } from "../enrollments/enrollments.controller.js";
import * as refundsQueries from "./refunds.queries.js";

export const requestRefund = asyncHandler(async (req, res) => {
    const enrollment = await enrollmentsQueries.findEnrollmentById(req.params.enrollmentId);
    if (!enrollment) {
        throw new AppError(404, "Enrollment not found");
    }
    if (enrollment.student_id !== req.user.id) {
        throw new AppError(403, "You can only request a refund for your own enrollment");
    }
    if (enrollment.payment_status !== "approved") {
        throw new AppError(409, "Only an approved, paid enrollment can be refunded");
    }
    const existingPending = await refundsQueries.findPendingRefundForEnrollment(enrollment.id);
    if (existingPending) {
        throw new AppError(409, "You already have a refund request pending review for this course");
    }

    const reason = req.body.reason?.trim();
    if (!reason) {
        throw new AppError(400, "Tell us why you're requesting a refund");
    }

    const refundRequest = await refundsQueries.createRefundRequest({
        enrollmentId: enrollment.id,
        studentId: req.user.id,
        courseId: enrollment.course_id,
        reason
    });

    const course = await coursesQueries.findCourseById(enrollment.course_id);
    await logActivity({
        userId: req.user.id,
        action: "refund.request",
        entityType: "enrollment",
        entityId: enrollment.id,
        req
    });
    const adminIds = await usersQueries.listAdminIds();
    await notifyUsers(adminIds, {
        type: "refund",
        title: "Refund requested",
        message: `A student requested a refund for "${course?.title || "a course"}"`
    });

    res.status(201).json({ success: true, data: refundRequest });
});

export const listMyRefundRequests = asyncHandler(async (req, res) => {
    const rows = await refundsQueries.listRefundRequestsForStudent(req.user.id);
    res.json({ success: true, data: rows });
});

export const listRefundRequests = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const status = ["pending", "approved", "rejected"].includes(req.query.status) ? req.query.status : undefined;
    const { rows, total } = await refundsQueries.listRefundRequests({
        limit,
        offset,
        status,
        dateFrom: req.query.dateFrom,
        dateTo: req.query.dateTo
    });
    res.json(paginatedResponse(rows, total, page, limit));
});

async function loadPendingRefundRequest(id) {
    const refundRequest = await refundsQueries.findRefundRequestById(id);
    if (!refundRequest) {
        throw new AppError(404, "Refund request not found");
    }
    if (refundRequest.status !== "pending") {
        throw new AppError(409, "This refund request has already been reviewed");
    }
    return refundRequest;
}

export const approveRefundRequest = asyncHandler(async (req, res) => {
    const refundRequest = await loadPendingRefundRequest(req.params.id);
    const enrollment = await enrollmentsQueries.findEnrollmentById(refundRequest.enrollment_id);
    if (!enrollment) {
        throw new AppError(404, "The underlying enrollment no longer exists");
    }

    const updatedRefund = await refundsQueries.setRefundReview(refundRequest.id, {
        status: "approved",
        reviewedBy: req.user.id
    });

    // Refunding also revokes access and frees the seat, exactly like a
    // student cancelling their own enrollment - same status + waitlist-
    // promotion path, so there's no separate access rule to keep in sync.
    await enrollmentsQueries.setPaymentStatus(enrollment.id, "refunded");
    const wasApproved = ["approved", "completed"].includes(enrollment.status);
    if (enrollment.status !== "cancelled") {
        await enrollmentsQueries.setEnrollmentStatus(enrollment.id, { status: "cancelled" });
    }

    const course = await coursesQueries.findCourseById(enrollment.course_id);
    if (wasApproved && course?.capacity) {
        await promoteFromWaitlist(course);
    }

    await logActivity({
        userId: req.user.id,
        action: "refund.approve",
        entityType: "enrollment",
        entityId: enrollment.id,
        req
    });
    await notifyUser({
        userId: enrollment.student_id,
        type: "refund",
        title: "Refund approved",
        message: `Your refund for "${course?.title || "your course"}" has been approved.`
    });

    res.json({ success: true, data: updatedRefund });
});

export const rejectRefundRequest = asyncHandler(async (req, res) => {
    const refundRequest = await loadPendingRefundRequest(req.params.id);
    const reason = req.body.reason?.trim();
    if (!reason) {
        throw new AppError(400, "Give a reason for rejecting this refund request");
    }

    const updatedRefund = await refundsQueries.setRefundReview(refundRequest.id, {
        status: "rejected",
        reviewedBy: req.user.id,
        rejectionReason: reason
    });

    const course = await coursesQueries.findCourseById(refundRequest.course_id);
    await logActivity({
        userId: req.user.id,
        action: "refund.reject",
        entityType: "enrollment",
        entityId: refundRequest.enrollment_id,
        metadata: { reason },
        req
    });
    await notifyUser({
        userId: refundRequest.student_id,
        type: "refund",
        title: "Refund request not approved",
        message: `Your refund request for "${course?.title || "your course"}" was not approved: ${reason}`
    });

    res.json({ success: true, data: updatedRefund });
});
