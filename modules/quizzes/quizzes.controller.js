import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import * as coursesQueries from "../courses/courses.queries.js";
import * as enrollmentsQueries from "../enrollments/enrollments.queries.js";
import { checkAndMaybeIssueCertificate } from "../enrollments/enrollments.controller.js";
import { recordActivity } from "../gamification/gamification.controller.js";
import * as quizzesQueries from "./quizzes.queries.js";

const ADMIN_ROLES = ["admin", "super_admin"];
const isAdmin = (role) => ADMIN_ROLES.includes(role);

async function getLessonAndOwningCourse(lessonId) {
    const lesson = await coursesQueries.findLessonById(lessonId);
    if (!lesson) {
        throw new AppError(404, "Lesson not found");
    }
    const course = await coursesQueries.findCourseById(lesson.course_id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    return { lesson, course };
}

function assertOwnerOrAdmin(course, user) {
    if (isAdmin(user.role)) return;
    if (course.instructor_id !== user.id) {
        throw new AppError(403, "You do not have permission to manage this course's quizzes");
    }
}

export const getQuizForLesson = asyncHandler(async (req, res) => {
    const { lesson, course } = await getLessonAndOwningCourse(req.params.lessonId);
    const quiz = await quizzesQueries.findQuizByLessonId(lesson.id);
    if (!quiz) {
        return res.json({ success: true, data: null });
    }

    const questions = await quizzesQueries.listQuestionsWithOptions(quiz.id);
    const isOwnerOrAdmin = req.user && (isAdmin(req.user.role) || course.instructor_id === req.user.id);

    if (isOwnerOrAdmin) {
        return res.json({ success: true, data: { ...quiz, questions } });
    }

    // A student taking the quiz never sees which option is correct (or its
    // explanation) up front - only after submitting, in submitAttempt below.
    const sanitizedQuestions = questions.map((question) => ({
        ...question,
        options: question.options.map(({ is_correct, explanation, ...option }) => option)
    }));

    let myBestScore = null;
    let passed = false;
    let attempts = [];
    if (req.user && req.user.role === "student") {
        const [best, attemptHistory] = await Promise.all([
            quizzesQueries.getBestAttempt(quiz.id, req.user.id),
            quizzesQueries.listAttemptsForStudent(quiz.id, req.user.id)
        ]);
        if (best) {
            myBestScore = best.score;
            passed = Boolean(best.passed);
        }
        attempts = attemptHistory;
    }

    res.json({ success: true, data: { ...quiz, questions: sanitizedQuestions, myBestScore, passed, attempts } });
});

export const saveQuiz = asyncHandler(async (req, res) => {
    const { lesson, course } = await getLessonAndOwningCourse(req.params.lessonId);
    assertOwnerOrAdmin(course, req.user);

    const { title, passingScore, questions } = req.body;
    if (!title || !String(title).trim()) {
        throw new AppError(400, "Give the quiz a title");
    }
    if (!Array.isArray(questions) || questions.length === 0) {
        throw new AppError(400, "A quiz needs at least one question");
    }
    for (const question of questions) {
        if (!question.text || !String(question.text).trim()) {
            throw new AppError(400, "Every question needs its text filled in");
        }
        if (!Array.isArray(question.options) || question.options.length < 2) {
            throw new AppError(400, `"${question.text}" needs at least two options`);
        }
        if (!question.options.some((option) => option.isCorrect)) {
            throw new AppError(400, `"${question.text}" needs one option marked as correct`);
        }
    }

    const quizId = await quizzesQueries.upsertQuiz({
        lessonId: lesson.id,
        courseId: course.id,
        title: String(title).trim(),
        passingScore: Number(passingScore) || 70,
        questions
    });

    const quiz = await quizzesQueries.findQuizById(quizId);
    const fullQuestions = await quizzesQueries.listQuestionsWithOptions(quizId);
    res.json({ success: true, data: { ...quiz, questions: fullQuestions } });
});

export const deleteQuiz = asyncHandler(async (req, res) => {
    const { lesson, course } = await getLessonAndOwningCourse(req.params.lessonId);
    assertOwnerOrAdmin(course, req.user);
    await quizzesQueries.deleteQuizForLesson(lesson.id);
    res.json({ success: true, data: null });
});

export const submitAttempt = asyncHandler(async (req, res) => {
    const { lesson, course } = await getLessonAndOwningCourse(req.params.lessonId);

    const enrollment = await enrollmentsQueries.findEnrollment(req.user.id, course.id);
    if (!enrollment || !enrollmentsQueries.hasCourseAccess(enrollment)) {
        throw new AppError(403, "You must be enrolled in this course to take its quizzes");
    }

    if (lesson.release_at && new Date(lesson.release_at) > new Date()) {
        throw new AppError(403, "This lesson is not available yet");
    }

    const quiz = await quizzesQueries.findQuizByLessonId(lesson.id);
    if (!quiz) {
        throw new AppError(404, "This lesson doesn't have a quiz");
    }

    const questions = await quizzesQueries.listQuestionsWithOptions(quiz.id);
    const answers = Array.isArray(req.body.answers) ? req.body.answers : [];
    const answerMap = new Map(answers.map((answer) => [Number(answer.questionId), Number(answer.optionId)]));

    let correctCount = 0;
    const results = questions.map((question) => {
        const correctOption = question.options.find((option) => option.is_correct);
        const selectedOptionId = answerMap.get(question.id) ?? null;
        const isCorrect = Boolean(correctOption) && selectedOptionId === correctOption.id;
        if (isCorrect) correctCount += 1;
        return {
            questionId: question.id,
            correctOptionId: correctOption?.id ?? null,
            selectedOptionId,
            isCorrect,
            explanation: correctOption?.explanation || null
        };
    });

    const score = questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0;
    const passed = score >= quiz.passing_score;

    const attempt = await quizzesQueries.recordAttempt({ quizId: quiz.id, studentId: req.user.id, score, passed });

    if (passed) {
        await checkAndMaybeIssueCertificate({ enrollment, course, studentId: req.user.id });
    }
    // Runs last so a course-completing pass (and any certificate it just
    // triggered) is already reflected when badges are checked.
    await recordActivity(req.user.id);

    res.json({ success: true, data: { attempt, score, passed, passingScore: quiz.passing_score, results } });
});
