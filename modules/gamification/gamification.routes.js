import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import * as gamificationController from "./gamification.controller.js";

const router = express.Router();

router.get("/gamification/me", requireAuth, requireRole("student"), gamificationController.getMyStats);

export default router;
