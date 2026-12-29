import pool from "../db/pool.js";

/**
 * Writes an in-app notification row. Never throws - a notification failing
 * to write should not break the action that triggered it.
 */
export async function notifyUser({ userId, type, title, message }) {
    try {
        await pool.execute(
            `INSERT INTO notifications (user_id, type, title, message)
             VALUES (?, ?, ?, ?)`,
            [userId, type, title, message || null]
        );
    } catch (error) {
        console.error("Failed to write notification:", error.message);
    }
}

export async function notifyUsers(userIds, { type, title, message }) {
    await Promise.all(userIds.map((userId) => notifyUser({ userId, type, title, message })));
}
