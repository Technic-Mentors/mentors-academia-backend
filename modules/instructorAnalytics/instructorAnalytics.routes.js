import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import * as instructorAnalyticsController from "./instructorAnalytics.controller.js";

const router = express.Router();
const authorRoles = requireRole("instructor", "admin", "super_admin");

router.get("/instructor/courses/:courseId/performance", requireAuth, authorRoles, instructorAnalyticsController.getStudentPerformance);
router.get("/instructor/courses/:courseId/engagement", requireAuth, authorRoles, instructorAnalyticsController.getCourseEngagement);

export default router;
