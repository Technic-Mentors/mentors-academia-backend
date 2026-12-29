import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import * as videoBookmarksQueries from "./videoBookmarks.queries.js";

export const listBookmarks = asyncHandler(async (req, res) => {
    const bookmarks = await videoBookmarksQueries.listForStudentLesson(req.user.id, req.params.lessonId);
    res.json({ success: true, data: bookmarks });
});

export const createBookmark = asyncHandler(async (req, res) => {
    const timestampSeconds = Number(req.body.timestampSeconds);
    if (!Number.isFinite(timestampSeconds) || timestampSeconds < 0) {
        throw new AppError(400, "Give a valid timestamp to bookmark");
    }
    const bookmark = await videoBookmarksQueries.create({
        studentId: req.user.id,
        lessonId: req.params.lessonId,
        timestampSeconds: Math.round(timestampSeconds),
        title: req.body.title?.trim()
    });
    res.status(201).json({ success: true, data: bookmark });
});

async function loadOwnBookmark(id, user) {
    const bookmark = await videoBookmarksQueries.findById(id);
    if (!bookmark) {
        throw new AppError(404, "Bookmark not found");
    }
    if (bookmark.student_id !== user.id) {
        throw new AppError(403, "You can only manage your own bookmarks");
    }
    return bookmark;
}

export const updateBookmark = asyncHandler(async (req, res) => {
    await loadOwnBookmark(req.params.id, req.user);
    const updated = await videoBookmarksQueries.update(req.params.id, { title: req.body.title?.trim() || null });
    res.json({ success: true, data: updated });
});

export const deleteBookmark = asyncHandler(async (req, res) => {
    await loadOwnBookmark(req.params.id, req.user);
    await videoBookmarksQueries.deleteById(req.params.id);
    res.json({ success: true, data: null });
});
