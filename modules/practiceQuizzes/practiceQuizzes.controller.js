import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import * as practiceQuizzesQueries from "./practiceQuizzes.queries.js";

const ADMIN_ROLES = ["admin", "super_admin"];
const isAdmin = (role) => ADMIN_ROLES.includes(role);

export const listAvailable = asyncHandler(async (req, res) => {
    const kind = req.query.kind === "practice_test" ? "practice_test" : "skill_assessment";
    const rows = await practiceQuizzesQueries.listAvailable({
        kind,
        categoryId: req.query.categoryId ? Number(req.query.categoryId) : null,
        courseId: req.query.courseId ? Number(req.query.courseId) : null
    });
    res.json({ success: true, data: rows });
});

export const getQuiz = asyncHandler(async (req, res) => {
    const quiz = await practiceQuizzesQueries.findById(req.params.id);
    if (!quiz) {
        throw new AppError(404, "Practice quiz not found");
    }
    const questions = await practiceQuizzesQueries.listQuestionsWithOptions(quiz.id);

    // A student taking it never sees which option is correct or the
    // explanation up front - only after submitting (see submitAttempt).
    const isOwnerOrAdmin = isAdmin(req.user.role) || req.user.id === quiz.created_by;
    const sanitizedQuestions = isOwnerOrAdmin
        ? questions
        : questions.map((q) => ({ ...q, options: q.options.map(({ is_correct, explanation, ...o }) => o) }));

    let attempts = [];
    if (req.user.role === "student") {
        attempts = await practiceQuizzesQueries.listAttemptsForStudent(quiz.id, req.user.id);
    }

    res.json({ success: true, data: { ...quiz, questions: sanitizedQuestions, attempts } });
});

export const createQuiz = asyncHandler(async (req, res) => {
    const { kind, categoryId, courseId, title, description, questions } = req.body;
    if (!["skill_assessment", "practice_test"].includes(kind)) {
        throw new AppError(400, "Invalid quiz kind");
    }
    if (kind === "skill_assessment" && !categoryId) {
        throw new AppError(400, "A skill assessment needs a category");
    }
    if (kind === "practice_test" && !courseId) {
        throw new AppError(400, "A practice test needs a course");
    }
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

    const quizId = await practiceQuizzesQueries.create({
        kind,
        categoryId: categoryId ? Number(categoryId) : null,
        courseId: courseId ? Number(courseId) : null,
        title: String(title).trim(),
        description: description?.trim(),
        createdBy: req.user.id,
        questions
    });

    const quiz = await practiceQuizzesQueries.findById(quizId);
    const fullQuestions = await practiceQuizzesQueries.listQuestionsWithOptions(quizId);
    res.status(201).json({ success: true, data: { ...quiz, questions: fullQuestions } });
});

export const deleteQuiz = asyncHandler(async (req, res) => {
    const quiz = await practiceQuizzesQueries.findById(req.params.id);
    if (!quiz) {
        throw new AppError(404, "Practice quiz not found");
    }
    if (!isAdmin(req.user.role) && req.user.id !== quiz.created_by) {
        throw new AppError(403, "You do not have permission to delete this quiz");
    }
    await practiceQuizzesQueries.deleteCascade(quiz.id);
    res.json({ success: true, data: null });
});

export const submitAttempt = asyncHandler(async (req, res) => {
    const quiz = await practiceQuizzesQueries.findById(req.params.id);
    if (!quiz) {
        throw new AppError(404, "Practice quiz not found");
    }

    const questions = await practiceQuizzesQueries.listQuestionsWithOptions(quiz.id);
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
    const attempt = await practiceQuizzesQueries.recordAttempt({ quizId: quiz.id, studentId: req.user.id, score });

    res.json({ success: true, data: { attempt, score, results } });
});
