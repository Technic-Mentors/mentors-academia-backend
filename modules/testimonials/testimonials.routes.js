import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import validate from "../../middleware/validate.js";
import * as testimonialsController from "./testimonials.controller.js";
import { submitSchema, rejectSchema } from "./testimonials.validation.js";

const router = express.Router();
const adminOnly = requireRole("admin", "super_admin");

router.get("/featured", testimonialsController.listFeatured);

router.post("/", requireAuth, requireRole("student"), validate(submitSchema), testimonialsController.submit);
router.get("/mine", requireAuth, requireRole("student"), testimonialsController.getMine);

router.get("/", requireAuth, adminOnly, testimonialsController.listForAdmin);
router.patch("/:id/approve", requireAuth, adminOnly, testimonialsController.approve);
router.patch("/:id/reject", requireAuth, adminOnly, validate(rejectSchema), testimonialsController.reject);

export default router;
