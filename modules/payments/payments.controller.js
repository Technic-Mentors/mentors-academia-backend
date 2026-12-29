import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import { getPagination, paginatedResponse } from "../../utils/paginate.js";
import { logActivity } from "../../utils/activityLog.js";
import { notifyUser } from "../../utils/notify.js";
import { buildFileUrl } from "../../utils/fileUrl.js";
import * as coursesQueries from "../courses/courses.queries.js";
import * as enrollmentsQueries from "../enrollments/enrollments.queries.js";
import * as paymentsQueries from "./payments.queries.js";

export const getSettings = asyncHandler(async (req, res) => {
    const settings = await paymentsQueries.getPaymentSettings();
    res.json({ success: true, data: settings });
});

/**
 * The same bank details/QR, but public - a student needs to see how to pay
 * before they've been granted anything, and the frontend needs this for its
 * own static/offline payment-modal fallback too.
 */
export const getPublicSettings = asyncHandler(async (req, res) => {
    const settings = await paymentsQueries.getPaymentSettings();
    res.json({
        success: true,
        data: { bank_details: settings.bank_details, qr_image_url: settings.qr_image_url }
    });
});

export const updateSettings = asyncHandler(async (req, res) => {
    const settings = await paymentsQueries.updatePaymentSettings({
        bankDetails: req.body.bankDetails,
        qrImageUrl: req.file ? buildFileUrl(req, req.file) : undefined
    });
    res.json({ success: true, data: settings });
});

/**
 * A student uploads a screenshot of a payment they already made outside the
 * platform (bank transfer/QR scan). Creates the enrollment if this is their
 * first submission for this course, or resubmits after a rejection - in
 * every case the enrollment ends up with payment_status 'pending', and an
 * admin reviews it from there (see listPending/approvePayment/rejectPayment).
 */
export const submitPaymentProof = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.id);
    if (!course || course.status !== "published") {
        throw new AppError(404, "Course not found");
    }
    if (!course.price || Number(course.price) <= 0) {
        throw new AppError(409, "This course doesn't require payment");
    }
    if (!req.file) {
        throw new AppError(400, "Upload a screenshot of your payment as proof");
    }

    const proofUrl = buildFileUrl(req, req.file);
    const existing = await enrollmentsQueries.findEnrollment(req.user.id, course.id);

    let enrollment;
    if (!existing) {
        const desiredStatus = course.requires_enrollment_approval ? "pending" : "approved";
        enrollment = await enrollmentsQueries.createEnrollment({
            studentId: req.user.id,
            courseId: course.id,
            status: desiredStatus
        });
    } else if (existing.payment_status === "pending") {
        throw new AppError(409, "Your payment proof is already awaiting review");
    } else if (existing.payment_status === "approved") {
        throw new AppError(409, "Your payment has already been approved");
    } else if (!["cancelled", "rejected"].includes(existing.status)) {
        enrollment = existing;
    } else {
        const desiredStatus = course.requires_enrollment_approval ? "pending" : "approved";
        enrollment = await enrollmentsQueries.reactivateEnrollment(existing.id, desiredStatus);
    }

    const updated = await enrollmentsQueries.setPaymentProof(enrollment.id, {
        paymentStatus: "pending",
        paymentProofUrl: proofUrl
    });

    res.status(201).json({ success: true, data: updated });
});

export const getMyEarnings = asyncHandler(async (req, res) => {
    const courses = await paymentsQueries.getInstructorEarnings(req.user.id);
    const totals = courses.reduce(
        (acc, c) => ({
            revenue: acc.revenue + Number(c.revenue),
            paidEnrollments: acc.paidEnrollments + Number(c.paid_enrollments)
        }),
        { revenue: 0, paidEnrollments: 0 }
    );
    res.json({ success: true, data: { courses, totals } });
});

export const listPayments = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const status = ["pending", "approved", "rejected", "refunded"].includes(req.query.status) ? req.query.status : undefined;
    const { rows, total } = await paymentsQueries.listPayments({
        limit,
        offset,
        status,
        dateFrom: req.query.dateFrom,
        dateTo: req.query.dateTo
    });
    res.json(paginatedResponse(rows, total, page, limit));
});

async function loadPendingPayment(enrollmentId) {
    const enrollment = await enrollmentsQueries.findEnrollmentById(enrollmentId);
    if (!enrollment) {
        throw new AppError(404, "Enrollment not found");
    }
    if (enrollment.payment_status !== "pending") {
        throw new AppError(409, "This payment has already been reviewed");
    }
    return enrollment;
}

export const approvePayment = asyncHandler(async (req, res) => {
    const enrollment = await loadPendingPayment(req.params.enrollmentId);
    const updated = await paymentsQueries.setPaymentReview(enrollment.id, {
        paymentStatus: "approved",
        reviewedBy: req.user.id
    });

    const course = await coursesQueries.findCourseById(enrollment.course_id);
    await logActivity({
        userId: req.user.id,
        action: "payment.approve",
        entityType: "enrollment",
        entityId: enrollment.id,
        req
    });
    await notifyUser({
        userId: enrollment.student_id,
        type: "payment",
        title: "Payment approved",
        message: `Your payment for "${course?.title || "your course"}" has been approved - you're in!`
    });

    res.json({ success: true, data: updated });
});

export const rejectPayment = asyncHandler(async (req, res) => {
    const enrollment = await loadPendingPayment(req.params.enrollmentId);
    const reason = req.body.reason?.trim();
    if (!reason) {
        throw new AppError(400, "Give a reason for rejecting this payment");
    }

    const updated = await paymentsQueries.setPaymentReview(enrollment.id, {
        paymentStatus: "rejected",
        reviewedBy: req.user.id,
        rejectionReason: reason
    });

    const course = await coursesQueries.findCourseById(enrollment.course_id);
    await logActivity({
        userId: req.user.id,
        action: "payment.reject",
        entityType: "enrollment",
        entityId: enrollment.id,
        metadata: { reason },
        req
    });
    await notifyUser({
        userId: enrollment.student_id,
        type: "payment",
        title: "Payment not approved",
        message: `Your payment for "${course?.title || "your course"}" was not approved: ${reason}`
    });

    res.json({ success: true, data: updated });
});
