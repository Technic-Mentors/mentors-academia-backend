import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import validate from "../../middleware/validate.js";
import { uploadImage } from "../../middleware/upload.js";
import * as usersController from "./users.controller.js";
import { updateMeSchema } from "./users.validation.js";

const router = express.Router();

router.get("/me", requireAuth, usersController.getMe);
router.patch("/me", requireAuth, uploadImage.single("avatar"), validate(updateMeSchema), usersController.updateMe);
router.get("/", requireAuth, requireRole("admin", "super_admin"), usersController.listUsers);
router.patch("/:id/role", requireAuth, requireRole("super_admin"), usersController.changeRole);
router.patch("/:id/verify-email", requireAuth, requireRole("admin", "super_admin"), usersController.verifyEmail);
router.delete("/:id", requireAuth, requireRole("super_admin"), usersController.deleteUser);

export default router;
