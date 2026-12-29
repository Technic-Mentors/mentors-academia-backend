import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import { getPagination, paginatedResponse } from "../../utils/paginate.js";
import { notifyUser } from "../../utils/notify.js";
import * as coursesQueries from "../courses/courses.queries.js";
import * as enrollmentsQueries from "../enrollments/enrollments.queries.js";
import * as discussionsQueries from "./discussions.queries.js";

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

function isCourseOwnerOrAdmin(course, user) {
    return isAdmin(user.role) || course.instructor_id === user.id;
}

/**
 * Only someone who can actually see this lesson may read or post in its
 * Q&A - the course's own instructor/admin, or an enrolled student whose
 * payment (if any) has been approved. Mirrors the same hasCourseAccess
 * gate used for lesson completion/quizzes/time-tracking.
 */
async function assertCanParticipate(course, user) {
    if (isCourseOwnerOrAdmin(course, user)) return;
    const enrollment = await enrollmentsQueries.findEnrollment(user.id, course.id);
    if (!enrollment || !enrollmentsQueries.hasCourseAccess(enrollment)) {
        throw new AppError(403, "You must be enrolled in this course to take part in its discussions");
    }
}

export const listAllQuestions = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const answered = req.query.answered === "true" ? true : req.query.answered === "false" ? false : undefined;
    const { rows, total } = await discussionsQueries.listAllQuestions({
        limit,
        offset,
        courseId: req.query.courseId ? Number(req.query.courseId) : null,
        answered
    });
    res.json(paginatedResponse(rows, total, page, limit));
});

export const listQuestions = asyncHandler(async (req, res) => {
    const { lesson, course } = await getLessonAndOwningCourse(req.params.lessonId);
    await assertCanParticipate(course, req.user);

    const { page, limit, offset } = getPagination(req.query);
    const { rows, total } = await discussionsQueries.listQuestionsForLesson(lesson.id, { limit, offset });
    res.json(paginatedResponse(rows, total, page, limit));
});

export const createQuestion = asyncHandler(async (req, res) => {
    const { lesson, course } = await getLessonAndOwningCourse(req.params.lessonId);
    await assertCanParticipate(course, req.user);

    const body = req.body.body?.trim();
    if (!body) {
        throw new AppError(400, "Write your question before posting it");
    }

    const question = await discussionsQueries.createQuestion({
        lessonId: lesson.id,
        courseId: course.id,
        authorId: req.user.id,
        body
    });

    if (course.instructor_id !== req.user.id) {
        await notifyUser({
            userId: course.instructor_id,
            type: "discussion",
            title: "New question on your course",
            message: `A student asked a question on "${lesson.title}" in "${course.title}"`
        });
    }

    res.status(201).json({ success: true, data: { ...question, answers: [] } });
});

export const deleteQuestion = asyncHandler(async (req, res) => {
    const question = await discussionsQueries.findQuestionById(req.params.id);
    if (!question) {
        throw new AppError(404, "Question not found");
    }
    const course = await coursesQueries.findCourseById(question.course_id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    if (question.author_id !== req.user.id && !isCourseOwnerOrAdmin(course, req.user)) {
        throw new AppError(403, "You don't have permission to delete this question");
    }

    await discussionsQueries.deleteQuestion(question.id);
    res.json({ success: true, data: null });
});

export const createAnswer = asyncHandler(async (req, res) => {
    const question = await discussionsQueries.findQuestionById(req.params.id);
    if (!question) {
        throw new AppError(404, "Question not found");
    }
    const course = await coursesQueries.findCourseById(question.course_id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    await assertCanParticipate(course, req.user);

    const body = req.body.body?.trim();
    if (!body) {
        throw new AppError(400, "Write your answer before posting it");
    }

    const answer = await discussionsQueries.createAnswer({ questionId: question.id, authorId: req.user.id, body });

    if (question.author_id !== req.user.id) {
        await notifyUser({
            userId: question.author_id,
            type: "discussion",
            title: "Your question got a reply",
            message: `Someone answered your question in "${course.title}"`
        });
    }

    res.status(201).json({ success: true, data: answer });
});

export const deleteAnswer = asyncHandler(async (req, res) => {
    const answer = await discussionsQueries.findAnswerById(req.params.id);
    if (!answer) {
        throw new AppError(404, "Answer not found");
    }
    const question = await discussionsQueries.findQuestionById(answer.question_id);
    const course = await coursesQueries.findCourseById(question.course_id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    if (answer.author_id !== req.user.id && !isCourseOwnerOrAdmin(course, req.user)) {
        throw new AppError(403, "You don't have permission to delete this answer");
    }

    await discussionsQueries.deleteAnswer(answer.id);
    res.json({ success: true, data: null });
});
