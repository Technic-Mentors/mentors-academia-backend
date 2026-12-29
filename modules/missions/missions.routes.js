import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import validate from "../../middleware/validate.js";
import * as missionsController from "./missions.controller.js";
import { createMissionSchema, updateMissionSchema } from "./missions.validation.js";

const router = express.Router();
const adminOnly = requireRole("admin", "super_admin");

router.get("/admin/missions/built-in", requireAuth, adminOnly, missionsController.listBuiltInMissions);
router.get("/admin/missions", requireAuth, adminOnly, missionsController.listMissions);
router.post("/admin/missions", requireAuth, adminOnly, validate(createMissionSchema), missionsController.createMission);
router.patch("/admin/missions/:id", requireAuth, adminOnly, validate(updateMissionSchema), missionsController.updateMission);
router.delete("/admin/missions/:id", requireAuth, adminOnly, missionsController.deleteMission);

export default router;
