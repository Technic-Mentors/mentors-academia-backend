import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import { uploadImage } from "../../middleware/upload.js";
import * as paymentsController from "./payments.controller.js";

const router = express.Router();
const adminOnly = requireRole("admin", "super_admin");
const studentOnly = requireRole("student");
const instructorOrAdmin = requireRole("instructor", "admin", "super_admin");

router.get("/payments/earnings/mine", requireAuth, instructorOrAdmin, paymentsController.getMyEarnings);

// Public: bank details/QR a student needs before they've been granted anything.
router.get("/payment-settings/public", paymentsController.getPublicSettings);
router.get("/payment-settings", requireAuth, adminOnly, paymentsController.getSettings);
// Editing bank details is super-admin-only - the one real capability
// difference between admin and super_admin, per the Role & Permission
// Management feature (a plain admin can still VIEW settings via getSettings above).
router.put("/payment-settings", requireAuth, requireRole("super_admin"), uploadImage.single("qr"), paymentsController.updateSettings);

router.post(
    "/courses/:id/payment-proof",
    requireAuth,
    studentOnly,
    uploadImage.single("proof"),
    paymentsController.submitPaymentProof
);

router.get("/payments", requireAuth, adminOnly, paymentsController.listPayments);
router.patch("/payments/:enrollmentId/approve", requireAuth, adminOnly, paymentsController.approvePayment);
router.patch("/payments/:enrollmentId/reject", requireAuth, adminOnly, paymentsController.rejectPayment);

export default router;
