import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import { getPagination, paginatedResponse } from "../../utils/paginate.js";
import { buildFileUrl } from "../../utils/fileUrl.js";
import * as usersQueries from "./users.queries.js";

export const getMe = asyncHandler(async (req, res) => {
    const user = await usersQueries.findSafeUserById(req.user.id);
    if (!user) {
        throw new AppError(404, "User not found");
    }
    res.json({ success: true, data: { user } });
});

export const updateMe = asyncHandler(async (req, res) => {
    const fields = {};
    if (Object.hasOwn(req.body, "name")) fields.name = req.body.name;
    if (Object.hasOwn(req.body, "phone")) fields.phone = req.body.phone || null;
    if (req.file) fields.avatar_url = buildFileUrl(req, req.file);

    const updated = await usersQueries.updateUser(req.user.id, fields);
    res.json({ success: true, data: { user: updated } });
});

export const listUsers = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const { rows, total } = await usersQueries.listUsers({
        limit,
        offset,
        search: req.query.search?.trim() || null,
        role: req.query.role || null,
        dateFrom: req.query.dateFrom,
        dateTo: req.query.dateTo
    });
    res.json(paginatedResponse(rows, total, page, limit));
});

/**
 * Admin-only - manually marks a user's email as verified, for accounts that
 * can't click a real verification link (e.g. a demo account, or a real user
 * whose email provider is blocking/delaying our verification email). Does
 * nothing destructive - only sets the timestamp if it isn't set already.
 */
export const verifyEmail = asyncHandler(async (req, res) => {
    const target = await usersQueries.findSafeUserById(req.params.id);
    if (!target) {
        throw new AppError(404, "User not found");
    }
    if (target.emailVerified) {
        return res.json({ success: true, data: { user: target } });
    }
    const updated = await usersQueries.updateUser(req.params.id, { email_verified_at: new Date() });
    res.json({ success: true, data: { user: updated } });
});

const ROLES = ["student", "instructor", "admin", "super_admin"];

/**
 * Super-admin-only - resolves the long-standing "manage other admins" gap.
 * A plain admin cannot promote/demote anyone, including themselves.
 */
export const changeRole = asyncHandler(async (req, res) => {
    if (!ROLES.includes(req.body.role)) {
        throw new AppError(400, "Invalid role");
    }
    if (Number(req.params.id) === req.user.id) {
        throw new AppError(400, "You cannot change your own role");
    }
    const target = await usersQueries.findSafeUserById(req.params.id);
    if (!target) {
        throw new AppError(404, "User not found");
    }
    if (target.role === "super_admin" && req.body.role !== "super_admin") {
        const remaining = await usersQueries.countByRole("super_admin");
        if (remaining <= 1) {
            throw new AppError(409, "At least one super admin must remain");
        }
    }
    const updated = await usersQueries.updateUser(req.params.id, { role: req.body.role });
    res.json({ success: true, data: { user: updated } });
});

/**
 * Super-admin-only - deletes a user account outright (no soft-delete
 * concept on users today, matching the flat role model). Guards against
 * self-deletion and removing the last super admin.
 */
export const deleteUser = asyncHandler(async (req, res) => {
    if (Number(req.params.id) === req.user.id) {
        throw new AppError(400, "You cannot delete your own account");
    }
    const target = await usersQueries.findSafeUserById(req.params.id);
    if (!target) {
        throw new AppError(404, "User not found");
    }
    if (target.role === "super_admin") {
        const remaining = await usersQueries.countByRole("super_admin");
        if (remaining <= 1) {
            throw new AppError(409, "At least one super admin must remain");
        }
    }
    await usersQueries.deleteUser(req.params.id);
    res.json({ success: true, data: null });
});
