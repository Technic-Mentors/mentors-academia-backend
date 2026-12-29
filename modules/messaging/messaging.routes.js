import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import * as messagingController from "./messaging.controller.js";

const router = express.Router();

router.get("/conversations", requireAuth, messagingController.listMyConversations);
router.post("/conversations", requireAuth, requireRole("instructor", "admin", "super_admin"), messagingController.startConversation);
router.get("/conversations/:id/messages", requireAuth, messagingController.listMessages);
router.post("/conversations/:id/messages", requireAuth, messagingController.sendMessage);

export default router;
