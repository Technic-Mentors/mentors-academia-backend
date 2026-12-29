import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import * as refundsController from "./refunds.controller.js";

const router = express.Router();
const adminOnly = requireRole("admin", "super_admin");
const studentOnly = requireRole("student");

router.post("/enrollments/:enrollmentId/refund-request", requireAuth, studentOnly, refundsController.requestRefund);
router.get("/refund-requests/mine", requireAuth, studentOnly, refundsController.listMyRefundRequests);

router.get("/refund-requests", requireAuth, adminOnly, refundsController.listRefundRequests);
router.patch("/refund-requests/:id/approve", requireAuth, adminOnly, refundsController.approveRefundRequest);
router.patch("/refund-requests/:id/reject", requireAuth, adminOnly, refundsController.rejectRefundRequest);

export default router;
