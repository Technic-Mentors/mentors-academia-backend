import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import * as lessonNotesQueries from "./lessonNotes.queries.js";

export const listNotes = asyncHandler(async (req, res) => {
    const notes = await lessonNotesQueries.listForStudentLesson(req.user.id, req.params.lessonId);
    res.json({ success: true, data: notes });
});

export const createNote = asyncHandler(async (req, res) => {
    const body = (req.body.body || "").trim();
    if (!body) {
        throw new AppError(400, "Write something before saving the note");
    }
    const note = await lessonNotesQueries.create({ studentId: req.user.id, lessonId: req.params.lessonId, body });
    res.status(201).json({ success: true, data: note });
});

async function loadOwnNote(id, user) {
    const note = await lessonNotesQueries.findById(id);
    if (!note) {
        throw new AppError(404, "Note not found");
    }
    if (note.student_id !== user.id) {
        throw new AppError(403, "You can only manage your own notes");
    }
    return note;
}

export const updateNote = asyncHandler(async (req, res) => {
    await loadOwnNote(req.params.id, req.user);
    const body = (req.body.body || "").trim();
    if (!body) {
        throw new AppError(400, "Write something before saving the note");
    }
    const updated = await lessonNotesQueries.update(req.params.id, body);
    res.json({ success: true, data: updated });
});

export const deleteNote = asyncHandler(async (req, res) => {
    await loadOwnNote(req.params.id, req.user);
    await lessonNotesQueries.deleteById(req.params.id);
    res.json({ success: true, data: null });
});
