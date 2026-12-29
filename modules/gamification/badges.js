import * as gamificationQueries from "./gamification.queries.js";

/**
 * The fixed, system-awarded badge catalog (per the approved plan: predefined
 * rules, no admin configuration). Every check reads data this app already
 * tracks elsewhere - nothing new to maintain. Order here is display order.
 */
export const BADGES = [
    {
        key: "first-course-completed",
        title: "First Steps",
        description: "Completed your first course",
        icon: "🎯",
        goal: 1,
        progress: (studentId) => gamificationQueries.countCompletedCourses(studentId),
        check: (studentId) => gamificationQueries.countCompletedCourses(studentId).then((n) => n >= 1)
    },
    {
        key: "five-courses-completed",
        title: "On a Roll",
        description: "Completed 5 courses",
        icon: "🚀",
        goal: 5,
        progress: (studentId) => gamificationQueries.countCompletedCourses(studentId),
        check: (studentId) => gamificationQueries.countCompletedCourses(studentId).then((n) => n >= 5)
    },
    {
        key: "quiz-master",
        title: "Quiz Master",
        description: "Passed 5 different quizzes",
        icon: "🧠",
        goal: 5,
        progress: (studentId) => gamificationQueries.countDistinctQuizzesPassed(studentId),
        check: (studentId) => gamificationQueries.countDistinctQuizzesPassed(studentId).then((n) => n >= 5)
    },
    {
        key: "perfect-score",
        title: "Perfectionist",
        description: "Scored 100% on a quiz",
        icon: "💯",
        goal: null,
        progress: null,
        check: (studentId) => gamificationQueries.hasPerfectQuizScore(studentId)
    },
    {
        key: "seven-day-streak",
        title: "Week Warrior",
        description: "Studied 7 days in a row",
        icon: "🔥",
        goal: 7,
        progress: (studentId) => gamificationQueries.getStreak(studentId).then((s) => s.longest_streak),
        check: (studentId) => gamificationQueries.getStreak(studentId).then((s) => s.longest_streak >= 7)
    },
    {
        key: "thirty-day-streak",
        title: "Unstoppable",
        description: "Studied 30 days in a row",
        icon: "⚡",
        goal: 30,
        progress: (studentId) => gamificationQueries.getStreak(studentId).then((s) => s.longest_streak),
        check: (studentId) => gamificationQueries.getStreak(studentId).then((s) => s.longest_streak >= 30)
    },
    {
        key: "first-certificate",
        title: "Certified",
        description: "Earned your first certificate",
        icon: "🎓",
        goal: 1,
        progress: (studentId) => gamificationQueries.countCertificates(studentId),
        check: (studentId) => gamificationQueries.countCertificates(studentId).then((n) => n >= 1)
    },
    {
        key: "specialist",
        title: "Specialist",
        description: "Completed a full learning path specialization",
        icon: "🏆",
        goal: 1,
        progress: (studentId) => gamificationQueries.countSpecializationCertificates(studentId),
        check: (studentId) => gamificationQueries.countSpecializationCertificates(studentId).then((n) => n >= 1)
    },
    {
        // The one badge earned specifically because of mission completions
        // (built-in or admin-created, both counted the same way) rather than
        // independently re-deriving the same raw activity another badge
        // already checks - the actual badge/mission integration point.
        key: "mission-master",
        title: "Mission Master",
        description: "Completed 10 daily/weekly missions",
        icon: "🎖️",
        goal: 10,
        progress: (studentId) => gamificationQueries.countMissionCompletions(studentId),
        check: (studentId) => gamificationQueries.countMissionCompletions(studentId).then((n) => n >= 10)
    }
];
