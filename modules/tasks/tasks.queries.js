import pool from "../../db/pool.js";

export async function findTaskById(id) {
    const [rows] = await pool.execute("SELECT * FROM tasks WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function createTask({ courseId, lessonId, instructorId, title, description, dueDate, totalMarks, isPeerReviewed, attachmentUrl }) {
    const [result] = await pool.execute(
        `INSERT INTO tasks (course_id, lesson_id, instructor_id, title, description, due_date, total_marks, is_peer_reviewed, attachment_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [courseId, lessonId || null, instructorId, title, description || null, dueDate || null, totalMarks || null, isPeerReviewed ? 1 : 0, attachmentUrl || null]
    );
    return findTaskById(result.insertId);
}

export async function updateTask(id, fields) {
    const columns = [];
    const params = [];
    for (const [key, value] of Object.entries(fields)) {
        columns.push(`${key} = ?`);
        params.push(value);
    }
    if (columns.length === 0) return findTaskById(id);
    params.push(id);
    await pool.execute(`UPDATE tasks SET ${columns.join(", ")} WHERE id = ?`, params);
    return findTaskById(id);
}

export async function deleteTaskCascade(id) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        // No FK/cascade at the DB level - the application does the cascade
        // explicitly inside a transaction (PROJECT_PLAN.md §13).
        await connection.execute("DELETE FROM task_peer_reviews WHERE task_id = ?", [id]);
        await connection.execute("DELETE FROM task_results WHERE task_id = ?", [id]);
        await connection.execute("DELETE FROM task_submissions WHERE task_id = ?", [id]);
        await connection.execute("DELETE FROM tasks WHERE id = ?", [id]);
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

export async function listTasksByCourse({ courseId, limit, offset }) {
    const [rows] = await pool.execute(
        `SELECT * FROM tasks WHERE course_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?`,
        [courseId, limit, offset]
    );
    const [countRows] = await pool.execute("SELECT COUNT(*) AS total FROM tasks WHERE course_id = ?", [courseId]);
    return { rows, total: countRows[0].total };
}

// --- submissions ---

export async function findSubmissionByTaskAndStudent(taskId, studentId) {
    const [rows] = await pool.execute(
        "SELECT * FROM task_submissions WHERE task_id = ? AND student_id = ? LIMIT 1",
        [taskId, studentId]
    );
    return rows[0] || null;
}

export async function findSubmissionById(id) {
    const [rows] = await pool.execute("SELECT * FROM task_submissions WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function createSubmission({ taskId, studentId, description, attachmentUrl }) {
    const [result] = await pool.execute(
        `INSERT INTO task_submissions (task_id, student_id, description, attachment_url)
         VALUES (?, ?, ?, ?)`,
        [taskId, studentId, description, attachmentUrl || null]
    );
    return findSubmissionById(result.insertId);
}

export async function listSubmissionsForStudent(studentId) {
    const [rows] = await pool.execute(
        `SELECT ts.*, t.title AS task_title, t.course_id, c.title AS course_title, tr.obtained_marks, t.total_marks
         FROM task_submissions ts
         JOIN tasks t ON t.id = ts.task_id
         JOIN courses c ON c.id = t.course_id
         LEFT JOIN task_results tr ON tr.task_id = ts.task_id AND tr.student_id = ts.student_id
         WHERE ts.student_id = ?
         ORDER BY ts.submitted_at DESC`,
        [studentId]
    );
    return rows;
}

export async function listSubmissionsByTask({ taskId, limit, offset }) {
    const [rows] = await pool.execute(
        `SELECT ts.*, u.name AS student_name, u.email AS student_email, tr.obtained_marks, tr.graded_at,
                (SELECT COUNT(*) FROM task_peer_reviews pr WHERE pr.submission_id = ts.id) AS peer_reviews_assigned,
                (SELECT COUNT(*) FROM task_peer_reviews pr WHERE pr.submission_id = ts.id AND pr.submitted_at IS NOT NULL) AS peer_reviews_submitted,
                (SELECT AVG(pr.score) FROM task_peer_reviews pr WHERE pr.submission_id = ts.id AND pr.submitted_at IS NOT NULL) AS peer_avg_score
         FROM task_submissions ts
         JOIN users u ON u.id = ts.student_id
         LEFT JOIN task_results tr ON tr.task_id = ts.task_id AND tr.student_id = ts.student_id
         WHERE ts.task_id = ?
         ORDER BY ts.submitted_at DESC
         LIMIT ? OFFSET ?`,
        [taskId, limit, offset]
    );
    const [countRows] = await pool.execute(
        "SELECT COUNT(*) AS total FROM task_submissions WHERE task_id = ?",
        [taskId]
    );
    return { rows, total: countRows[0].total };
}

export async function findOwnSubmissionWithGrade(taskId, studentId) {
    const [rows] = await pool.execute(
        `SELECT ts.*, tr.obtained_marks, tr.graded_at
         FROM task_submissions ts
         LEFT JOIN task_results tr ON tr.task_id = ts.task_id AND tr.student_id = ts.student_id
         WHERE ts.task_id = ? AND ts.student_id = ?
         LIMIT 1`,
        [taskId, studentId]
    );
    return rows[0] || null;
}

// --- grading ---

export async function upsertResult({ taskId, studentId, submissionId, obtainedMarks, gradedBy }) {
    await pool.execute(
        `INSERT INTO task_results (task_id, student_id, submission_id, obtained_marks, graded_by, graded_at)
         VALUES (?, ?, ?, ?, ?, NOW())
         ON DUPLICATE KEY UPDATE
            submission_id = VALUES(submission_id),
            obtained_marks = VALUES(obtained_marks),
            graded_by = VALUES(graded_by),
            graded_at = VALUES(graded_at)`,
        [taskId, studentId, submissionId, obtainedMarks, gradedBy]
    );
    const [rows] = await pool.execute(
        "SELECT * FROM task_results WHERE task_id = ? AND student_id = ? LIMIT 1",
        [taskId, studentId]
    );
    return rows[0] || null;
}

// --- rubrics (optional, per-task) -------------------------------------------

export async function listRubricCriteria(taskId) {
    const [rows] = await pool.execute(
        "SELECT * FROM task_rubric_criteria WHERE task_id = ? ORDER BY position ASC, id ASC",
        [taskId]
    );
    return rows;
}

export async function replaceRubricCriteria(taskId, criteria) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        await connection.execute("DELETE FROM task_rubric_criteria WHERE task_id = ?", [taskId]);
        for (const [index, criterion] of criteria.entries()) {
            await connection.execute(
                "INSERT INTO task_rubric_criteria (task_id, label, max_marks, position) VALUES (?, ?, ?, ?)",
                [taskId, criterion.label, criterion.maxMarks, index]
            );
        }
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
    return listRubricCriteria(taskId);
}

export async function getCriterionScores(taskId, studentId) {
    const [rows] = await pool.execute(
        `SELECT crs.*, c.label, c.max_marks
         FROM task_result_criterion_scores crs
         JOIN task_rubric_criteria c ON c.id = crs.criterion_id
         WHERE crs.task_id = ? AND crs.student_id = ?
         ORDER BY c.position ASC`,
        [taskId, studentId]
    );
    return rows;
}

export async function setCriterionScores(taskId, studentId, scores) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        await connection.execute("DELETE FROM task_result_criterion_scores WHERE task_id = ? AND student_id = ?", [taskId, studentId]);
        for (const entry of scores) {
            await connection.execute(
                "INSERT INTO task_result_criterion_scores (task_id, student_id, criterion_id, score, feedback) VALUES (?, ?, ?, ?, ?)",
                [taskId, studentId, entry.criterionId, entry.score, entry.feedback || null]
            );
        }
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
    return getCriterionScores(taskId, studentId);
}
