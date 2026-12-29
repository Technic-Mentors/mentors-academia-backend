import pool from "../../db/pool.js";
import { dateRangeConditions } from "../../utils/dateRangeFilter.js";

export async function createPath({ title, slug, description, thumbnailUrl }) {
    const [result] = await pool.execute(
        "INSERT INTO learning_paths (title, slug, description, thumbnail_url) VALUES (?, ?, ?, ?)",
        [title, slug, description || null, thumbnailUrl || null]
    );
    return findPathById(result.insertId);
}

export async function findPathById(id) {
    const [rows] = await pool.execute("SELECT * FROM learning_paths WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function findPathBySlug(slug) {
    const [rows] = await pool.execute("SELECT * FROM learning_paths WHERE slug = ? LIMIT 1", [slug]);
    return rows[0] || null;
}

export async function slugExists(slug) {
    const [rows] = await pool.execute("SELECT id FROM learning_paths WHERE slug = ? LIMIT 1", [slug]);
    return rows.length > 0;
}

export async function updatePath(id, fields) {
    const columns = [];
    const params = [];
    for (const [key, value] of Object.entries(fields)) {
        columns.push(`${key} = ?`);
        params.push(value);
    }
    if (columns.length === 0) return findPathById(id);
    params.push(id);
    await pool.execute(`UPDATE learning_paths SET ${columns.join(", ")} WHERE id = ?`, params);
    return findPathById(id);
}

export async function deletePath(id) {
    await pool.execute("DELETE FROM learning_path_courses WHERE learning_path_id = ?", [id]);
    await pool.execute("DELETE FROM learning_path_enrollments WHERE learning_path_id = ?", [id]);
    await pool.execute("DELETE FROM specialization_certificates WHERE learning_path_id = ?", [id]);
    await pool.execute("DELETE FROM learning_paths WHERE id = ?", [id]);
}

export async function listPublishedPaths({ limit, offset }) {
    const [rows] = await pool.execute(
        "SELECT * FROM learning_paths WHERE status = 'published' ORDER BY created_at DESC LIMIT ? OFFSET ?",
        [limit, offset]
    );
    const [countRows] = await pool.execute("SELECT COUNT(*) AS total FROM learning_paths WHERE status = 'published'");
    return { rows, total: countRows[0].total };
}

export async function listPathsForAdmin({ limit, offset, dateFrom, dateTo, status }) {
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "created_at");
    const where = [...dateRange.clauses];
    const params = [...dateRange.params];
    if (status) {
        where.push("status = ?");
        params.push(status);
    }
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [rows] = await pool.execute(
        `SELECT * FROM learning_paths ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );
    const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM learning_paths ${whereSql}`, params);
    return { rows, total: countRows[0].total };
}

/**
 * Replaces a path's course list wholesale (same "replace the whole thing"
 * approach as quizzes.queries.js upsertQuiz) - simpler than granular
 * add/remove/reorder endpoints for a form that always submits the full,
 * ordered list at once.
 */
export async function setPathCourses(pathId, courseIds) {
    await pool.execute("DELETE FROM learning_path_courses WHERE learning_path_id = ?", [pathId]);
    let position = 0;
    for (const courseId of courseIds) {
        await pool.execute(
            "INSERT INTO learning_path_courses (learning_path_id, course_id, position) VALUES (?, ?, ?)",
            [pathId, courseId, position++]
        );
    }
}

export async function listCoursesForPath(pathId) {
    const [rows] = await pool.execute(
        `SELECT c.id, c.title, c.slug, c.thumbnail_url, c.price, c.status, c.level, c.duration_text, lpc.position
         FROM learning_path_courses lpc
         JOIN courses c ON c.id = lpc.course_id
         WHERE lpc.learning_path_id = ?
         ORDER BY lpc.position ASC`,
        [pathId]
    );
    return rows;
}

