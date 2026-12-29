import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import validate from "../../middleware/validate.js";
import * as reviewsController from "./reviews.controller.js";
import { createReviewSchema, updateReviewSchema, rejectReviewSchema } from "./reviews.validation.js";

const router = express.Router();
const adminOnly = requireRole("admin", "super_admin");

router.post("/courses/:id/reviews", requireAuth, validate(createReviewSchema), reviewsController.createReview);
router.get("/courses/:id/reviews", reviewsController.listCourseReviews);
router.get("/courses/:id/reviews/mine", requireAuth, reviewsController.getMyReviewStatus);

router.get("/admin/reviews", requireAuth, adminOnly, reviewsController.listAllReviews);
router.patch("/reviews/:id/approve", requireAuth, adminOnly, reviewsController.approveReview);
router.patch("/reviews/:id/reject", requireAuth, adminOnly, validate(rejectReviewSchema), reviewsController.rejectReview);
router.patch("/reviews/:id", requireAuth, validate(updateReviewSchema), reviewsController.updateReview);
router.delete("/reviews/:id", requireAuth, reviewsController.deleteReview);

export default router;
