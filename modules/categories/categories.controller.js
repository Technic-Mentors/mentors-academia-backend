import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import slugify from "../../utils/slugify.js";
import { logActivity } from "../../utils/activityLog.js";
import { buildFileUrl } from "../../utils/fileUrl.js";
import * as categoriesQueries from "./categories.queries.js";

export const listCategories = asyncHandler(async (req, res) => {
    const categories = await categoriesQueries.listCategories();
    res.json({ success: true, data: categories });
});

export const createCategory = asyncHandler(async (req, res) => {
    const { name, description } = req.body;

    const existing = await categoriesQueries.findCategoryByName(name);
    if (existing) {
        throw new AppError(409, "This category already exists");
    }

    const slug = slugify(name);
    const category = await categoriesQueries.createCategory({ name, slug, description, imageUrl: buildFileUrl(req, req.file) });

    await logActivity({
        userId: req.user.id,
        action: "category.create",
        entityType: "category",
        entityId: category.id,
        req
    });

    res.status(201).json({ success: true, data: category });
});

export const updateCategory = asyncHandler(async (req, res) => {
    const category = await categoriesQueries.findCategoryById(req.params.id);
    if (!category) {
        throw new AppError(404, "Category not found");
    }

    const fields = {};
    if (req.body.name) {
        const existing = await categoriesQueries.findCategoryByName(req.body.name);
        if (existing && existing.id !== category.id) {
            throw new AppError(409, "Another category already has this name");
        }
        fields.name = req.body.name;
        fields.slug = slugify(req.body.name);
    }
    if (req.body.description !== undefined) {
        fields.description = req.body.description;
    }
    if (req.file) {
        fields.image_url = buildFileUrl(req, req.file);
    }

    const updated = await categoriesQueries.updateCategory(category.id, fields);

    await logActivity({
        userId: req.user.id,
        action: "category.update",
        entityType: "category",
        entityId: category.id,
        req
    });

    res.json({ success: true, data: updated });
});

export const deleteCategory = asyncHandler(async (req, res) => {
    const category = await categoriesQueries.findCategoryById(req.params.id);
    if (!category) {
        throw new AppError(404, "Category not found");
    }

    const coursesUsingIt = await categoriesQueries.countCoursesInCategory(category.id);
    if (coursesUsingIt > 0) {
        throw new AppError(409, "This category still has courses assigned to it and cannot be deleted");
    }

    await categoriesQueries.deleteCategory(category.id);

    await logActivity({
        userId: req.user.id,
        action: "category.delete",
        entityType: "category",
        entityId: category.id,
        req
    });

    res.json({ success: true, data: null });
});
