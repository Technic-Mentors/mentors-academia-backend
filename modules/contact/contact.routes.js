import express from "express";
import rateLimit from "express-rate-limit";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import validate from "../../middleware/validate.js";
import * as contactController from "./contact.controller.js";
import { createMessageSchema, replyMessageSchema } from "./contact.validation.js";

const router = express.Router();
const adminOnly = requireRole("admin", "super_admin");

// Public, unauthenticated write endpoint - rate limited like /auth/* (PROJECT_PLAN.md §16).
const contactLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many messages sent, please try again later" }
});

router.post("/", contactLimiter, validate(createMessageSchema), contactController.createMessage);
router.get("/", requireAuth, adminOnly, contactController.listMessages);
router.patch("/:id/read", requireAuth, adminOnly, contactController.markMessageRead);
router.post("/:id/reply", requireAuth, adminOnly, validate(replyMessageSchema), contactController.replyToMessage);
router.delete("/:id", requireAuth, adminOnly, contactController.deleteMessage);

export default router;
