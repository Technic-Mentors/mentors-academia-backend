import pool from "../../db/pool.js";

/**
 * Every task with a due date across every course this student is actively
 * enrolled in (approved/completed), plus whether they've already submitted
 * it - the only "deadline" entity that exists in this schema (quizzes have
 * no due_date column). Ordered soonest-first so the UI can just read top to
 * bottom; "overdue" is computed client-side from `due_date` vs now.
 */
export async function listDeadlinesForStudent(studentId) {
    const [rows] = await pool.execute(
        `SELECT t.id AS task_id, t.title, t.due_date, t.course_id, c.title AS course_title,
                EXISTS(SELECT 1 FROM task_submissions ts WHERE ts.task_id = t.id AND ts.student_id = ?) AS submitted
         FROM tasks t
         JOIN courses c ON c.id = t.course_id
         JOIN enrollments e ON e.course_id = t.course_id AND e.student_id = ?
         WHERE t.due_date IS NOT NULL AND e.status IN ('approved', 'completed')
         ORDER BY t.due_date ASC`,
        [studentId, studentId]
    );
    return rows;
}
