import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import * as calendarController from "./calendar.controller.js";

const router = express.Router();

router.get("/students/me/deadlines", requireAuth, requireRole("student"), calendarController.getMyDeadlines);

export default router;
