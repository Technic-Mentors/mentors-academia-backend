import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import optionalAuth from "../../middleware/optionalAuth.js";
import requireRole from "../../middleware/requireRole.js";
import { uploadImage } from "../../middleware/upload.js";
import * as learningPathsController from "./learningPaths.controller.js";

const router = express.Router();
const adminOnly = requireRole("admin", "super_admin");
const studentOnly = requireRole("student");

router.get("/learning-paths", learningPathsController.listPaths);
router.get("/learning-paths/admin", requireAuth, adminOnly, learningPathsController.listPathsForAdmin);
router.get("/learning-paths/:slug", optionalAuth, learningPathsController.getPathBySlug);
router.post("/learning-paths", requireAuth, adminOnly, uploadImage.single("thumbnail"), learningPathsController.createPath);
router.patch("/learning-paths/:id", requireAuth, adminOnly, uploadImage.single("thumbnail"), learningPathsController.updatePath);
router.delete("/learning-paths/:id", requireAuth, adminOnly, learningPathsController.deletePath);
router.put("/learning-paths/:id/courses", requireAuth, adminOnly, learningPathsController.setPathCourses);

router.post("/learning-paths/:slug/enroll", requireAuth, studentOnly, learningPathsController.enrollInPath);
router.get("/learning-paths-enrollments/me", requireAuth, learningPathsController.listMyPathEnrollments);
router.get("/specialization-certificates/me", requireAuth, learningPathsController.listMySpecializationCertificates);

export default router;
