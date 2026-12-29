import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import validate from "../../middleware/validate.js";
import { uploadDocument } from "../../middleware/upload.js";
import * as instructorsController from "./instructors.controller.js";
import { applySchema, rejectSchema } from "./instructors.validation.js";

const router = express.Router();
const adminOnly = requireRole("admin", "super_admin");

router.get("/featured", instructorsController.listFeatured);

router.post(
    "/apply",
    requireAuth,
    requireRole("student"),
    uploadDocument.single("resume"),
    validate(applySchema),
    instructorsController.apply
);
router.get("/", requireAuth, adminOnly, instructorsController.listApplications);
router.patch("/:id/approve", requireAuth, adminOnly, instructorsController.approve);
router.patch("/:id/reject", requireAuth, adminOnly, validate(rejectSchema), instructorsController.reject);

export default router;
