import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import { getPagination, paginatedResponse } from "../../utils/paginate.js";
import { notifyUser } from "../../utils/notify.js";
import { buildFileUrl } from "../../utils/fileUrl.js";
import * as coursesQueries from "../courses/courses.queries.js";
import * as enrollmentsQueries from "../enrollments/enrollments.queries.js";
import { assignReviewers } from "../peerReviews/peerReviews.controller.js";
import { recordActivity } from "../gamification/gamification.controller.js";
import * as tasksQueries from "./tasks.queries.js";

const ADMIN_ROLES = ["admin", "super_admin"];
const isAdmin = (role) => ADMIN_ROLES.includes(role);

function assertOwnerOrAdmin(course, user) {
    if (isAdmin(user.role)) return;
    if (course.instructor_id !== user.id) {
        throw new AppError(403, "You do not have permission to manage this course's tasks");
    }
}

async function assertEnrolled(studentId, courseId) {
    const enrollment = await enrollmentsQueries.findEnrollment(studentId, courseId);
    if (!enrollment || !["approved", "completed"].includes(enrollment.status)) {
        throw new AppError(403, "You must be enrolled in this course to do this");
    }
    return enrollment;
}

export const createTask = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    assertOwnerOrAdmin(course, req.user);

    const task = await tasksQueries.createTask({
        courseId: course.id,
        instructorId: req.user.id,
        ...req.body,
        attachmentUrl: buildFileUrl(req, req.file)
    });
    res.status(201).json({ success: true, data: task });
});

export const listCourseTasks = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }

    // Owning instructor/admin manage tasks here; an enrolled student needs the
    // same list to know what's been assigned to them (PROJECT_PLAN.md §3/§10).
    if (!isAdmin(req.user.role) && course.instructor_id !== req.user.id) {
        await assertEnrolled(req.user.id, course.id);
    }

    const { page, limit, offset } = getPagination(req.query);
    const { rows, total } = await tasksQueries.listTasksByCourse({ courseId: course.id, limit, offset });
    res.json(paginatedResponse(rows, total, page, limit));
});

export const updateTask = asyncHandler(async (req, res) => {
    const task = await tasksQueries.findTaskById(req.params.id);
    if (!task) {
        throw new AppError(404, "Task not found");
    }
    const course = await coursesQueries.findCourseById(task.course_id);
    assertOwnerOrAdmin(course, req.user);

    const fieldMap = {
        title: "title",
        description: "description",
        lessonId: "lesson_id",
        dueDate: "due_date",
        totalMarks: "total_marks",
        status: "status",
        isPeerReviewed: "is_peer_reviewed"
    };
    const fields = {};
    for (const [bodyKey, column] of Object.entries(fieldMap)) {
        if (req.body[bodyKey] !== undefined) fields[column] = bodyKey === "isPeerReviewed" ? (req.body[bodyKey] ? 1 : 0) : req.body[bodyKey];
    }
    if (req.file) {
        fields.attachment_url = buildFileUrl(req, req.file);
    }

    const updated = await tasksQueries.updateTask(task.id, fields);
    res.json({ success: true, data: updated });
});

export const deleteTask = asyncHandler(async (req, res) => {
    const task = await tasksQueries.findTaskById(req.params.id);
    if (!task) {
        throw new AppError(404, "Task not found");
    }
    const course = await coursesQueries.findCourseById(task.course_id);
    assertOwnerOrAdmin(course, req.user);

    await tasksQueries.deleteTaskCascade(task.id);
    res.json({ success: true, data: null });
});

// --- submissions ---

export const submitTask = asyncHandler(async (req, res) => {
    const task = await tasksQueries.findTaskById(req.params.id);
    if (!task) {
        throw new AppError(404, "Task not found");
    }

    await assertEnrolled(req.user.id, task.course_id);

    const existing = await tasksQueries.findSubmissionByTaskAndStudent(task.id, req.user.id);
    if (existing) {
        throw new AppError(409, "You have already submitted this task");
    }

    const submission = await tasksQueries.createSubmission({
        taskId: task.id,
        studentId: req.user.id,
        ...req.body,
        attachmentUrl: buildFileUrl(req, req.file)
    });

    await notifyUser({
        userId: task.instructor_id,
        type: "task_submission",
        title: "New task submission",
        message: `A student submitted "${task.title}"`
    });

    if (task.is_peer_reviewed) {
        await assignReviewers(task, submission);
    }

    await recordActivity(req.user.id);

    res.status(201).json({ success: true, data: submission });
});

