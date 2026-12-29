import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import * as notificationsController from "./notifications.controller.js";

const router = express.Router();

router.get("/", requireAuth, notificationsController.listNotifications);
router.patch("/:id/read", requireAuth, notificationsController.markRead);

export default router;
