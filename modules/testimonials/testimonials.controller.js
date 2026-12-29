import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import { getPagination, paginatedResponse } from "../../utils/paginate.js";
import * as testimonialsQueries from "./testimonials.queries.js";

export const submit = asyncHandler(async (req, res) => {
    const existing = await testimonialsQueries.findByStudentId(req.user.id);
    if (existing) {
        throw new AppError(409, "You have already submitted a testimonial");
    }

    const testimonial = await testimonialsQueries.create({
        studentId: req.user.id,
        message: req.body.message,
        rating: req.body.rating
    });

    res.status(201).json({ success: true, data: testimonial });
});

export const getMine = asyncHandler(async (req, res) => {
    const testimonial = await testimonialsQueries.findByStudentId(req.user.id);
    res.json({ success: true, data: testimonial });
});

export const listFeatured = asyncHandler(async (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 6, 20);
    const testimonials = await testimonialsQueries.listApproved(limit);
    res.json({ success: true, data: testimonials });
});

export const listForAdmin = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const status = ["pending", "approved", "rejected"].includes(req.query.status) ? req.query.status : null;
    const { rows, total } = await testimonialsQueries.listForAdmin({ limit, offset, status, dateFrom: req.query.dateFrom, dateTo: req.query.dateTo });
    res.json(paginatedResponse(rows, total, page, limit));
});

export const approve = asyncHandler(async (req, res) => {
    const testimonial = await testimonialsQueries.findById(req.params.id);
    if (!testimonial) {
        throw new AppError(404, "Testimonial not found");
    }

    const updated = await testimonialsQueries.setStatus(testimonial.id, {
        status: "approved",
        reviewedBy: req.user.id
    });

    res.json({ success: true, data: updated });
});

export const reject = asyncHandler(async (req, res) => {
    const testimonial = await testimonialsQueries.findById(req.params.id);
    if (!testimonial) {
        throw new AppError(404, "Testimonial not found");
    }

    const updated = await testimonialsQueries.setStatus(testimonial.id, {
        status: "rejected",
        reviewedBy: req.user.id,
        rejectionReason: req.body.reason
    });

    res.json({ success: true, data: updated });
});
