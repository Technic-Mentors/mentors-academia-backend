import pool from "../../db/pool.js";
import { dateRangeConditions } from "../../utils/dateRangeFilter.js";

export async function findEnrollment(studentId, courseId) {
    const [rows] = await pool.execute(
        "SELECT * FROM enrollments WHERE student_id = ? AND course_id = ? LIMIT 1",
        [studentId, courseId]
    );
    return rows[0] || null;
}

export async function findEnrollmentById(id) {
    const [rows] = await pool.execute("SELECT * FROM enrollments WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function createEnrollment({ studentId, courseId, status }) {
    const [result] = await pool.execute(
        `INSERT INTO enrollments (student_id, course_id, status, approved_at, approved_by)
         VALUES (?, ?, ?, ?, ?)`,
        [studentId, courseId, status, status === "approved" ? new Date() : null, null]
    );
    return findEnrollmentById(result.insertId);
}

/**
 * Re-enrolling after a cancelled/rejected enrollment updates the existing row
 * instead of inserting a new one - the UNIQUE(student_id, course_id) key means
 * a second insert would fail, and this preserves enrollment history (PROJECT_PLAN.md §9.11).
 */
export async function reactivateEnrollment(id, status) {
    await pool.execute(
        `UPDATE enrollments
         SET status = ?, enrolled_at = NOW(), approved_at = ?, approved_by = NULL
         WHERE id = ?`,
        [status, status === "approved" ? new Date() : null, id]
    );
    return findEnrollmentById(id);
}

export async function markEnrollmentCompleted(id) {
    await pool.execute("UPDATE enrollments SET status = 'completed' WHERE id = ?", [id]);
    return findEnrollmentById(id);
}

export async function trackTime(id, minutesToAdd) {
    await pool.execute(
        "UPDATE enrollments SET time_spent_minutes = time_spent_minutes + ?, last_tracked_at = NOW() WHERE id = ?",
        [minutesToAdd, id]
    );
    return findEnrollmentById(id);
}

export async function setPaymentProof(id, { paymentStatus, paymentProofUrl }) {
    await pool.execute(
        "UPDATE enrollments SET payment_status = ?, payment_proof_url = ? WHERE id = ?",
        [paymentStatus, paymentProofUrl, id]
    );
    return findEnrollmentById(id);
}

// Used by refund approval - updates payment_status alone, leaving the
// original payment_proof_url (the student's payment screenshot) intact as a
// record of what was refunded.
export async function setPaymentStatus(id, paymentStatus) {
    await pool.execute("UPDATE enrollments SET payment_status = ? WHERE id = ?", [paymentStatus, id]);
    return findEnrollmentById(id);
}

/**
 * The one real gate for "can this student actually access the course right
 * now" - their enrollment must be approved/completed AND, for a paid course,
 * their payment must be approved (or not required at all for a free one).
 */
export function hasCourseAccess(enrollment) {
    return ["approved", "completed"].includes(enrollment.status) && ["not_required", "approved"].includes(enrollment.payment_status);
}

export async function countApprovedEnrollments(courseId) {
    const [rows] = await pool.execute(
        "SELECT COUNT(*) AS total FROM enrollments WHERE course_id = ? AND status IN ('approved','completed')",
        [courseId]
    );
    return rows[0].total;
}

export async function listApprovedStudentIdsForCourse(courseId) {
    const [rows] = await pool.execute(
        "SELECT student_id FROM enrollments WHERE course_id = ? AND status IN ('approved','completed')",
        [courseId]
    );
    return rows.map((row) => row.student_id);
}

export async function getOldestWaitlisted(courseId) {
    const [rows] = await pool.execute(
        "SELECT * FROM enrollments WHERE course_id = ? AND status = 'waitlisted' ORDER BY enrolled_at ASC LIMIT 1",
        [courseId]
    );
    return rows[0] || null;
}

export async function setEnrollmentStatus(id, { status, approvedBy = null }) {
    await pool.execute(
        `UPDATE enrollments
         SET status = ?, approved_by = ?, approved_at = ?
         WHERE id = ?`,
        [status, approvedBy, status === "approved" ? new Date() : null, id]
    );
    return findEnrollmentById(id);
}

export async function listEnrollmentsForStudent({ studentId, limit, offset, status, search, dateFrom, dateTo }) {
    const where = ["e.student_id = ?"];
    const params = [studentId];
    if (status) {
        where.push("e.status = ?");
        params.push(status);
    }
    if (search) {
        where.push("c.title LIKE ?");
        params.push(`%${search}%`);
    }
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "e.created_at");
    where.push(...dateRange.clauses);
    params.push(...dateRange.params);
    const whereSql = `WHERE ${where.join(" AND ")}`;

    const [rows] = await pool.execute(
        `SELECT e.*, c.title AS course_title, c.slug AS course_slug, c.thumbnail_url,
                (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id AND l.status = 'published') AS total_lessons,
                (SELECT COUNT(*) FROM lesson_progress lp WHERE lp.enrollment_id = e.id AND lp.status = 'completed') AS completed_lessons
         FROM enrollments e
         JOIN courses c ON c.id = e.course_id
         ${whereSql}
         ORDER BY e.created_at DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );
    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total FROM enrollments e JOIN courses c ON c.id = e.course_id ${whereSql}`,
        params
    );

    return { rows, total: countRows[0].total };
}

