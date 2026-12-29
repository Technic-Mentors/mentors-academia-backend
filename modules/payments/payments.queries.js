import pool from "../../db/pool.js";
import { dateRangeConditions } from "../../utils/dateRangeFilter.js";

const DEFAULT_PAYMENT_SETTINGS = {
    id: 1,
    bank_details: null,
    qr_image_url: null
};

export async function getPaymentSettings() {
    const [rows] = await pool.execute("SELECT * FROM payment_settings WHERE id = 1 LIMIT 1");
    return rows[0] || DEFAULT_PAYMENT_SETTINGS;
}

export async function updatePaymentSettings({ bankDetails, qrImageUrl }) {
    const columns = [];
    const params = [];
    if (bankDetails !== undefined) {
        columns.push("bank_details = ?");
        params.push(bankDetails);
    }
    if (qrImageUrl !== undefined) {
        columns.push("qr_image_url = ?");
        params.push(qrImageUrl);
    }
    if (columns.length > 0) {
        await pool.execute(`UPDATE payment_settings SET ${columns.join(", ")} WHERE id = 1`, params);
    }
    return getPaymentSettings();
}

/**
 * Every payment-related enrollment (pending/approved/rejected), across every
 * course - the admin-wide review queue. Free-course enrollments
 * (payment_status = 'not_required') never show up here at all, since
 * they're not actually payment records. Filterable down to one status
 * (e.g. just 'pending') when the admin wants the review queue specifically.
 */
export async function listPayments({ limit, offset, status, dateFrom, dateTo }) {
    const where = status ? ["e.payment_status = ?"] : ["e.payment_status != 'not_required'"];
    const params = status ? [status] : [];
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "e.created_at");
    where.push(...dateRange.clauses);
    params.push(...dateRange.params);
    const whereSql = `WHERE ${where.join(" AND ")}`;

    const [rows] = await pool.execute(
        `SELECT e.*, u.name AS student_name, u.email AS student_email,
                c.title AS course_title, c.price AS course_price
         FROM enrollments e
         JOIN users u ON u.id = e.student_id
         JOIN courses c ON c.id = e.course_id
         ${whereSql}
         ORDER BY e.payment_reviewed_at IS NULL DESC, e.created_at ASC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );
    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total FROM enrollments e ${whereSql}`,
        params
    );
    return { rows, total: countRows[0].total };
}

// Stats cards for the Revenue report - scoped to the same date range as the
// table, but deliberately ignoring the table's own status filter so the
// breakdown stays meaningful no matter which status the admin is viewing.
export async function getPaymentStats({ dateFrom, dateTo } = {}) {
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "e.created_at");
    const where = ["e.payment_status != 'not_required'", ...dateRange.clauses];
    const whereSql = `WHERE ${where.join(" AND ")}`;

    const [rows] = await pool.execute(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM(e.payment_status = 'approved'), 0) AS approved,
                COALESCE(SUM(e.payment_status = 'pending'), 0) AS pending,
                COALESCE(SUM(CASE WHEN e.payment_status = 'approved' THEN c.price ELSE 0 END), 0) AS revenue
         FROM enrollments e
         JOIN courses c ON c.id = e.course_id
         ${whereSql}`,
        dateRange.params
    );
    return rows[0];
}

/**
 * Instructor keeps 100% of a paid course's price for every enrollment whose
 * payment was approved AND whose enrollment itself is approved/completed -
 * no platform commission is modeled anywhere in this schema.
 */
export async function getInstructorEarnings(instructorId) {
    const [rows] = await pool.execute(
        `SELECT c.id AS course_id, c.title, COUNT(*) AS paid_enrollments, COALESCE(SUM(c.price), 0) AS revenue
         FROM enrollments e
         JOIN courses c ON c.id = e.course_id
         WHERE c.instructor_id = ? AND e.payment_status = 'approved' AND e.status IN ('approved','completed')
         GROUP BY c.id, c.title
         ORDER BY revenue DESC`,
        [instructorId]
    );
    return rows;
}

export async function setPaymentReview(id, { paymentStatus, reviewedBy, rejectionReason = null }) {
    await pool.execute(
        `UPDATE enrollments
         SET payment_status = ?, payment_reviewed_by = ?, payment_reviewed_at = NOW(), payment_rejection_reason = ?
         WHERE id = ?`,
        [paymentStatus, reviewedBy, rejectionReason, id]
    );
    const [rows] = await pool.execute("SELECT * FROM enrollments WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}
