import pool from "../../db/pool.js";

/**
 * Students who were actively studying (have a streak) but have gone quiet
 * for `days` or more - the "you haven't studied in a while" nudge.
 */
export async function listInactiveStreakStudents(days) {
    const [rows] = await pool.execute(
        `SELECT s.student_id, u.name, u.email
         FROM student_streaks s
         JOIN users u ON u.id = s.student_id
         WHERE s.current_streak > 0 AND DATEDIFF(CURDATE(), s.last_activity_date) >= ?`,
        [days]
    );
    return rows;
}

/**
 * Enrolled students with a task due within `daysAhead` that they haven't
 * submitted yet - one row per (student, task) due soon.
 */
export async function listUpcomingUnsubmittedTasks(daysAhead) {
    const [rows] = await pool.execute(
        `SELECT e.student_id, u.name, u.email, t.id AS task_id, t.title AS task_title, t.due_date, c.title AS course_title
         FROM tasks t
         JOIN courses c ON c.id = t.course_id
         JOIN enrollments e ON e.course_id = t.course_id AND e.status IN ('approved', 'completed')
         JOIN users u ON u.id = e.student_id
         WHERE t.due_date IS NOT NULL
           AND t.due_date BETWEEN NOW() AND DATE_ADD(NOW(), INTERVAL ? DAY)
           AND NOT EXISTS (SELECT 1 FROM task_submissions ts WHERE ts.task_id = t.id AND ts.student_id = e.student_id)`,
        [daysAhead]
    );
    return rows;
}

/**
 * Enrolled-but-not-completed students who haven't touched the course's
 * lessons in a while - "pick up where you left off" for an unfinished course,
 * distinct from the streak-wide reminder above (this is per-course).
 */
export async function listUnfinishedCourseReminders(days) {
    const [rows] = await pool.execute(
        `SELECT e.student_id, u.name, u.email, e.course_id, c.title AS course_title
         FROM enrollments e
         JOIN courses c ON c.id = e.course_id
         JOIN users u ON u.id = e.student_id
         WHERE e.status = 'approved'
           AND (e.updated_at IS NULL OR DATEDIFF(CURDATE(), e.updated_at) >= ?)`,
        [days]
    );
    return rows;
}

export async function hasBeenReminded(studentId, reminderKey, periodKey) {
    const [rows] = await pool.execute(
        "SELECT id FROM reminder_log WHERE student_id = ? AND reminder_key = ? AND period_key = ? LIMIT 1",
        [studentId, reminderKey, periodKey]
    );
    return rows.length > 0;
}

export async function logReminder(studentId, reminderKey, periodKey) {
    const [result] = await pool.execute(
        "INSERT IGNORE INTO reminder_log (student_id, reminder_key, period_key) VALUES (?, ?, ?)",
        [studentId, reminderKey, periodKey]
    );
    return result.affectedRows > 0;
}
