import pool from "../../db/pool.js";

export async function listForStudentLesson(studentId, lessonId) {
    const [rows] = await pool.execute(
        "SELECT * FROM lesson_notes WHERE student_id = ? AND lesson_id = ? ORDER BY created_at DESC",
        [studentId, lessonId]
    );
    return rows;
}

export async function findById(id) {
    const [rows] = await pool.execute("SELECT * FROM lesson_notes WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function create({ studentId, lessonId, body }) {
    const [result] = await pool.execute(
        "INSERT INTO lesson_notes (student_id, lesson_id, body) VALUES (?, ?, ?)",
        [studentId, lessonId, body]
    );
    return findById(result.insertId);
}

export async function update(id, body) {
    await pool.execute("UPDATE lesson_notes SET body = ? WHERE id = ?", [body, id]);
    return findById(id);
}

export async function deleteById(id) {
    await pool.execute("DELETE FROM lesson_notes WHERE id = ?", [id]);
}
