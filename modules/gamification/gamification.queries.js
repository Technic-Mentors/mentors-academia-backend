import pool from "../../db/pool.js";

// last_activity_date is read back as a plain "YYYY-MM-DD" string (DATE_FORMAT)
// rather than letting mysql2 hand back a JS Date - a DATE column has no time
// component, and converting it through a JS Date/toISOString in a non-UTC
// server timezone silently shifts it to the wrong calendar day.
export async function getStreak(studentId) {
    const [rows] = await pool.execute(
        "SELECT student_id, current_streak, longest_streak, DATE_FORMAT(last_activity_date, '%Y-%m-%d') AS last_activity_date FROM student_streaks WHERE student_id = ? LIMIT 1",
        [studentId]
    );
    return rows[0] || { student_id: studentId, current_streak: 0, longest_streak: 0, last_activity_date: null };
}

/**
 * Credits today as an active study day, if it hasn't been already - same
 * calendar day is a no-op, the very next calendar day extends the streak,
 * any later day resets it to 1. The "is it today/yesterday" comparison is
 * done entirely in SQL (DATEDIFF against CURDATE()), never in JS - comparing
 * JS Date objects here previously shifted the day by the server's UTC offset
 * and silently broke the streak.
 */
export async function recordActivityDay(studentId) {
    const [rows] = await pool.execute(
        "SELECT current_streak, longest_streak, DATEDIFF(CURDATE(), last_activity_date) AS days_since_last FROM student_streaks WHERE student_id = ? LIMIT 1",
        [studentId]
    );
    const existing = rows[0];

    if (!existing) {
        await pool.execute(
            "INSERT INTO student_streaks (student_id, current_streak, longest_streak, last_activity_date) VALUES (?, 1, 1, CURDATE())",
            [studentId]
        );
        return getStreak(studentId);
    }

    if (existing.days_since_last === 0) return getStreak(studentId);

    const nextCurrent = existing.days_since_last === 1 ? existing.current_streak + 1 : 1;
    const nextLongest = Math.max(existing.longest_streak, nextCurrent);

    await pool.execute(
        "UPDATE student_streaks SET current_streak = ?, longest_streak = ?, last_activity_date = CURDATE() WHERE student_id = ?",
        [nextCurrent, nextLongest, studentId]
    );
    return getStreak(studentId);
}

export async function listEarnedBadges(studentId) {
    const [rows] = await pool.execute(
        "SELECT badge_key, earned_at FROM student_badges WHERE student_id = ? ORDER BY earned_at ASC",
        [studentId]
    );
    return rows;
}

export async function hasBadge(studentId, badgeKey) {
    const [rows] = await pool.execute(
        "SELECT id FROM student_badges WHERE student_id = ? AND badge_key = ? LIMIT 1",
        [studentId, badgeKey]
    );
    return rows.length > 0;
}

export async function awardBadge(studentId, badgeKey) {
    await pool.execute(
        "INSERT IGNORE INTO student_badges (student_id, badge_key) VALUES (?, ?)",
        [studentId, badgeKey]
    );
}

// --- raw stats the badge catalog's check functions read from -------------

export async function countCompletedCourses(studentId) {
    const [rows] = await pool.execute(
        "SELECT COUNT(*) AS total FROM enrollments WHERE student_id = ? AND status = 'completed'",
        [studentId]
    );
    return rows[0].total;
}

export async function countDistinctQuizzesPassed(studentId) {
    const [rows] = await pool.execute(
        "SELECT COUNT(DISTINCT quiz_id) AS total FROM quiz_attempts WHERE student_id = ? AND passed = 1",
        [studentId]
    );
    return rows[0].total;
}

export async function hasPerfectQuizScore(studentId) {
    const [rows] = await pool.execute(
        "SELECT id FROM quiz_attempts WHERE student_id = ? AND score = 100 LIMIT 1",
        [studentId]
    );
    return rows.length > 0;
}

export async function countCertificates(studentId) {
    const [rows] = await pool.execute("SELECT COUNT(*) AS total FROM certificates WHERE student_id = ?", [studentId]);
    return rows[0].total;
}

export async function countSpecializationCertificates(studentId) {
    const [rows] = await pool.execute(
        "SELECT COUNT(*) AS total FROM specialization_certificates WHERE student_id = ?",
        [studentId]
    );
    return rows[0].total;
}

// --- raw stats the missions catalog's check functions read from ----------

export async function countLessonsCompletedToday(studentId) {
    const [rows] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM lesson_progress lp
         JOIN enrollments e ON e.id = lp.enrollment_id
         WHERE e.student_id = ? AND lp.status = 'completed' AND DATE(lp.completed_at) = CURDATE()`,
        [studentId]
    );
    return rows[0].total;
}

export async function countQuizzesPassedThisWeek(studentId) {
    const [rows] = await pool.execute(
        "SELECT COUNT(*) AS total FROM quiz_attempts WHERE student_id = ? AND passed = 1 AND YEARWEEK(submitted_at, 1) = YEARWEEK(CURDATE(), 1)",
        [studentId]
    );
    return rows[0].total;
}

export async function countTasksSubmittedThisWeek(studentId) {
    const [rows] = await pool.execute(
        "SELECT COUNT(*) AS total FROM task_submissions WHERE student_id = ? AND YEARWEEK(submitted_at, 1) = YEARWEEK(CURDATE(), 1)",
        [studentId]
    );
    return rows[0].total;
}

// --- mission completions + points ------------------------------------------

export async function hasCompletedMission(studentId, missionKey, periodKey) {
    const [rows] = await pool.execute(
        "SELECT id FROM student_mission_completions WHERE student_id = ? AND mission_key = ? AND period_key = ? LIMIT 1",
        [studentId, missionKey, periodKey]
    );
    return rows.length > 0;
}

export async function completeMission(studentId, missionKey, periodKey, points) {
    const [result] = await pool.execute(
        "INSERT IGNORE INTO student_mission_completions (student_id, mission_key, period_key, points_awarded) VALUES (?, ?, ?, ?)",
        [studentId, missionKey, periodKey, points]
    );
    if (result.affectedRows > 0) {
        await pool.execute(
            `INSERT INTO student_points (student_id, points) VALUES (?, ?)
             ON DUPLICATE KEY UPDATE points = points + VALUES(points)`,
            [studentId, points]
        );
    }
    return result.affectedRows > 0;
}

export async function listCompletedMissionKeysForPeriods(studentId, periodKeys) {
    const placeholders = periodKeys.map(() => "?").join(",");
    const [rows] = await pool.execute(
        `SELECT mission_key, period_key FROM student_mission_completions WHERE student_id = ? AND period_key IN (${placeholders})`,
        [studentId, ...periodKeys]
    );
    return rows;
}

export async function getPoints(studentId) {
    const [rows] = await pool.execute("SELECT points FROM student_points WHERE student_id = ? LIMIT 1", [studentId]);
    return rows[0]?.points || 0;
}

// How many missions (built-in + custom, counted the same way since custom
// ones are recorded under the same table with a "custom-{id}" key) a student
// has ever completed - feeds the mission-master badge in badges.js, the one
// badge earned specifically because of mission completions rather than
// independently re-deriving the same raw activity badges already check.
export async function countMissionCompletions(studentId) {
    const [rows] = await pool.execute(
        "SELECT COUNT(*) AS total FROM student_mission_completions WHERE student_id = ?",
        [studentId]
    );
    return rows[0].total;
}
