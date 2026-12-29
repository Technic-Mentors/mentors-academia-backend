import pool from "../../db/pool.js";

/**
 * Random classmates to assign as reviewers for a submission - any student
 * with an active enrollment in the course, excluding the submitter
 * themselves. Plain SQL RAND() ordering, no weighting/fairness logic (v1).
 */
export async function pickRandomPeers(courseId, excludeStudentId, count) {
    const [rows] = await pool.execute(
        `SELECT DISTINCT student_id FROM enrollments
         WHERE course_id = ? AND student_id != ? AND status IN ('approved', 'completed')
         ORDER BY RAND()
         LIMIT ?`,
        [courseId, excludeStudentId, count]
    );
    return rows.map((r) => r.student_id);
}

export async function assignReviewers(taskId, submissionId, reviewerIds) {
    for (const reviewerId of reviewerIds) {
        await pool.execute(
            "INSERT IGNORE INTO task_peer_reviews (task_id, submission_id, reviewer_student_id) VALUES (?, ?, ?)",
            [taskId, submissionId, reviewerId]
        );
    }
}

export async function findReviewById(id) {
    const [rows] = await pool.execute("SELECT * FROM task_peer_reviews WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

/**
 * Everything assigned to one reviewer, across every task - deliberately
 * never joins task_submissions.student_id/users so the submitter's identity
 * never reaches a reviewer's response (double-blind, per PROJECT_PLAN.md).
 */
export async function listAssignedToReviewer(reviewerId, { status, limit, offset }) {
    const where = ["pr.reviewer_student_id = ?"];
    const params = [reviewerId];
    if (status === "pending") where.push("pr.submitted_at IS NULL");
    if (status === "submitted") where.push("pr.submitted_at IS NOT NULL");
    const whereSql = where.join(" AND ");

    const [rows] = await pool.execute(
        `SELECT pr.id, pr.task_id, pr.submission_id, pr.score, pr.feedback, pr.assigned_at, pr.submitted_at,
                t.title AS task_title, t.total_marks, t.course_id, c.title AS course_title,
                ts.description AS submission_description, ts.attachment_url AS submission_attachment_url
         FROM task_peer_reviews pr
         JOIN tasks t ON t.id = pr.task_id
         JOIN courses c ON c.id = t.course_id
         JOIN task_submissions ts ON ts.id = pr.submission_id
         WHERE ${whereSql}
         ORDER BY pr.assigned_at DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );
    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total FROM task_peer_reviews pr WHERE ${whereSql}`,
        params
    );
    return { rows, total: countRows[0].total };
}

export async function submitReview(id, { score, feedback }) {
    await pool.execute(
        "UPDATE task_peer_reviews SET score = ?, feedback = ?, submitted_at = NOW() WHERE id = ?",
        [score, feedback, id]
    );
    return findReviewById(id);
}

/**
 * The instructor's view of one submission's peer reviews - unlike the
 * reviewer-facing queries above, this intentionally DOES join the reviewer's
 * name, since anonymity in this feature is from other students, not from
 * the instructor who still has to finalize the grade.
 */
export async function listReviewsForSubmission(submissionId) {
    const [rows] = await pool.execute(
        `SELECT pr.*, u.name AS reviewer_name
         FROM task_peer_reviews pr
         JOIN users u ON u.id = pr.reviewer_student_id
         WHERE pr.submission_id = ?
         ORDER BY pr.id ASC`,
        [submissionId]
    );
    return rows;
}
