import { z } from "zod";

export const signupSchema = z.object({
    name: z.string().trim().min(2, "Name is too short").max(150),
    email: z.string().trim().email("Enter a valid email address"),
    phone: z.string().trim().min(6).max(30).optional(),
    password: z.string().min(8, "Password must be at least 8 characters"),
    confirmPassword: z.string()
}).refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"]
});

export const signinSchema = z.object({
    email: z.string().trim().email("Enter a valid email address"),
    password: z.string().min(1, "Password is required")
});

export const forgotPasswordSchema = z.object({
    email: z.string().trim().email("Enter a valid email address")
});

export const resendVerificationSchema = z.object({
    email: z.string().trim().email("Enter a valid email address")
});

export const resetPasswordSchema = z.object({
    token: z.string().min(10, "Reset token is missing or invalid"),
    password: z.string().min(8, "Password must be at least 8 characters")
});

export const changePasswordSchema = z.object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z.string().min(8, "New password must be at least 8 characters").max(128)
});

export const verifyEmailSchema = z.object({
    token: z.string().min(10, "Verification token is missing or invalid")
});
