import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import * as lessonNotesController from "./lessonNotes.controller.js";

const router = express.Router();
const studentOnly = requireRole("student");

router.get("/lessons/:lessonId/notes", requireAuth, studentOnly, lessonNotesController.listNotes);
router.post("/lessons/:lessonId/notes", requireAuth, studentOnly, lessonNotesController.createNote);
router.patch("/notes/:id", requireAuth, studentOnly, lessonNotesController.updateNote);
router.delete("/notes/:id", requireAuth, studentOnly, lessonNotesController.deleteNote);

export default router;
