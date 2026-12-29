import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import { getPagination, paginatedResponse } from "../../utils/paginate.js";
import { notifyUsers } from "../../utils/notify.js";
import { logActivity } from "../../utils/activityLog.js";
import { sendMail } from "../email/mailer.js";
import { contactReplyEmail } from "../email/templates.js";
import * as usersQueries from "../users/users.queries.js";
import * as contactQueries from "./contact.queries.js";

export const createMessage = asyncHandler(async (req, res) => {
    const messageId = await contactQueries.createMessage(req.body);

    const adminIds = await usersQueries.listAdminIds();
    await notifyUsers(adminIds, {
        type: "contact_message",
        title: "New contact message",
        message: `${req.body.name} sent a message: "${(req.body.subject || req.body.message).slice(0, 80)}"`
    });

    // No req.user - this is a public, unauthenticated submission - so the
    // activity log's actor is left null (kept generic in the admin feed).
    await logActivity({
        userId: null,
        action: "contact.create",
        entityType: "contact_message",
        entityId: messageId,
        req
    });

    res.status(201).json({
        success: true,
        data: null,
        message: "Thanks for reaching out - we'll get back to you soon."
    });
});

export const listMessages = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const status = ["new", "read"].includes(req.query.status) ? req.query.status : null;
    const { rows, total } = await contactQueries.listMessages({ limit, offset, status, dateFrom: req.query.dateFrom, dateTo: req.query.dateTo });
    res.json(paginatedResponse(rows, total, page, limit));
});

export const markMessageRead = asyncHandler(async (req, res) => {
    const message = await contactQueries.markMessageRead(req.params.id);
    if (!message) throw new AppError(404, "Contact message not found");
    res.json({ success: true, data: message });
});

export const replyToMessage = asyncHandler(async (req, res) => {
    const original = await contactQueries.findMessageById(req.params.id);
    if (!original) {
        throw new AppError(404, "Contact message not found");
    }

    const result = await sendMail({
        to: original.email,
        ...contactReplyEmail({
            name: original.name,
            originalMessage: original.message,
            replySubject: req.body.subject,
            replyMessage: req.body.message
        })
    });

    if (!result.sent) {
        throw new AppError(502, "Email could not be sent - check the SMTP configuration in the backend .env");
    }

    if (original.status !== "read") {
        await contactQueries.markMessageRead(original.id);
    }

    res.json({ success: true, data: null, message: `Reply sent to ${original.email}` });
});

export const deleteMessage = asyncHandler(async (req, res) => {
    const deleted = await contactQueries.deleteMessage(req.params.id);
    if (!deleted) throw new AppError(404, "Contact message not found");
    res.json({ success: true, data: null });
});
