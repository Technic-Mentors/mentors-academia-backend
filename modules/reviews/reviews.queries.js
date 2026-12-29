import pool from "../../db/pool.js";

export async function findReview(courseId, studentId) {
    const [rows] = await pool.execute(
        "SELECT * FROM reviews WHERE course_id = ? AND student_id = ? LIMIT 1",
        [courseId, studentId]
    );
    return rows[0] || null;
}

export async function createReview({ courseId, studentId, rating, comment }) {
    const [result] = await pool.execute(
        "INSERT INTO reviews (course_id, student_id, rating, comment) VALUES (?, ?, ?, ?)",
        [courseId, studentId, rating, comment || null]
    );
    const [rows] = await pool.execute("SELECT * FROM reviews WHERE id = ? LIMIT 1", [result.insertId]);
    return rows[0];
}

export async function findReviewById(id) {
    const [rows] = await pool.execute("SELECT * FROM reviews WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

// An edit changes what's being said, so it goes back through moderation -
// the previously approved text is no longer what an admin signed off on.
export async function updateReview(id, { rating, comment }) {
    await pool.execute(
        "UPDATE reviews SET rating = ?, comment = ?, status = 'pending', reviewed_by = NULL, reviewed_at = NULL, rejection_reason = NULL WHERE id = ?",
        [rating, comment || null, id]
    );
    return findReviewById(id);
}

export async function deleteReview(id) {
    await pool.execute("DELETE FROM reviews WHERE id = ?", [id]);
}

export async function setStatus(id, { status, reviewedBy, rejectionReason }) {
    await pool.execute(
        "UPDATE reviews SET status = ?, reviewed_by = ?, reviewed_at = NOW(), rejection_reason = ? WHERE id = ?",
        [status, reviewedBy, rejectionReason || null, id]
    );
    return findReviewById(id);
}

// The admin-wide moderation queue - every review across every course.
export async function listAllReviews({ limit, offset, rating, courseId, status }) {
    const where = [];
    const params = [];
    if (rating) {
        where.push("r.rating = ?");
        params.push(rating);
    }
    if (courseId) {
        where.push("r.course_id = ?");
        params.push(courseId);
    }
    if (status) {
        where.push("r.status = ?");
        params.push(status);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [rows] = await pool.execute(
        `SELECT r.*, u.name AS student_name, u.email AS student_email, c.title AS course_title
         FROM reviews r
         JOIN users u ON u.id = r.student_id
         JOIN courses c ON c.id = r.course_id
         ${whereSql}
         ORDER BY r.created_at DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );
    const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM reviews r ${whereSql}`, params);
    return { rows, total: countRows[0].total };
}

const SORT_SQL = {
    newest: "r.created_at DESC",
    oldest: "r.created_at ASC",
    highest: "r.rating DESC, r.created_at DESC",
    lowest: "r.rating ASC, r.created_at DESC"
};

export async function listByCourse({ courseId, limit, offset, sort, rating }) {
    const where = ["r.course_id = ?", "r.status = 'approved'"];
    const params = [courseId];
    if (rating) {
        where.push("r.rating = ?");
        params.push(rating);
    }
    const whereSql = `WHERE ${where.join(" AND ")}`;
    const orderSql = SORT_SQL[sort] || SORT_SQL.newest;

    const [rows] = await pool.execute(
        `SELECT r.*, u.name AS student_name
         FROM reviews r
         JOIN users u ON u.id = r.student_id
         ${whereSql}
         ORDER BY ${orderSql}
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );
    const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM reviews r ${whereSql}`, params);
    const [summaryRows] = await pool.execute(
        "SELECT COUNT(*) AS count, COALESCE(AVG(rating), 0) AS average FROM reviews WHERE course_id = ? AND status = 'approved'",
        [courseId]
    );

    return {
        rows,
        total: countRows[0].total,
        summary: {
            count: summaryRows[0].count,
            average: Math.round(Number(summaryRows[0].average) * 10) / 10
        }
    };
}
