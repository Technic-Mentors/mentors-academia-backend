import * as gamificationQueries from "./gamification.queries.js";
import * as missionsQueries from "../missions/missions.queries.js";

function dailyPeriodKey() {
    return new Date().toISOString().slice(0, 10);
}

// ISO week key like "2026-W52" - matches MySQL's YEARWEEK(..., 1) week
// boundary (Monday start) closely enough for a once-a-week mission reset.
function weeklyPeriodKey() {
    const now = new Date();
    const date = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
    const dayNum = (date.getUTCDay() + 6) % 7;
    date.setUTCDate(date.getUTCDate() - dayNum + 3);
    const firstThursday = new Date(Date.UTC(date.getUTCFullYear(), 0, 4));
    const week = 1 + Math.round(((date - firstThursday) / 86400000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
    return `${date.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/**
 * The fixed, system-tracked mission catalog - same predefined-rules approach
 * as badges.js, additive to gamification rather than a parallel system.
 * Every `progress` check reads existing tables live (never duplicate-tracked)
 * - only the one-time completion+point-award is persisted, in
 * student_mission_completions, keyed by period so re-checking never
 * double-awards (see gamification.queries.js completeMission).
 */
export const MISSIONS = [
    {
        key: "daily-lesson",
        period: "daily",
        title: "Keep Learning",
        description: "Complete at least 1 lesson today",
        icon: "📘",
        goal: 1,
        points: 10,
        periodKey: dailyPeriodKey,
        progress: (studentId) => gamificationQueries.countLessonsCompletedToday(studentId)
    },
    {
        key: "weekly-quiz",
        period: "weekly",
        title: "Prove It",
        description: "Pass at least 1 quiz this week",
        icon: "🧠",
        goal: 1,
        points: 25,
        periodKey: weeklyPeriodKey,
        progress: (studentId) => gamificationQueries.countQuizzesPassedThisWeek(studentId)
    },
    {
        key: "weekly-task",
        period: "weekly",
        title: "Hand It In",
        description: "Submit at least 1 task this week",
        icon: "📝",
        goal: 1,
        points: 25,
        periodKey: weeklyPeriodKey,
        progress: (studentId) => gamificationQueries.countTasksSubmittedThisWeek(studentId)
    }
];

// Raw count functions a custom mission's `metric` choice maps to - the same
// three the built-in missions already use, just parameterized by an admin's
// pick instead of hardcoded per mission. Keeping the metric list closed
// (rather than letting an admin write arbitrary logic) is deliberate - see
// migration 0037's comment.
const METRIC_FNS = {
    lessons_completed: (studentId) => gamificationQueries.countLessonsCompletedToday(studentId),
    quizzes_passed: (studentId) => gamificationQueries.countQuizzesPassedThisWeek(studentId),
    tasks_submitted: (studentId) => gamificationQueries.countTasksSubmittedThisWeek(studentId)
};

const METRIC_ICON = {
    lessons_completed: "📘",
    quizzes_passed: "🧠",
    tasks_submitted: "📝"
};

/**
 * Admin-created missions, shaped to match the built-in MISSIONS array
 * exactly so every caller below can treat the two as one combined list -
 * the "custom-{id}" key prefix keeps them from ever colliding with a
 * built-in key in student_mission_completions.
 */
async function getActiveCustomMissions() {
    const rows = await missionsQueries.listActiveCustomMissions();
    return rows.map((row) => ({
        key: `custom-${row.id}`,
        period: row.period,
        title: row.title,
        description: row.description,
        icon: METRIC_ICON[row.metric] || "🎯",
        goal: row.goal,
        points: row.points,
        periodKey: row.period === "daily" ? dailyPeriodKey : weeklyPeriodKey,
        progress: (studentId) => METRIC_FNS[row.metric](studentId)
    }));
}

async function allMissions() {
    const custom = await getActiveCustomMissions();
    return [...MISSIONS, ...custom];
}

/**
 * Re-checks every mission (built-in + active custom ones) for the student's
 * current period, awarding points (idempotently) for any that just became
 * true. Called from the same recordActivity hook badges already use, plus
 * task submission.
 */
export async function checkAndAwardMissions(studentId) {
    const missions = await allMissions();
    for (const mission of missions) {
        const periodKey = mission.periodKey();
        const already = await gamificationQueries.hasCompletedMission(studentId, mission.key, periodKey);
        if (already) continue;
        const current = await mission.progress(studentId);
        if (current >= mission.goal) {
            await gamificationQueries.completeMission(studentId, mission.key, periodKey, mission.points);
        }
    }
}

export async function listMissionsWithProgress(studentId) {
    const missions = await allMissions();
    return Promise.all(
        missions.map(async (mission) => {
            const periodKey = mission.periodKey();
            const [completed, current] = await Promise.all([
                gamificationQueries.hasCompletedMission(studentId, mission.key, periodKey),
                mission.progress(studentId)
            ]);
            return {
                key: mission.key,
                period: mission.period,
                title: mission.title,
                description: mission.description,
                icon: mission.icon,
                goal: mission.goal,
                points: mission.points,
                progress: Math.min(current, mission.goal),
                completed
            };
        })
    );
}
