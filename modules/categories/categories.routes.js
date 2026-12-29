import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import validate from "../../middleware/validate.js";
import { uploadImage } from "../../middleware/upload.js";
import * as categoriesController from "./categories.controller.js";
import { createCategorySchema, updateCategorySchema } from "./categories.validation.js";

const router = express.Router();
const adminOnly = requireRole("admin", "super_admin");

router.get("/", categoriesController.listCategories);
router.post("/", requireAuth, adminOnly, uploadImage.single("image"), validate(createCategorySchema), categoriesController.createCategory);
router.patch("/:id", requireAuth, adminOnly, uploadImage.single("image"), validate(updateCategorySchema), categoriesController.updateCategory);
router.delete("/:id", requireAuth, adminOnly, categoriesController.deleteCategory);

export default router;
