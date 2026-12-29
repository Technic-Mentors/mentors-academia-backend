import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import { getPagination, paginatedResponse } from "../../utils/paginate.js";
import { notifyUser } from "../../utils/notify.js";
import * as coursesQueries from "../courses/courses.queries.js";
import * as tasksQueries from "../tasks/tasks.queries.js";
import * as peerReviewsQueries from "./peerReviews.queries.js";

const ADMIN_ROLES = ["admin", "super_admin"];
const isAdmin = (role) => ADMIN_ROLES.includes(role);

const REVIEWERS_PER_SUBMISSION = 2;

/**
 * Auto-assigns 2 random classmates as anonymous reviewers for a fresh
 * submission - called right after tasks.controller.js submitTask creates it,
 * only when the task opted into peer review.
 */
export async function assignReviewers(task, submission) {
    const reviewerIds = await peerReviewsQueries.pickRandomPeers(task.course_id, submission.student_id, REVIEWERS_PER_SUBMISSION);
    if (reviewerIds.length === 0) return;

    await peerReviewsQueries.assignReviewers(task.id, submission.id, reviewerIds);
    for (const reviewerId of reviewerIds) {
        await notifyUser({
            userId: reviewerId,
            type: "peer_review_assigned",
            title: "You've been assigned a peer review",
            message: `Review a classmate's submission for "${task.title}".`
        });
    }
}

export const listAssignedToMe = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const status = ["pending", "submitted"].includes(req.query.status) ? req.query.status : undefined;
    const { rows, total } = await peerReviewsQueries.listAssignedToReviewer(req.user.id, { status, limit, offset });
    res.json(paginatedResponse(rows, total, page, limit));
});

async function loadOwnAssignment(id, userId) {
    const review = await peerReviewsQueries.findReviewById(id);
    if (!review) {
        throw new AppError(404, "Peer review not found");
    }
    if (review.reviewer_student_id !== userId) {
        throw new AppError(403, "This peer review wasn't assigned to you");
    }
    return review;
}

export const submitReview = asyncHandler(async (req, res) => {
    const review = await loadOwnAssignment(req.params.id, req.user.id);
    if (review.submitted_at) {
        throw new AppError(409, "You've already submitted this review");
    }

    const task = await tasksQueries.findTaskById(review.task_id);
    if (task?.total_marks && req.body.score > task.total_marks) {
        throw new AppError(400, `Score cannot exceed the task's total of ${task.total_marks}`);
    }

    const updated = await peerReviewsQueries.submitReview(review.id, {
        score: req.body.score,
        feedback: req.body.feedback?.trim() || null
    });
    res.json({ success: true, data: updated });
});

/**
 * The instructor's view of a submission's peer reviews (with reviewer
 * names) - used alongside the existing marks-only grading flow to inform,
 * not replace, the instructor's own final grade.
 */
export const listForSubmission = asyncHandler(async (req, res) => {
    const submission = await tasksQueries.findSubmissionById(req.params.submissionId);
    if (!submission) {
        throw new AppError(404, "Submission not found");
    }
    const task = await tasksQueries.findTaskById(submission.task_id);
    const course = await coursesQueries.findCourseById(task.course_id);
    if (!isAdmin(req.user.role) && course.instructor_id !== req.user.id) {
        throw new AppError(403, "You do not have permission to view these peer reviews");
    }

    const reviews = await peerReviewsQueries.listReviewsForSubmission(submission.id);
    res.json({ success: true, data: reviews });
});
