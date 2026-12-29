import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import { getPagination, paginatedResponse } from "../../utils/paginate.js";
import * as notificationsQueries from "./notifications.queries.js";

export const listNotifications = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const { rows, total } = await notificationsQueries.listForUser({
        userId: req.user.id,
        limit,
        offset,
        unreadOnly: req.query.unread === "true"
    });
    res.json(paginatedResponse(rows, total, page, limit));
});

export const markRead = asyncHandler(async (req, res) => {
    const notification = await notificationsQueries.findById(req.params.id);
    if (!notification) {
        throw new AppError(404, "Notification not found");
    }
    if (notification.user_id !== req.user.id) {
        throw new AppError(403, "You can only manage your own notifications");
    }

    const updated = await notificationsQueries.markRead(notification.id);
    res.json({ success: true, data: updated });
});
