import pool from "../../db/pool.js";

/**
 * Per-student performance summary for one course - avg quiz score, avg task
 * score, and a struggling flag (either average below 60%), so an instructor
 * can spot who needs help without opening every submission individually.
 */
export async function listStudentPerformance(courseId) {
    const [rows] = await pool.execute(
        `SELECT
            e.student_id, u.name AS student_name, u.email AS student_email,
            (SELECT COUNT(*) FROM lesson_progress lp WHERE lp.enrollment_id = e.id AND lp.status = 'completed') AS lessons_completed,
            (SELECT COUNT(*) FROM lessons l WHERE l.course_id = e.course_id AND l.status = 'published') AS total_lessons,
            (SELECT COALESCE(AVG(qa.score), NULL) FROM quiz_attempts qa
             JOIN quizzes q ON q.id = qa.quiz_id WHERE q.course_id = e.course_id AND qa.student_id = e.student_id) AS avg_quiz_score,
            (SELECT COUNT(DISTINCT qa.quiz_id) FROM quiz_attempts qa
             JOIN quizzes q ON q.id = qa.quiz_id WHERE q.course_id = e.course_id AND qa.student_id = e.student_id) AS quizzes_taken,
            (SELECT COALESCE(AVG(tr.obtained_marks / t.total_marks * 100), NULL) FROM task_results tr
             JOIN tasks t ON t.id = tr.task_id WHERE t.course_id = e.course_id AND tr.student_id = e.student_id AND t.total_marks > 0) AS avg_task_score,
            (SELECT COUNT(*) FROM task_submissions ts
             JOIN tasks t ON t.id = ts.task_id WHERE t.course_id = e.course_id AND ts.student_id = e.student_id) AS tasks_submitted
         FROM enrollments e
         JOIN users u ON u.id = e.student_id
         WHERE e.course_id = ? AND e.status IN ('approved', 'completed')
         ORDER BY u.name ASC`,
        [courseId]
    );
    return rows.map((row) => {
        const scores = [row.avg_quiz_score, row.avg_task_score].filter((s) => s !== null).map(Number);
        const overallAvg = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
        return { ...row, overall_avg: overallAvg, struggling: overallAvg !== null && overallAvg < 60 };
    });
}

/**
 * Average quiz score per module ("topic") across every student in the
 * course - a low average flags that topic as broadly difficult, distinct
 * from one struggling student.
 */
/**
 * Per-lesson completion rate across every enrolled student in the course -
 * the lesson with the steepest drop from the one before it is the drop-off
 * point. % is rounded; a course with 0 enrolled students returns 0 everywhere
 * rather than dividing by zero.
 */
export async function listLessonEngagement(courseId) {
    const [[{ total }]] = await pool.execute(
        "SELECT COUNT(*) AS total FROM enrollments WHERE course_id = ? AND status IN ('approved', 'completed')",
        [courseId]
    );
    const [rows] = await pool.execute(
        `SELECT l.id AS lesson_id, l.title, l.position, cm.title AS module_title,
                (SELECT COUNT(*) FROM lesson_progress lp
                 JOIN enrollments e ON e.id = lp.enrollment_id
                 WHERE lp.lesson_id = l.id AND lp.status = 'completed' AND e.course_id = l.course_id) AS completed_count
         FROM lessons l
         JOIN course_modules cm ON cm.id = l.module_id
         WHERE l.course_id = ? AND l.status = 'published'
         ORDER BY cm.position ASC, l.position ASC`,
        [courseId]
    );
    return rows.map((row) => ({
        ...row,
        completion_rate: total > 0 ? Math.round((row.completed_count / total) * 100) : 0
    }));
}

export async function getEngagementSummary(courseId) {
    const [[row]] = await pool.execute(
        `SELECT COUNT(*) AS enrolled_count, COALESCE(AVG(time_spent_minutes), 0) AS avg_minutes
         FROM enrollments WHERE course_id = ? AND status IN ('approved', 'completed')`,
        [courseId]
    );
    return { enrolledCount: row.enrolled_count, avgMinutes: Math.round(row.avg_minutes) };
}

export async function getEnrollmentTrendForCourse(courseId) {
    const [rows] = await pool.execute(
        `SELECT DATE(created_at) AS day, COUNT(*) AS count
         FROM enrollments
         WHERE course_id = ? AND created_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)
         GROUP BY DATE(created_at)
         ORDER BY day`,
        [courseId]
    );
    return rows;
}

export async function listTopicDifficulty(courseId) {
    const [rows] = await pool.execute(
        `SELECT cm.id AS module_id, cm.title AS module_title,
                COALESCE(AVG(qa.score), NULL) AS avg_score, COUNT(qa.id) AS attempt_count
         FROM course_modules cm
         JOIN lessons l ON l.module_id = cm.id
         JOIN quizzes q ON q.lesson_id = l.id
         LEFT JOIN quiz_attempts qa ON qa.quiz_id = q.id
         WHERE cm.course_id = ?
         GROUP BY cm.id, cm.title
         ORDER BY cm.position ASC`,
        [courseId]
    );
    return rows;
}
