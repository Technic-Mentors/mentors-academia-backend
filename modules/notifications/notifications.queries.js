import pool from "../../db/pool.js";

export async function listForUser({ userId, limit, offset, unreadOnly }) {
    const where = ["user_id = ?"];
    const params = [userId];
    if (unreadOnly) {
        where.push("is_read = 0");
    }
    const whereSql = `WHERE ${where.join(" AND ")}`;

    const [rows] = await pool.execute(
        `SELECT * FROM notifications ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );
    const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM notifications ${whereSql}`, params);

    return { rows, total: countRows[0].total };
}

export async function findById(id) {
    const [rows] = await pool.execute("SELECT * FROM notifications WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function markRead(id) {
    await pool.execute("UPDATE notifications SET is_read = 1, read_at = NOW() WHERE id = ?", [id]);
    return findById(id);
}
