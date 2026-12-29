import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import validate from "../../middleware/validate.js";
import * as peerReviewsController from "./peerReviews.controller.js";
import { submitPeerReviewSchema } from "./peerReviews.validation.js";

const router = express.Router();
const studentOnly = requireRole("student");

router.get("/peer-reviews/assigned-to-me", requireAuth, studentOnly, peerReviewsController.listAssignedToMe);
router.patch(
    "/peer-reviews/:id",
    requireAuth,
    studentOnly,
    validate(submitPeerReviewSchema),
    peerReviewsController.submitReview
);
router.get("/task-submissions/:submissionId/peer-reviews", requireAuth, peerReviewsController.listForSubmission);

export default router;
