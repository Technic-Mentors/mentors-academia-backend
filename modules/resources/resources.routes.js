import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import optionalAuth from "../../middleware/optionalAuth.js";
import { uploadLessonResource } from "../../middleware/upload.js";
import * as resourcesController from "./resources.controller.js";

const router = express.Router();
const canAuthorCourses = requireRole("instructor", "admin", "super_admin");

router.get("/lessons/:lessonId/resources", optionalAuth, resourcesController.listResources);
router.post(
    "/lessons/:lessonId/resources",
    requireAuth,
    canAuthorCourses,
    uploadLessonResource.single("file"),
    resourcesController.createResource
);
router.delete("/resources/:id", requireAuth, canAuthorCourses, resourcesController.deleteResource);

export default router;
