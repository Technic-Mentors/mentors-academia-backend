import pool from "../../db/pool.js";

export async function listByCourseId(courseId) {
    const [rows] = await pool.execute(
        `SELECT a.*, u.name AS instructor_name
         FROM course_announcements a
         JOIN users u ON u.id = a.instructor_id
         WHERE a.course_id = ?
         ORDER BY a.created_at DESC`,
        [courseId]
    );
    return rows;
}

export async function findById(id) {
    const [rows] = await pool.execute("SELECT * FROM course_announcements WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function create({ courseId, instructorId, title, message }) {
    const [result] = await pool.execute(
        "INSERT INTO course_announcements (course_id, instructor_id, title, message) VALUES (?, ?, ?, ?)",
        [courseId, instructorId, title, message]
    );
    return findById(result.insertId);
}

export async function deleteById(id) {
    await pool.execute("DELETE FROM course_announcements WHERE id = ?", [id]);
}
