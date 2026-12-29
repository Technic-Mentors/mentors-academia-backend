import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import * as portfolioQueries from "./portfolio.queries.js";
import * as tasksQueries from "../tasks/tasks.queries.js";

export const listMySubmissions = asyncHandler(async (req, res) => {
    const rows = await tasksQueries.listSubmissionsForStudent(req.user.id);
    res.json({ success: true, data: rows });
});

export const listMyPortfolio = asyncHandler(async (req, res) => {
    const rows = await portfolioQueries.listForStudent(req.user.id);
    res.json({ success: true, data: rows });
});

export const getPublicPortfolio = asyncHandler(async (req, res) => {
    const rows = await portfolioQueries.listPublicForStudent(req.params.studentId);
    res.json({ success: true, data: rows });
});

export const addToPortfolio = asyncHandler(async (req, res) => {
    const submission = await tasksQueries.findSubmissionById(req.body.submissionId);
    if (!submission || submission.student_id !== req.user.id) {
        throw new AppError(404, "Submission not found");
    }
    const existing = await portfolioQueries.findBySubmission(req.user.id, submission.id);
    if (existing) {
        throw new AppError(409, "This submission is already in your portfolio");
    }
    const item = await portfolioQueries.create({
        studentId: req.user.id,
        submissionId: submission.id,
        note: req.body.note?.trim(),
        isPublic: Boolean(req.body.isPublic)
    });
    res.status(201).json({ success: true, data: item });
});

async function loadOwnItem(id, user) {
    const item = await portfolioQueries.findById(id);
    if (!item) {
        throw new AppError(404, "Portfolio item not found");
    }
    if (item.student_id !== user.id) {
        throw new AppError(403, "You can only manage your own portfolio");
    }
    return item;
}

export const updatePortfolioItem = asyncHandler(async (req, res) => {
    await loadOwnItem(req.params.id, req.user);
    const updated = await portfolioQueries.update(req.params.id, { note: req.body.note?.trim(), isPublic: Boolean(req.body.isPublic) });
    res.json({ success: true, data: updated });
});

export const removeFromPortfolio = asyncHandler(async (req, res) => {
    await loadOwnItem(req.params.id, req.user);
    await portfolioQueries.deleteById(req.params.id);
    res.json({ success: true, data: null });
});
