import pool from "../../db/pool.js";
import { dateRangeConditions } from "../../utils/dateRangeFilter.js";

export async function findById(id) {
    const [rows] = await pool.execute("SELECT * FROM testimonials WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function findByStudentId(studentId) {
    const [rows] = await pool.execute("SELECT * FROM testimonials WHERE student_id = ? LIMIT 1", [studentId]);
    return rows[0] || null;
}

export async function create({ studentId, message, rating }) {
    const [result] = await pool.execute(
        "INSERT INTO testimonials (student_id, message, rating) VALUES (?, ?, ?)",
        [studentId, message, rating ?? null]
    );
    return findById(result.insertId);
}

export async function listForAdmin({ limit, offset, status, dateFrom, dateTo }) {
    const where = [];
    const params = [];
    if (status) {
        where.push("t.status = ?");
        params.push(status);
    }
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "t.created_at");
    where.push(...dateRange.clauses);
    params.push(...dateRange.params);
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [rows] = await pool.execute(
        `SELECT t.*, u.name AS student_name, u.email AS student_email, u.avatar_url AS student_avatar_url
         FROM testimonials t
         JOIN users u ON u.id = t.student_id
         ${whereSql}
         ORDER BY t.created_at DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );

    const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM testimonials t ${whereSql}`, params);
    return { rows, total: countRows[0].total };
}

export async function setStatus(id, { status, reviewedBy, rejectionReason }) {
    await pool.execute(
        `UPDATE testimonials SET status = ?, reviewed_by = ?, reviewed_at = NOW(), rejection_reason = ? WHERE id = ?`,
        [status, reviewedBy, rejectionReason || null, id]
    );
    return findById(id);
}

export async function listApproved(limit) {
    const [rows] = await pool.execute(
        `SELECT t.id, t.message, t.rating, t.reviewed_at, u.name AS student_name, u.avatar_url AS student_avatar_url
         FROM testimonials t
         JOIN users u ON u.id = t.student_id
         WHERE t.status = 'approved'
         ORDER BY t.reviewed_at DESC
         LIMIT ?`,
        [limit]
    );
    return rows;
}
