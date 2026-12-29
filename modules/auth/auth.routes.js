import express from "express";
import rateLimit from "express-rate-limit";
import validate from "../../middleware/validate.js";
import requireAuth from "../../middleware/requireAuth.js";
import * as authController from "./auth.controller.js";
import {
    signupSchema,
    signinSchema,
    forgotPasswordSchema,
    resetPasswordSchema,
    verifyEmailSchema,
    changePasswordSchema,
    resendVerificationSchema
} from "./auth.validation.js";

const router = express.Router();

// Rate limiting on every public/auth write endpoint, per PROJECT_PLAN.md §16.
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, message: "Too many requests, please try again later" }
});

router.post("/signup", authLimiter, validate(signupSchema), authController.signup);
router.post("/signin", authLimiter, validate(signinSchema), authController.signin);
router.post("/refresh", authController.refresh);
router.post("/logout", authController.logout);
router.post("/verify-email", authLimiter, validate(verifyEmailSchema), authController.verifyEmail);
router.post("/resend-verification", authLimiter, validate(resendVerificationSchema), authController.resendVerification);
router.post("/forgot-password", authLimiter, validate(forgotPasswordSchema), authController.forgotPassword);
router.post("/reset-password", authLimiter, validate(resetPasswordSchema), authController.resetPassword);
router.post("/change-password", requireAuth, authLimiter, validate(changePasswordSchema), authController.changePassword);

export default router;
