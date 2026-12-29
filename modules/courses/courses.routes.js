import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import optionalAuth from "../../middleware/optionalAuth.js";
import validate from "../../middleware/validate.js";
import { uploadImage } from "../../middleware/upload.js";
import * as coursesController from "./courses.controller.js";
import {
    createCourseSchema,
    updateCourseSchema,
    rejectCourseSchema,
    createModuleSchema
} from "./courses.validation.js";

const router = express.Router();
const canAuthorCourses = requireRole("instructor", "admin", "super_admin");
const adminOnly = requireRole("admin", "super_admin");

router.get("/", coursesController.listCourses);
router.get("/mine", requireAuth, canAuthorCourses, coursesController.listMyCourses);
router.get("/mine/stats", requireAuth, canAuthorCourses, coursesController.getMyCourseStats);
router.get("/admin", requireAuth, adminOnly, coursesController.listCoursesForAdmin);
router.get("/recommendations/for-me", requireAuth, requireRole("student"), coursesController.getRecommendationsForMe);
router.get("/:slug", optionalAuth, coursesController.getCourseBySlug);
router.get("/:id/recommendations", coursesController.getRecommendedCourses);

router.post(
    "/",
    requireAuth,
    canAuthorCourses,
    uploadImage.single("thumbnail"),
    validate(createCourseSchema),
    coursesController.createCourse
);
router.patch(
    "/:id",
    requireAuth,
    canAuthorCourses,
    uploadImage.single("thumbnail"),
    validate(updateCourseSchema),
    coursesController.updateCourse
);
router.post("/:id/submit-review", requireAuth, canAuthorCourses, coursesController.submitForReview);
router.patch("/:id/publish", requireAuth, adminOnly, coursesController.publishCourse);
router.patch("/:id/reject", requireAuth, adminOnly, validate(rejectCourseSchema), coursesController.rejectCourse);
router.patch("/:id/archive", requireAuth, canAuthorCourses, coursesController.archiveCourse);
router.patch("/:id/restore", requireAuth, adminOnly, coursesController.restoreCourse);

router.post(
    "/:courseId/modules",
    requireAuth,
    canAuthorCourses,
    validate(createModuleSchema),
    coursesController.createModule
);

export default router;
