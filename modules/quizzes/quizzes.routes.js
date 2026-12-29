import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import optionalAuth from "../../middleware/optionalAuth.js";
import * as quizzesController from "./quizzes.controller.js";

const router = express.Router();
const canAuthorCourses = requireRole("instructor", "admin", "super_admin");

router.get("/lessons/:lessonId/quiz", optionalAuth, quizzesController.getQuizForLesson);
router.put("/lessons/:lessonId/quiz", requireAuth, canAuthorCourses, quizzesController.saveQuiz);
router.delete("/lessons/:lessonId/quiz", requireAuth, canAuthorCourses, quizzesController.deleteQuiz);
router.post("/lessons/:lessonId/quiz/attempts", requireAuth, requireRole("student"), quizzesController.submitAttempt);

export default router;