export async function countPublishedPathsContainingCourse(courseId) {
    const [rows] = await pool.execute(
        `SELECT lp.id FROM learning_paths lp
         JOIN learning_path_courses lpc ON lpc.learning_path_id = lp.id
         WHERE lpc.course_id = ?`,
        [courseId]
    );
    return rows.map((r) => r.id);
}

// --- path enrollments --------------------------------------------------

export async function findPathEnrollment(studentId, pathId) {
    const [rows] = await pool.execute(
        "SELECT * FROM learning_path_enrollments WHERE student_id = ? AND learning_path_id = ? LIMIT 1",
        [studentId, pathId]
    );
    return rows[0] || null;
}

export async function createPathEnrollment(studentId, pathId) {
    const [result] = await pool.execute(
        "INSERT INTO learning_path_enrollments (student_id, learning_path_id) VALUES (?, ?)",
        [studentId, pathId]
    );
    const [rows] = await pool.execute("SELECT * FROM learning_path_enrollments WHERE id = ?", [result.insertId]);
    return rows[0];
}

export async function markPathEnrollmentCompleted(id) {
    await pool.execute(
        "UPDATE learning_path_enrollments SET status = 'completed', completed_at = NOW() WHERE id = ?",
        [id]
    );
}

export async function listMyPathEnrollments(studentId) {
    const [rows] = await pool.execute(
        `SELECT pe.*, lp.title AS path_title, lp.slug AS path_slug, lp.thumbnail_url
         FROM learning_path_enrollments pe
         JOIN learning_paths lp ON lp.id = pe.learning_path_id
         WHERE pe.student_id = ?
         ORDER BY pe.enrolled_at DESC`,
        [studentId]
    );
    return rows;
}

/**
 * Every course in the path has a `completed` enrollment for this student -
 * the gate for issuing the combined specialization certificate, mirroring
 * enrollments.controller.js checkAndMaybeIssueCertificate's per-course gate.
 */
export async function allCoursesCompletedForPath(pathId, studentId) {
    const [rows] = await pool.execute(
        `SELECT c.id,
                (SELECT status FROM enrollments e WHERE e.course_id = c.id AND e.student_id = ?) AS enrollment_status
         FROM learning_path_courses lpc
         JOIN courses c ON c.id = lpc.course_id
         WHERE lpc.learning_path_id = ?`,
        [studentId, pathId]
    );
    if (rows.length === 0) return false;
    return rows.every((r) => r.enrollment_status === "completed");
}

// --- specialization certificates ----------------------------------------

export async function findSpecializationCertificate(pathId, studentId) {
    const [rows] = await pool.execute(
        "SELECT * FROM specialization_certificates WHERE learning_path_id = ? AND student_id = ? LIMIT 1",
        [pathId, studentId]
    );
    return rows[0] || null;
}

export async function createSpecializationCertificate({ pathId, studentId, certificateNumber, pdfUrl }) {
    const [result] = await pool.execute(
        "INSERT INTO specialization_certificates (learning_path_id, student_id, certificate_number, pdf_url) VALUES (?, ?, ?, ?)",
        [pathId, studentId, certificateNumber, pdfUrl]
    );
    const [rows] = await pool.execute("SELECT * FROM specialization_certificates WHERE id = ?", [result.insertId]);
    return rows[0];
}

export async function listMySpecializationCertificates(studentId) {
    const [rows] = await pool.execute(
        `SELECT sc.*, lp.title AS path_title
         FROM specialization_certificates sc
         JOIN learning_paths lp ON lp.id = sc.learning_path_id
         WHERE sc.student_id = ?
         ORDER BY sc.issued_at DESC`,
        [studentId]
    );
    return rows;
}

export async function findSpecializationCertificateByNumber(number) {
    const [rows] = await pool.execute(
        `SELECT sc.*, lp.title AS path_title, u.name AS student_name
         FROM specialization_certificates sc
         JOIN learning_paths lp ON lp.id = sc.learning_path_id
         JOIN users u ON u.id = sc.student_id
         WHERE sc.certificate_number = ?
         LIMIT 1`,
        [number]
    );
    return rows[0] || null;
}
