import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import * as videoBookmarksController from "./videoBookmarks.controller.js";

const router = express.Router();
const studentOnly = requireRole("student");

router.get("/lessons/:lessonId/bookmarks", requireAuth, studentOnly, videoBookmarksController.listBookmarks);
router.post("/lessons/:lessonId/bookmarks", requireAuth, studentOnly, videoBookmarksController.createBookmark);
router.patch("/bookmarks/:id", requireAuth, studentOnly, videoBookmarksController.updateBookmark);
router.delete("/bookmarks/:id", requireAuth, studentOnly, videoBookmarksController.deleteBookmark);

export default router;
