import pool from "../../db/pool.js";

export async function listForStudentLesson(studentId, lessonId) {
    const [rows] = await pool.execute(
        "SELECT * FROM video_bookmarks WHERE student_id = ? AND lesson_id = ? ORDER BY timestamp_seconds ASC",
        [studentId, lessonId]
    );
    return rows;
}

export async function findById(id) {
    const [rows] = await pool.execute("SELECT * FROM video_bookmarks WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function create({ studentId, lessonId, timestampSeconds, title }) {
    const [result] = await pool.execute(
        "INSERT INTO video_bookmarks (student_id, lesson_id, timestamp_seconds, title) VALUES (?, ?, ?, ?)",
        [studentId, lessonId, timestampSeconds, title || null]
    );
    return findById(result.insertId);
}

export async function update(id, { title }) {
    await pool.execute("UPDATE video_bookmarks SET title = ? WHERE id = ?", [title, id]);
    return findById(id);
}

export async function deleteById(id) {
    await pool.execute("DELETE FROM video_bookmarks WHERE id = ?", [id]);
}
