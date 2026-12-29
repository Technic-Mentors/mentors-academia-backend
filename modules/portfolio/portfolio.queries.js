import pool from "../../db/pool.js";

export async function listForStudent(studentId) {
    const [rows] = await pool.execute(
        `SELECT p.*, ts.description AS submission_description, ts.attachment_url, ts.submitted_at,
                t.title AS task_title, c.title AS course_title
         FROM portfolio_items p
         JOIN task_submissions ts ON ts.id = p.submission_id
         JOIN tasks t ON t.id = ts.task_id
         JOIN courses c ON c.id = t.course_id
         WHERE p.student_id = ?
         ORDER BY p.created_at DESC`,
        [studentId]
    );
    return rows;
}

export async function listPublicForStudent(studentId) {
    const [rows] = await pool.execute(
        `SELECT p.id, p.note, p.created_at, ts.description AS submission_description, ts.attachment_url, ts.submitted_at,
                t.title AS task_title, c.title AS course_title
         FROM portfolio_items p
         JOIN task_submissions ts ON ts.id = p.submission_id
         JOIN tasks t ON t.id = ts.task_id
         JOIN courses c ON c.id = t.course_id
         WHERE p.student_id = ? AND p.is_public = 1
         ORDER BY p.created_at DESC`,
        [studentId]
    );
    return rows;
}

export async function findBySubmission(studentId, submissionId) {
    const [rows] = await pool.execute(
        "SELECT * FROM portfolio_items WHERE student_id = ? AND submission_id = ? LIMIT 1",
        [studentId, submissionId]
    );
    return rows[0] || null;
}

export async function findById(id) {
    const [rows] = await pool.execute("SELECT * FROM portfolio_items WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function create({ studentId, submissionId, note, isPublic }) {
    const [result] = await pool.execute(
        "INSERT INTO portfolio_items (student_id, submission_id, note, is_public) VALUES (?, ?, ?, ?)",
        [studentId, submissionId, note || null, isPublic ? 1 : 0]
    );
    return findById(result.insertId);
}

export async function update(id, { note, isPublic }) {
    await pool.execute("UPDATE portfolio_items SET note = ?, is_public = ? WHERE id = ?", [note || null, isPublic ? 1 : 0, id]);
    return findById(id);
}

export async function deleteById(id) {
    await pool.execute("DELETE FROM portfolio_items WHERE id = ?", [id]);
}
