import pool from "../../db/pool.js";

export async function addToWishlist(studentId, courseId) {
    await pool.execute(
        "INSERT IGNORE INTO wishlists (student_id, course_id) VALUES (?, ?)",
        [studentId, courseId]
    );
}

export async function removeFromWishlist(studentId, courseId) {
    await pool.execute("DELETE FROM wishlists WHERE student_id = ? AND course_id = ?", [studentId, courseId]);
}

export async function isInWishlist(studentId, courseId) {
    const [rows] = await pool.execute(
        "SELECT id FROM wishlists WHERE student_id = ? AND course_id = ? LIMIT 1",
        [studentId, courseId]
    );
    return rows.length > 0;
}

export async function listWishlistForStudent(studentId, { limit, offset }) {
    const [rows] = await pool.execute(
        `SELECT w.id AS wishlist_id, w.created_at AS saved_at, c.*
         FROM wishlists w
         JOIN courses c ON c.id = w.course_id
         WHERE w.student_id = ? AND c.deleted_at IS NULL
         ORDER BY w.created_at DESC
         LIMIT ? OFFSET ?`,
        [studentId, limit, offset]
    );
    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total FROM wishlists w JOIN courses c ON c.id = w.course_id WHERE w.student_id = ? AND c.deleted_at IS NULL`,
        [studentId]
    );
    return { rows, total: countRows[0].total };
}
