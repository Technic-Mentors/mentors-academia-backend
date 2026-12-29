import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import { notifyUser } from "../../utils/notify.js";
import * as coursesQueries from "../courses/courses.queries.js";
import * as enrollmentsQueries from "../enrollments/enrollments.queries.js";
import * as messagingQueries from "./messaging.queries.js";

const ADMIN_ROLES = ["admin", "super_admin"];
const isAdmin = (role) => ADMIN_ROLES.includes(role);

function assertParticipant(conversation, user) {
    const isParticipant = conversation.instructor_id === user.id || conversation.student_id === user.id;
    if (!isParticipant && !isAdmin(user.role)) {
        throw new AppError(403, "You are not part of this conversation");
    }
}

export const listMyConversations = asyncHandler(async (req, res) => {
    const rows = await messagingQueries.listConversationsForUser(req.user.id, req.user.role);
    res.json({ success: true, data: rows });
});

/**
 * An instructor starts (or re-opens) a conversation with a specific enrolled
 * student about their course - the only way a conversation gets created, so
 * there's no open student-initiated-DM surface to moderate.
 */
export const startConversation = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.body.courseId);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    if (!isAdmin(req.user.role) && course.instructor_id !== req.user.id) {
        throw new AppError(403, "You do not have permission to message students in this course");
    }
    const enrollment = await enrollmentsQueries.findEnrollment(req.body.studentId, course.id);
    if (!enrollment || !enrollmentsQueries.hasCourseAccess(enrollment)) {
        throw new AppError(404, "This student is not enrolled in your course");
    }

    const conversation = await messagingQueries.getOrCreateConversation({
        instructorId: course.instructor_id,
        studentId: req.body.studentId,
        courseId: course.id
    });
    res.status(201).json({ success: true, data: conversation });
});

export const listMessages = asyncHandler(async (req, res) => {
    const conversation = await messagingQueries.findConversationById(req.params.id);
    if (!conversation) {
        throw new AppError(404, "Conversation not found");
    }
    assertParticipant(conversation, req.user);

    const messages = await messagingQueries.listMessages(conversation.id);
    await messagingQueries.markRead(conversation.id, req.user.id);
    res.json({ success: true, data: { conversation, messages } });
});

export const sendMessage = asyncHandler(async (req, res) => {
    const conversation = await messagingQueries.findConversationById(req.params.id);
    if (!conversation) {
        throw new AppError(404, "Conversation not found");
    }
    assertParticipant(conversation, req.user);

    const body = (req.body.body || "").trim();
    if (!body) {
        throw new AppError(400, "Write something before sending");
    }

    const message = await messagingQueries.createMessage({ conversationId: conversation.id, senderId: req.user.id, body });

    const recipientId = conversation.instructor_id === req.user.id ? conversation.student_id : conversation.instructor_id;
    await notifyUser({
        userId: recipientId,
        type: "message",
        title: "New message",
        message: body.length > 100 ? `${body.slice(0, 100)}...` : body
    });

    res.status(201).json({ success: true, data: message });
});
