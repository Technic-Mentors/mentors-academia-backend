import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import * as platformController from "./platform.controller.js";

const router = express.Router();

router.get("/stats", platformController.getStats);
router.get("/activity", requireAuth, requireRole("admin", "super_admin"), platformController.getRecentActivity);
router.get("/analytics", requireAuth, requireRole("admin", "super_admin"), platformController.getAnalyticsTrends);

export default router;
