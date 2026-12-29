import asyncHandler from "../../middleware/asyncHandler.js";
import { notifyUser } from "../../utils/notify.js";
import { BADGES } from "./badges.js";
import { checkAndAwardMissions, listMissionsWithProgress } from "./missions.js";
import * as gamificationQueries from "./gamification.queries.js";

async function checkAndAwardBadges(studentId) {
    const earned = await gamificationQueries.listEarnedBadges(studentId);
    const earnedKeys = new Set(earned.map((b) => b.badge_key));

    for (const badge of BADGES) {
        if (earnedKeys.has(badge.key)) continue;
        const qualifies = await badge.check(studentId);
        if (!qualifies) continue;

        await gamificationQueries.awardBadge(studentId, badge.key);
        await notifyUser({
            userId: studentId,
            type: "badge",
            title: "New badge earned!",
            message: `You earned the "${badge.title}" badge - ${badge.description}.`
        });
    }
}

/**
 * The single hook for "the student did something study-related today" -
 * credits the daily streak and re-checks every badge, since several badges
 * (streak-based, quiz-based) can only become true right after this kind of
 * activity. Called from enrollments.controller.js (completeLesson/trackTime)
 * and quizzes.controller.js (submitAttempt) - every place that already
 * represents real study activity.
 *
 * Missions are awarded BEFORE badges are checked (not after) so that a
 * mission completed by this very activity is already counted when the
 * mission-master badge's threshold check runs - checking badges first would
 * make that badge land one activity late every time.
 */
export async function recordActivity(studentId) {
    await gamificationQueries.recordActivityDay(studentId);
    await checkAndAwardMissions(studentId);
    await checkAndAwardBadges(studentId);
}

export const getMyStats = asyncHandler(async (req, res) => {
    const [streak, earned, missions, points] = await Promise.all([
        gamificationQueries.getStreak(req.user.id),
        gamificationQueries.listEarnedBadges(req.user.id),
        listMissionsWithProgress(req.user.id),
        gamificationQueries.getPoints(req.user.id)
    ]);
    const earnedMap = new Map(earned.map((b) => [b.badge_key, b.earned_at]));

    const badges = await Promise.all(
        BADGES.map(async ({ key, title, description, icon, goal, progress }) => {
            const isEarned = earnedMap.has(key);
            const current = !isEarned && progress ? await progress(req.user.id) : null;
            return {
                key,
                title,
                description,
                icon,
                earned: isEarned,
                earnedAt: earnedMap.get(key) || null,
                goal: goal || null,
                progress: current
            };
        })
    );

    res.json({
        success: true,
        data: {
            currentStreak: streak.current_streak,
            longestStreak: streak.longest_streak,
            lastActivityDate: streak.last_activity_date,
            badges,
            missions,
            points
        }
    });
});
