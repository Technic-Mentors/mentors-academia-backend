import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import validate from "../../middleware/validate.js";
import { uploadVideo } from "../../middleware/upload.js";
import * as coursesController from "./courses.controller.js";
import { updateModuleSchema, createLessonSchema, updateLessonSchema } from "./courses.validation.js";

const router = express.Router();
const canAuthorCourses = requireRole("instructor", "admin", "super_admin");

router.patch("/modules/:id", requireAuth, canAuthorCourses, validate(updateModuleSchema), coursesController.updateModule);
router.delete("/modules/:id", requireAuth, canAuthorCourses, coursesController.deleteModule);

router.post(
    "/modules/:moduleId/lessons",
    requireAuth,
    canAuthorCourses,
    uploadVideo.single("video"),
    validate(createLessonSchema),
    coursesController.createLesson
);
router.patch(
    "/lessons/:id",
    requireAuth,
    canAuthorCourses,
    uploadVideo.single("video"),
    validate(updateLessonSchema),
    coursesController.updateLesson
);
router.delete("/lessons/:id", requireAuth, canAuthorCourses, coursesController.deleteLesson);
router.patch("/lessons/:id/publish", requireAuth, canAuthorCourses, coursesController.publishLesson);

export default router;
