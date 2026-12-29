import pool from "../../db/pool.js";
import { dateRangeConditions } from "../../utils/dateRangeFilter.js";

export async function listMessages({ limit, offset, status, dateFrom, dateTo }) {
    const where = [];
    const params = [];
    if (status) {
        where.push("status = ?");
        params.push(status);
    }
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "created_at");
    where.push(...dateRange.clauses);
    params.push(...dateRange.params);
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [rows] = await pool.execute(
        `SELECT id, name, email, subject, message, status, created_at FROM contact_messages ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );
    const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM contact_messages ${whereSql}`, params);
    return { rows, total: countRows[0].total };
}

export async function findMessageById(id) {
    const [rows] = await pool.execute(
        "SELECT id, name, email, subject, message, status, created_at FROM contact_messages WHERE id = ? LIMIT 1",
        [id]
    );
    return rows[0] || null;
}

export async function markMessageRead(id) {
    await pool.execute("UPDATE contact_messages SET status = 'read' WHERE id = ?", [id]);
    const [rows] = await pool.execute("SELECT id, name, email, subject, message, status, created_at FROM contact_messages WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function deleteMessage(id) {
    const [result] = await pool.execute("DELETE FROM contact_messages WHERE id = ?", [id]);
    return result.affectedRows > 0;
}

export async function createMessage({ name, email, subject, message }) {
    const [result] = await pool.execute(
        "INSERT INTO contact_messages (name, email, subject, message) VALUES (?, ?, ?, ?)",
        [name, email, subject || null, message]
    );
    return result.insertId;
}
