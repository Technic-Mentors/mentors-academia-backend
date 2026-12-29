import pool from "../../db/pool.js";

export async function listByLessonId(lessonId) {
    const [rows] = await pool.execute(
        "SELECT * FROM lesson_resources WHERE lesson_id = ? ORDER BY created_at ASC, id ASC",
        [lessonId]
    );
    return rows;
}

export async function findById(id) {
    const [rows] = await pool.execute("SELECT * FROM lesson_resources WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function create({ lessonId, title, fileUrl, fileSize }) {
    const [result] = await pool.execute(
        "INSERT INTO lesson_resources (lesson_id, title, file_url, file_size) VALUES (?, ?, ?, ?)",
        [lessonId, title, fileUrl, fileSize || null]
    );
    return findById(result.insertId);
}

export async function deleteById(id) {
    await pool.execute("DELETE FROM lesson_resources WHERE id = ?", [id]);
}
