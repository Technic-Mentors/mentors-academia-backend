import express from "express";
import requireAuth from "../../middleware/requireAuth.js";
import validate from "../../middleware/validate.js";
import * as enrollmentsController from "./enrollments.controller.js";
import { rejectEnrollmentSchema } from "./enrollments.validation.js";

const router = express.Router();

router.post("/courses/:id/enroll", requireAuth, enrollmentsController.enroll);
router.get("/enrollments/me", requireAuth, enrollmentsController.listMyEnrollments);
router.get("/courses/:id/enrollments", requireAuth, enrollmentsController.listCourseEnrollments);
router.patch("/enrollments/:id/approve", requireAuth, enrollmentsController.approveEnrollment);
router.patch(
    "/enrollments/:id/reject",
    requireAuth,
    validate(rejectEnrollmentSchema),
    enrollmentsController.rejectEnrollment
);
router.patch("/enrollments/:id/cancel", requireAuth, enrollmentsController.cancelEnrollment);

router.post("/lessons/:id/complete", requireAuth, enrollmentsController.completeLesson);
router.get("/enrollments/:id/progress", requireAuth, enrollmentsController.getProgress);
router.post("/enrollments/:id/track-time", requireAuth, enrollmentsController.trackTime);

export default router;
