import { notifyUser } from "../utils/notify.js";
import * as remindersQueries from "../modules/reminders/reminders.queries.js";

const DAY_MS = 24 * 60 * 60 * 1000;

function weekKey() {
    const now = new Date();
    const dayNum = (now.getDay() + 6) % 7;
    const monday = new Date(now);
    monday.setDate(now.getDate() - dayNum);
    return monday.toISOString().slice(0, 10);
}

async function remindInactiveStreaks() {
    const students = await remindersQueries.listInactiveStreakStudents(3);
    const periodKey = weekKey();
    for (const student of students) {
        const already = await remindersQueries.hasBeenReminded(student.student_id, "inactive-streak", periodKey);
        if (already) continue;
        await notifyUser({
            userId: student.student_id,
            type: "reminder",
            title: "You're on a roll - don't stop now!",
            message: "It's been a few days since you last studied. Pick a lesson and keep your streak going."
        });
        await remindersQueries.logReminder(student.student_id, "inactive-streak", periodKey);
    }
}

async function remindUnfinishedCourses() {
    const rows = await remindersQueries.listUnfinishedCourseReminders(7);
    const periodKey = weekKey();
    for (const row of rows) {
        const key = `unfinished-course-${row.course_id}`;
        const already = await remindersQueries.hasBeenReminded(row.student_id, key, periodKey);
        if (already) continue;
        await notifyUser({
            userId: row.student_id,
            type: "reminder",
            title: "Pick up where you left off",
            message: `You haven't continued "${row.course_title}" in a while - your progress is saved and waiting.`
        });
        await remindersQueries.logReminder(row.student_id, key, periodKey);
    }
}

async function remindUpcomingDeadlines() {
    const rows = await remindersQueries.listUpcomingUnsubmittedTasks(2);
    for (const row of rows) {
        const key = `task-due-${row.task_id}`;
        const periodKey = new Date(row.due_date).toISOString().slice(0, 10);
        const already = await remindersQueries.hasBeenReminded(row.student_id, key, periodKey);
        if (already) continue;
        await notifyUser({
            userId: row.student_id,
            type: "reminder",
            title: "A task is due soon",
            message: `"${row.task_title}" in ${row.course_title} is due ${new Date(row.due_date).toLocaleDateString()} - don't miss it.`
        });
        await remindersQueries.logReminder(row.student_id, key, periodKey);
    }
}

async function runOnce() {
    try {
        await remindInactiveStreaks();
        await remindUnfinishedCourses();
        await remindUpcomingDeadlines();
    } catch (error) {
        console.error("Reminders job failed:", error.message);
    }
}

/**
 * A plain setInterval-based daily job inside this same Node process - no new
 * npm dependency (not node-cron). reminder_log (see migration 0031) is what
 * actually makes it idempotent across restarts, not this timer, so a
 * nodemon restart mid-day can never double-send the same reminder.
 */
export function startRemindersJob() {
    runOnce();
    setInterval(runOnce, DAY_MS);
}