export const listSubmissions = asyncHandler(async (req, res) => {
    const task = await tasksQueries.findTaskById(req.params.id);
    if (!task) {
        throw new AppError(404, "Task not found");
    }
    const course = await coursesQueries.findCourseById(task.course_id);

    const isOwnerOrAdmin = isAdmin(req.user.role) || course.instructor_id === req.user.id;

    if (isOwnerOrAdmin) {
        const { page, limit, offset } = getPagination(req.query);
        const { rows, total } = await tasksQueries.listSubmissionsByTask({ taskId: task.id, limit, offset });
        return res.json(paginatedResponse(rows, total, page, limit));
    }

    // A student who isn't the course owner only ever sees their own submission/grade.
    const own = await tasksQueries.findOwnSubmissionWithGrade(task.id, req.user.id);
    const rows = own ? [own] : [];
    res.json(paginatedResponse(rows, rows.length, 1, rows.length || 10));
});

export const gradeSubmission = asyncHandler(async (req, res) => {
    const task = await tasksQueries.findTaskById(req.params.id);
    if (!task) {
        throw new AppError(404, "Task not found");
    }
    const course = await coursesQueries.findCourseById(task.course_id);
    assertOwnerOrAdmin(course, req.user);

    const submission = await tasksQueries.findSubmissionById(req.params.subId);
    if (!submission || submission.task_id !== task.id) {
        throw new AppError(404, "Submission not found");
    }

    if (task.total_marks && req.body.obtainedMarks > task.total_marks) {
        throw new AppError(400, `Marks cannot exceed the task's total of ${task.total_marks}`);
    }

    // Rubric scoring is optional - a task with no criteria rows grades
    // exactly as it always has, via the plain obtainedMarks number only.
    if (Array.isArray(req.body.criterionScores) && req.body.criterionScores.length > 0) {
        const criteria = await tasksQueries.listRubricCriteria(task.id);
        const criteriaById = new Map(criteria.map((c) => [c.id, c]));
        let sum = 0;
        for (const entry of req.body.criterionScores) {
            const criterion = criteriaById.get(Number(entry.criterionId));
            if (!criterion) {
                throw new AppError(400, "Unknown rubric criterion");
            }
            if (entry.score > criterion.max_marks) {
                throw new AppError(400, `"${criterion.label}" score cannot exceed ${criterion.max_marks}`);
            }
            sum += Number(entry.score);
        }
        if (sum !== Number(req.body.obtainedMarks)) {
            throw new AppError(400, "Criterion scores must add up to the total marks entered");
        }
        await tasksQueries.setCriterionScores(task.id, submission.student_id, req.body.criterionScores);
    }

    const result = await tasksQueries.upsertResult({
        taskId: task.id,
        studentId: submission.student_id,
        submissionId: submission.id,
        obtainedMarks: req.body.obtainedMarks,
        gradedBy: req.user.id
    });

    await notifyUser({
        userId: submission.student_id,
        type: "task_graded",
        title: "Your submission was graded",
        message: `"${task.title}" was graded: ${req.body.obtainedMarks}${task.total_marks ? `/${task.total_marks}` : ""}`
    });

    res.json({ success: true, data: result });
});

export const getRubric = asyncHandler(async (req, res) => {
    const criteria = await tasksQueries.listRubricCriteria(req.params.id);
    res.json({ success: true, data: criteria });
});

export const saveRubric = asyncHandler(async (req, res) => {
    const task = await tasksQueries.findTaskById(req.params.id);
    if (!task) {
        throw new AppError(404, "Task not found");
    }
    const course = await coursesQueries.findCourseById(task.course_id);
    assertOwnerOrAdmin(course, req.user);

    const criteria = Array.isArray(req.body.criteria) ? req.body.criteria : [];
    for (const criterion of criteria) {
        if (!criterion.label?.trim() || !criterion.maxMarks || criterion.maxMarks < 1) {
            throw new AppError(400, "Every criterion needs a label and a positive max score");
        }
    }
    const saved = await tasksQueries.replaceRubricCriteria(task.id, criteria);
    res.json({ success: true, data: saved });
});

export const getCriterionScores = asyncHandler(async (req, res) => {
    const task = await tasksQueries.findTaskById(req.params.id);
    if (!task) {
        throw new AppError(404, "Task not found");
    }
    const isOwnerOrAdmin = isAdmin(req.user.role) || task.instructor_id === req.user.id;
    const studentId = isOwnerOrAdmin ? req.params.studentId : req.user.id;
    const scores = await tasksQueries.getCriterionScores(task.id, studentId);
    res.json({ success: true, data: scores });
});
