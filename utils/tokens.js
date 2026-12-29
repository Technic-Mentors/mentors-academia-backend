import crypto from "crypto";

/**
 * Generates a high-entropy opaque token (for refresh tokens, email verification,
 * and password reset) plus its hash, which is the only thing ever stored in MySQL.
 * The raw token is what goes in the cookie/email link and is never persisted.
 */
export function generateToken() {
    const raw = crypto.randomBytes(48).toString("hex");
    return { raw, hash: hashToken(raw) };
}

export function hashToken(raw, secret = "") {
    return crypto.createHmac("sha256", secret || "static-hmac-key").update(raw).digest("hex");
}

/**
 * Parses simple duration strings like "15m", "7d", "1h" into milliseconds.
 * Covers only what this project's env vars use - not a general-purpose parser.
 */
export function parseDurationMs(value, fallbackMs) {
    const match = /^(\d+)\s*(ms|s|m|h|d)$/.exec(String(value || "").trim());
    if (!match) return fallbackMs;

    const amount = Number(match[1]);
    const unit = match[2];
    const unitMs = { ms: 1, s: 1000, m: 60000, h: 3600000, d: 86400000 }[unit];

    return amount * unitMs;
}

export function futureDate(ms) {
    return new Date(Date.now() + ms);
}
