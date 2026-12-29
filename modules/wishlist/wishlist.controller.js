import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import { getPagination, paginatedResponse } from "../../utils/paginate.js";
import * as coursesQueries from "../courses/courses.queries.js";
import * as wishlistQueries from "./wishlist.queries.js";

async function assertCourseExists(courseId) {
    const course = await coursesQueries.findCourseById(courseId);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    return course;
}

export const addToWishlist = asyncHandler(async (req, res) => {
    await assertCourseExists(req.params.id);
    await wishlistQueries.addToWishlist(req.user.id, req.params.id);
    res.status(201).json({ success: true, data: { inWishlist: true } });
});

export const removeFromWishlist = asyncHandler(async (req, res) => {
    await wishlistQueries.removeFromWishlist(req.user.id, req.params.id);
    res.json({ success: true, data: { inWishlist: false } });
});

export const getWishlistStatus = asyncHandler(async (req, res) => {
    const inWishlist = await wishlistQueries.isInWishlist(req.user.id, req.params.id);
    res.json({ success: true, data: { inWishlist } });
});

export const listMyWishlist = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const { rows, total } = await wishlistQueries.listWishlistForStudent(req.user.id, { limit, offset });
    res.json(paginatedResponse(rows, total, page, limit));
});
