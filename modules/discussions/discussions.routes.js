import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import * as discussionsController from "./discussions.controller.js";

const router = express.Router();

router.get("/admin/discussions/questions", requireAuth, requireRole("admin", "super_admin"), discussionsController.listAllQuestions);
router.get("/lessons/:lessonId/questions", requireAuth, discussionsController.listQuestions);
router.post("/lessons/:lessonId/questions", requireAuth, discussionsController.createQuestion);
router.delete("/questions/:id", requireAuth, discussionsController.deleteQuestion);
router.post("/questions/:id/answers", requireAuth, discussionsController.createAnswer);
router.delete("/answers/:id", requireAuth, discussionsController.deleteAnswer);

export default router;
