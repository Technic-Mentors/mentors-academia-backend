import jwt from "jsonwebtoken";

/**
 * Short-lived JWT access token. Carries only what route middleware needs
 * (userId + role) - never the password hash or other sensitive fields.
 */
export function signAccessToken(user) {
    return jwt.sign(
        { sub: user.id, role: user.role },
        process.env.JWT_ACCESS_SECRET,
        { expiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "15m" }
    );
}

export function verifyAccessToken(token) {
    return jwt.verify(token, process.env.JWT_ACCESS_SECRET);
}
