import asyncHandler from "../../middleware/asyncHandler.js";
import * as authService from "./auth.service.js";
import { parseDurationMs } from "../../utils/tokens.js";

const REFRESH_COOKIE_NAME = "refreshToken";
const REFRESH_TOKEN_TTL_MS = parseDurationMs(process.env.JWT_REFRESH_EXPIRES_IN, 30 * 86400000);

function setRefreshCookie(res, token) {
    res.cookie(REFRESH_COOKIE_NAME, token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: REFRESH_TOKEN_TTL_MS,
        path: "/api/v1/auth"
    });
}

function clearRefreshCookie(res) {
    res.clearCookie(REFRESH_COOKIE_NAME, { path: "/api/v1/auth" });
}

export const signup = asyncHandler(async (req, res) => {
    // No session is issued here - signing in is blocked until the
    // verification email's link is clicked (see signin below).
    const { user } = await authService.signup(req.body, req);
    res.status(201).json({ success: true, data: { user } });
});

export const signin = asyncHandler(async (req, res) => {
    const { user, accessToken, refreshToken } = await authService.signin(req.body, req);
    setRefreshCookie(res, refreshToken);
    res.json({ success: true, data: { user, accessToken } });
});

export const refresh = asyncHandler(async (req, res) => {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    const { user, accessToken, refreshToken } = await authService.refresh(rawRefreshToken, req);
    setRefreshCookie(res, refreshToken);
    res.json({ success: true, data: { user, accessToken } });
});

export const logout = asyncHandler(async (req, res) => {
    const rawRefreshToken = req.cookies?.[REFRESH_COOKIE_NAME];
    await authService.logout(rawRefreshToken);
    clearRefreshCookie(res);
    res.json({ success: true, data: null });
});

export const verifyEmail = asyncHandler(async (req, res) => {
    await authService.verifyEmail(req.body.token);
    res.json({ success: true, data: null, message: "Email verified successfully" });
});

export const resendVerification = asyncHandler(async (req, res) => {
    await authService.resendVerification(req.body.email);
    res.json({
        success: true,
        data: null,
        message: "If an account with that email needs verifying, a new link has been sent"
    });
});

export const forgotPassword = asyncHandler(async (req, res) => {
    await authService.forgotPassword(req.body.email);
    res.json({
        success: true,
        data: null,
        message: "If an account exists for that email, a reset link has been sent"
    });
});

export const resetPassword = asyncHandler(async (req, res) => {
    await authService.resetPassword(req.body);
    res.json({ success: true, data: null, message: "Password reset successfully" });
});

export const changePassword = asyncHandler(async (req, res) => {
    await authService.changePassword(req.user.id, req.body);
    clearRefreshCookie(res);
    res.json({ success: true, data: null, message: "Password changed. Sign in again on your devices." });
});
