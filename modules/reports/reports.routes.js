import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import * as reportsController from "./reports.controller.js";

const router = express.Router();
const adminOnly = requireRole("admin", "super_admin");

router.get("/reports/enrollments", requireAuth, adminOnly, reportsController.exportEnrollments);
router.get("/reports/enrollments/list", requireAuth, adminOnly, reportsController.listEnrollments);
router.get("/reports/revenue", requireAuth, adminOnly, reportsController.exportRevenue);
router.get("/reports/revenue/list", requireAuth, adminOnly, reportsController.listRevenue);
router.get("/reports/course-performance", requireAuth, adminOnly, reportsController.exportCoursePerformance);
router.get("/reports/course-performance/list", requireAuth, adminOnly, reportsController.listCoursePerformance);
router.get("/reports/students", requireAuth, adminOnly, reportsController.exportStudents);
router.get("/reports/students/list", requireAuth, adminOnly, reportsController.listStudents);
router.get("/reports/instructors", requireAuth, adminOnly, reportsController.exportInstructors);
router.get("/reports/instructors/list", requireAuth, adminOnly, reportsController.listInstructors);

export default router;
