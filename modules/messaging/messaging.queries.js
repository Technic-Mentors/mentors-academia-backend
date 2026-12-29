import pool from "../../db/pool.js";

export async function findConversation({ instructorId, studentId, courseId }) {
    const [rows] = await pool.execute(
        "SELECT * FROM conversations WHERE instructor_id = ? AND student_id = ? AND course_id = ? LIMIT 1",
        [instructorId, studentId, courseId]
    );
    return rows[0] || null;
}

export async function findConversationById(id) {
    const [rows] = await pool.execute("SELECT * FROM conversations WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function createConversation({ instructorId, studentId, courseId }) {
    const [result] = await pool.execute(
        "INSERT INTO conversations (instructor_id, student_id, course_id) VALUES (?, ?, ?)",
        [instructorId, studentId, courseId]
    );
    return findConversationById(result.insertId);
}

export async function getOrCreateConversation({ instructorId, studentId, courseId }) {
    const existing = await findConversation({ instructorId, studentId, courseId });
    if (existing) return existing;
    return createConversation({ instructorId, studentId, courseId });
}

export async function listConversationsForUser(userId, role) {
    const column = role === "instructor" ? "instructor_id" : "student_id";
    const otherColumn = role === "instructor" ? "student_id" : "instructor_id";
    const [rows] = await pool.execute(
        `SELECT c.*, u.name AS other_name, u.email AS other_email, co.title AS course_title,
                (SELECT body FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
                (SELECT created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.created_at DESC LIMIT 1) AS last_message_at,
                (SELECT COUNT(*) FROM messages m WHERE m.conversation_id = c.id AND m.sender_id != ? AND m.read_at IS NULL) AS unread_count
         FROM conversations c
         JOIN users u ON u.id = c.${otherColumn}
         JOIN courses co ON co.id = c.course_id
         WHERE c.${column} = ?
         ORDER BY last_message_at IS NULL, last_message_at DESC`,
        [userId, userId]
    );
    return rows;
}

export async function listMessages(conversationId) {
    const [rows] = await pool.execute(
        "SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at ASC",
        [conversationId]
    );
    return rows;
}

export async function createMessage({ conversationId, senderId, body }) {
    const [result] = await pool.execute(
        "INSERT INTO messages (conversation_id, sender_id, body) VALUES (?, ?, ?)",
        [conversationId, senderId, body]
    );
    const [rows] = await pool.execute("SELECT * FROM messages WHERE id = ?", [result.insertId]);
    return rows[0];
}

export async function markRead(conversationId, readerId) {
    await pool.execute(
        "UPDATE messages SET read_at = NOW() WHERE conversation_id = ? AND sender_id != ? AND read_at IS NULL",
        [conversationId, readerId]
    );
}
