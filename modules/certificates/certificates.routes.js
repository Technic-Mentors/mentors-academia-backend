import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import requireRole from "../../middleware/requireRole.js";
import { uploadImage } from "../../middleware/upload.js";
import * as certificatesController from "./certificates.controller.js";

const router = express.Router();
const canAuthorCourses = requireRole("instructor", "admin", "super_admin");
const adminOnly = requireRole("admin", "super_admin");

router.post("/courses/:id/certificates/generate", requireAuth, canAuthorCourses, certificatesController.generateCertificates);
router.get("/courses/:id/certificate-preview", requireAuth, requireRole("student"), certificatesController.previewCertificate);
router.get("/certificates/me", requireAuth, certificatesController.listMyCertificates);
router.get("/certificates", requireAuth, adminOnly, certificatesController.listAllCertificates);
router.get("/certificates/verify/:number", certificatesController.verifyCertificate);
router.get("/certificates/:id/download", requireAuth, certificatesController.downloadCertificate);

// Public: the signer name/title printed on every certificate, so any viewer
// (including the offline/static certificate preview) can render it correctly.
router.get("/certificate-settings/public", certificatesController.getPublicSettings);
router.get("/certificate-settings", requireAuth, adminOnly, certificatesController.getSettings);
router.put("/certificate-settings", requireAuth, adminOnly, uploadImage.single("signature"), certificatesController.updateSettings);
router.get("/certificate-settings/preview", requireAuth, adminOnly, certificatesController.previewCertificateTemplate);

export default router;
