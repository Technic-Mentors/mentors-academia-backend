import pool from "../../db/pool.js";
import { dateRangeConditions } from "../../utils/dateRangeFilter.js";

export async function createRefundRequest({ enrollmentId, studentId, courseId, reason }) {
    const [result] = await pool.execute(
        `INSERT INTO refund_requests (enrollment_id, student_id, course_id, reason)
         VALUES (?, ?, ?, ?)`,
        [enrollmentId, studentId, courseId, reason]
    );
    return findRefundRequestById(result.insertId);
}

export async function findRefundRequestById(id) {
    const [rows] = await pool.execute("SELECT * FROM refund_requests WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function findPendingRefundForEnrollment(enrollmentId) {
    const [rows] = await pool.execute(
        "SELECT * FROM refund_requests WHERE enrollment_id = ? AND status = 'pending' LIMIT 1",
        [enrollmentId]
    );
    return rows[0] || null;
}

export async function listRefundRequestsForStudent(studentId) {
    const [rows] = await pool.execute(
        `SELECT r.*, c.title AS course_title
         FROM refund_requests r
         JOIN courses c ON c.id = r.course_id
         WHERE r.student_id = ?
         ORDER BY r.created_at DESC`,
        [studentId]
    );
    return rows;
}

/**
 * The admin-wide review queue - mirrors payments.queries.js listPayments
 * exactly (same pagination/date-range/status-filter shape).
 */
export async function listRefundRequests({ limit, offset, status, dateFrom, dateTo }) {
    const where = status ? ["r.status = ?"] : [];
    const params = status ? [status] : [];
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "r.created_at");
    where.push(...dateRange.clauses);
    params.push(...dateRange.params);
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [rows] = await pool.execute(
        `SELECT r.*, u.name AS student_name, u.email AS student_email,
                c.title AS course_title, c.price AS course_price
         FROM refund_requests r
         JOIN users u ON u.id = r.student_id
         JOIN courses c ON c.id = r.course_id
         ${whereSql}
         ORDER BY r.status = 'pending' DESC, r.created_at ASC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );
    const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM refund_requests r ${whereSql}`, params);
    return { rows, total: countRows[0].total };
}

export async function setRefundReview(id, { status, reviewedBy, rejectionReason = null }) {
    await pool.execute(
        `UPDATE refund_requests
         SET status = ?, reviewed_by = ?, reviewed_at = NOW(), rejection_reason = ?
         WHERE id = ?`,
        [status, reviewedBy, rejectionReason, id]
    );
    return findRefundRequestById(id);
}
