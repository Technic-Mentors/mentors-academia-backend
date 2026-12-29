import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import * as practiceQuizzesController from "./practiceQuizzes.controller.js";

const router = express.Router();
const authorRoles = requireRole("instructor", "admin", "super_admin");

router.get("/practice-quizzes", requireAuth, practiceQuizzesController.listAvailable);
router.get("/practice-quizzes/:id", requireAuth, practiceQuizzesController.getQuiz);
router.post("/practice-quizzes", requireAuth, authorRoles, practiceQuizzesController.createQuiz);
router.delete("/practice-quizzes/:id", requireAuth, authorRoles, practiceQuizzesController.deleteQuiz);
router.post("/practice-quizzes/:id/attempts", requireAuth, requireRole("student"), practiceQuizzesController.submitAttempt);

export default router;