export async function listEnrollmentsForCourse({ courseId, limit, offset, status }) {
    const where = ["e.course_id = ?"];
    const params = [courseId];
    if (status) {
        where.push("e.status = ?");
        params.push(status);
    }
    const whereSql = `WHERE ${where.join(" AND ")}`;

    const [rows] = await pool.execute(
        `SELECT e.*, u.name AS student_name, u.email AS student_email,
                (SELECT COUNT(*) FROM lesson_progress lp WHERE lp.enrollment_id = e.id AND lp.status = 'completed') AS completed_lessons
         FROM enrollments e
         JOIN users u ON u.id = e.student_id
         ${whereSql}
         ORDER BY e.created_at DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );
    const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM enrollments e ${whereSql}`, params);

    return { rows, total: countRows[0].total };
}

// --- lesson progress ---

export async function upsertLessonProgress({ enrollmentId, lessonId, status }) {
    await pool.execute(
        `INSERT INTO lesson_progress (enrollment_id, lesson_id, status, completed_at)
         VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE status = VALUES(status), completed_at = VALUES(completed_at)`,
        [enrollmentId, lessonId, status, status === "completed" ? new Date() : null]
    );
}

export async function countPublishedLessonsInCourse(courseId) {
    const [rows] = await pool.execute(
        "SELECT COUNT(*) AS total FROM lessons WHERE course_id = ? AND status = 'published'",
        [courseId]
    );
    return rows[0].total;
}

export async function countCompletedLessonsForEnrollment(enrollmentId) {
    const [rows] = await pool.execute(
        "SELECT COUNT(*) AS total FROM lesson_progress WHERE enrollment_id = ? AND status = 'completed'",
        [enrollmentId]
    );
    return rows[0].total;
}

export async function listProgressForEnrollment(enrollmentId) {
    const [rows] = await pool.execute(
        `SELECT l.id AS lesson_id, l.title, l.description, l.video_url, l.module_id, l.release_at, lp.status, lp.completed_at,
                (l.release_at IS NOT NULL AND l.release_at > NOW()) AS locked,
                EXISTS(SELECT 1 FROM quizzes q WHERE q.lesson_id = l.id) AS has_quiz,
                EXISTS(SELECT 1 FROM lesson_resources r WHERE r.lesson_id = l.id) AS has_resources
         FROM lessons l
         LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.enrollment_id = ?
         WHERE l.course_id = (SELECT course_id FROM enrollments WHERE id = ?)
         ORDER BY l.module_id ASC, l.position ASC`,
        [enrollmentId, enrollmentId]
    );
    return rows;
}
