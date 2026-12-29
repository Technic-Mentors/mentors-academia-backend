import bcrypt from "bcrypt";
import AppError from "../../utils/AppError.js";
import { signAccessToken } from "../../utils/jwt.js";
import { generateToken, hashToken, parseDurationMs, futureDate } from "../../utils/tokens.js";
import { sendMail } from "../email/mailer.js";
import { verificationEmail, passwordResetEmail } from "../email/templates.js";
import { toSafeUser } from "../users/users.queries.js";
import * as authQueries from "./auth.queries.js";

const REFRESH_TOKEN_SECRET = process.env.JWT_REFRESH_SECRET || "";
const REFRESH_TOKEN_TTL_MS = parseDurationMs(process.env.JWT_REFRESH_EXPIRES_IN, 30 * 86400000);
const EMAIL_VERIFICATION_TTL_MS = 24 * 3600000; // 24h
const PASSWORD_RESET_TTL_MS = 30 * 60000; // 30 min

async function issueSession(user, req) {
    const accessToken = signAccessToken(user);

    const { raw } = generateToken();
    const refreshTokenHash = hashToken(raw, REFRESH_TOKEN_SECRET);

    await authQueries.createRefreshToken({
        userId: user.id,
        tokenHash: refreshTokenHash,
        userAgent: req.headers["user-agent"],
        ipAddress: req.ip,
        expiresAt: futureDate(REFRESH_TOKEN_TTL_MS)
    });

    return { accessToken, refreshToken: raw };
}

async function sendVerificationEmail(user) {
    const { raw } = generateToken();
    const tokenHash = hashToken(raw);

    await authQueries.createEmailVerification({
        userId: user.id,
        tokenHash,
        expiresAt: futureDate(EMAIL_VERIFICATION_TTL_MS)
    });

    const verifyUrl = `${process.env.FRONTEND_URL}/verify-email?token=${raw}`;
    const { subject, html } = verificationEmail({ name: user.name, verifyUrl });
    await sendMail({ to: user.email, subject, html });
}

export async function signup({ name, email, phone, password }, req) {
    const existingEmail = await authQueries.findUserByEmail(email);
    if (existingEmail) {
        throw new AppError(409, "An account with this email already exists");
    }

    if (phone) {
        const existingPhone = await authQueries.findUserByPhone(phone);
        if (existingPhone) {
            throw new AppError(409, "An account with this phone number already exists");
        }
    }

    const passwordHash = await bcrypt.hash(password, 10);

    // Signup always creates a `student`. Becoming an instructor/school happens only
    // through the application + approval flow - closes PROJECT_PLAN.md §4.1.
    const user = await authQueries.createUser({ name, email, phone, passwordHash, role: "student" });

    await sendVerificationEmail(user).catch((error) => {
        console.error("Failed to send verification email:", error.message);
    });

    // Deliberately no session here - signing in is blocked until the student
    // clicks the verification link (see signin() below), so there is no
    // session to issue yet. req is unused now but kept for a consistent
    // call signature with signin/refresh.
    return { user: toSafeUser(user) };
}

export async function signin({ email, password }, req) {
    const user = await authQueries.findUserByEmail(email);
    if (!user) {
        throw new AppError(401, "Invalid email or password");
    }

    if (user.status !== "active") {
        throw new AppError(403, "This account has been suspended");
    }

    const passwordMatches = await bcrypt.compare(password, user.password_hash);
    if (!passwordMatches) {
        throw new AppError(401, "Invalid email or password");
    }

    // Checked after the password match (not before) so a wrong-password
    // guess never reveals whether a given email is verified.
    if (!user.email_verified_at) {
        throw new AppError(403, "Please verify your email before signing in - check your inbox for the verification link.");
    }

    const session = await issueSession(user, req);
    return { user: toSafeUser(user), ...session };
}

/**
 * Re-sends the verification email - for a student who lost the first one or
 * whose 24h link expired. Always responds as if it worked (see
 * auth.controller.js), same anti-enumeration shape as forgotPassword.
 */
export async function resendVerification(email) {
    const user = await authQueries.findUserByEmail(email);
    if (!user || user.email_verified_at) return;
    await sendVerificationEmail(user);
}

export async function refresh(rawRefreshToken, req) {
    if (!rawRefreshToken) {
        throw new AppError(401, "Missing refresh token");
    }

    const tokenHash = hashToken(rawRefreshToken, REFRESH_TOKEN_SECRET);
    const stored = await authQueries.findActiveRefreshToken(tokenHash);
    if (!stored) {
        throw new AppError(401, "Invalid or expired refresh token");
    }

    const user = await authQueries.findUserById(stored.user_id);
    if (!user || user.status !== "active") {
        throw new AppError(401, "Account is no longer active");
    }

    // Rotate: revoke the used refresh token and issue a brand new one.
    await authQueries.revokeRefreshTokenByHash(tokenHash);
    const session = await issueSession(user, req);

    return { user: toSafeUser(user), ...session };
}

export async function logout(rawRefreshToken) {
    if (!rawRefreshToken) return;
    const tokenHash = hashToken(rawRefreshToken, REFRESH_TOKEN_SECRET);
    await authQueries.revokeRefreshTokenByHash(tokenHash);
}

export async function verifyEmail(rawToken) {
    const tokenHash = hashToken(rawToken);
    const record = await authQueries.findActiveEmailVerification(tokenHash);
    if (!record) {
        throw new AppError(400, "This verification link is invalid or has expired");
    }

    await authQueries.markEmailVerified(record.user_id);
    await authQueries.consumeEmailVerification(record.id);
}

export async function forgotPassword(email) {
    const user = await authQueries.findUserByEmail(email);

    // Always respond as if it worked, whether or not the email exists,
    // so this endpoint can't be used to enumerate registered accounts.
    if (!user) return;

    const { raw } = generateToken();
    const tokenHash = hashToken(raw);

    await authQueries.createPasswordReset({
        userId: user.id,
        tokenHash,
        expiresAt: futureDate(PASSWORD_RESET_TTL_MS)
    });

    const resetUrl = `${process.env.FRONTEND_URL}/reset-password?token=${raw}`;
    const { subject, html } = passwordResetEmail({ name: user.name, resetUrl });
    await sendMail({ to: user.email, subject, html });
}

export async function resetPassword({ token, password }) {
    const tokenHash = hashToken(token);
    const record = await authQueries.findActivePasswordReset(tokenHash);
    if (!record) {
        throw new AppError(400, "This reset link is invalid or has expired");
    }

    const passwordHash = await bcrypt.hash(password, 10);
    await authQueries.updateUserPassword(record.user_id, passwordHash);
    await authQueries.consumePasswordReset(record.id);

    // Force re-login everywhere once a password has been reset.
    await authQueries.revokeAllRefreshTokensForUser(record.user_id);
}

export async function changePassword(userId, { currentPassword, newPassword }) {
    const user = await authQueries.findUserPasswordById(userId);
    if (!user) {
        throw new AppError(404, "User not found");
    }

    const matches = await bcrypt.compare(currentPassword, user.password_hash);
    if (!matches) {
        throw new AppError(400, "Current password is incorrect");
    }
    if (currentPassword === newPassword) {
        throw new AppError(400, "Choose a new password that is different from your current password");
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await authQueries.updateUserPassword(userId, passwordHash);
    await authQueries.revokeAllRefreshTokensForUser(userId);
}

export { toSafeUser };
