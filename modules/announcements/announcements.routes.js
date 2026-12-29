import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import * as announcementsController from "./announcements.controller.js";

const router = express.Router();
const canAuthorCourses = requireRole("instructor", "admin", "super_admin");

router.get("/courses/:courseId/announcements", requireAuth, announcementsController.listAnnouncements);
router.post("/courses/:courseId/announcements", requireAuth, canAuthorCourses, announcementsController.createAnnouncement);
router.delete("/announcements/:id", requireAuth, canAuthorCourses, announcementsController.deleteAnnouncement);

export default router;
