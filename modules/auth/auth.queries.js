import pool from "../../db/pool.js";

const USER_SAFE_COLUMNS =
    "id, name, email, phone, role, status, avatar_url, email_verified_at, created_at";

// Every function here is hand-written, parameterized SQL - no ORM (PROJECT_PLAN.md §5/§13).

export async function findUserByEmail(email) {
    const [rows] = await pool.execute("SELECT * FROM users WHERE email = ? LIMIT 1", [email]);
    return rows[0] || null;
}

export async function findUserById(id) {
    const [rows] = await pool.execute(`SELECT ${USER_SAFE_COLUMNS} FROM users WHERE id = ? LIMIT 1`, [id]);
    return rows[0] || null;
}

export async function findUserPasswordById(id) {
    const [rows] = await pool.execute("SELECT id, password_hash FROM users WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function findUserByPhone(phone) {
    if (!phone) return null;
    const [rows] = await pool.execute("SELECT id FROM users WHERE phone = ? LIMIT 1", [phone]);
    return rows[0] || null;
}

export async function createUser({ name, email, phone, passwordHash, role }) {
    const [result] = await pool.execute(
        `INSERT INTO users (name, email, phone, password_hash, role)
         VALUES (?, ?, ?, ?, ?)`,
        [name, email, phone || null, passwordHash, role]
    );
    return findUserById(result.insertId);
}

export async function updateUserPassword(userId, passwordHash) {
    await pool.execute("UPDATE users SET password_hash = ? WHERE id = ?", [passwordHash, userId]);
}

export async function markEmailVerified(userId) {
    await pool.execute("UPDATE users SET email_verified_at = NOW() WHERE id = ?", [userId]);
}

// --- refresh tokens ---

export async function createRefreshToken({ userId, tokenHash, userAgent, ipAddress, expiresAt }) {
    await pool.execute(
        `INSERT INTO refresh_tokens (user_id, token_hash, user_agent, ip_address, expires_at)
         VALUES (?, ?, ?, ?, ?)`,
        [userId, tokenHash, userAgent || null, ipAddress || null, expiresAt]
    );
}

export async function findActiveRefreshToken(tokenHash) {
    const [rows] = await pool.execute(
        `SELECT * FROM refresh_tokens
         WHERE token_hash = ? AND revoked_at IS NULL AND expires_at > NOW()
         LIMIT 1`,
        [tokenHash]
    );
    return rows[0] || null;
}

export async function revokeRefreshTokenByHash(tokenHash) {
    await pool.execute("UPDATE refresh_tokens SET revoked_at = NOW() WHERE token_hash = ?", [tokenHash]);
}

export async function revokeAllRefreshTokensForUser(userId) {
    await pool.execute(
        "UPDATE refresh_tokens SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL",
        [userId]
    );
}

// --- email verification ---

export async function createEmailVerification({ userId, tokenHash, expiresAt }) {
    await pool.execute(
        `INSERT INTO email_verifications (user_id, token_hash, expires_at)
         VALUES (?, ?, ?)`,
        [userId, tokenHash, expiresAt]
    );
}

export async function findActiveEmailVerification(tokenHash) {
    const [rows] = await pool.execute(
        `SELECT * FROM email_verifications
         WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > NOW()
         LIMIT 1`,
        [tokenHash]
    );
    return rows[0] || null;
}

export async function consumeEmailVerification(id) {
    await pool.execute("UPDATE email_verifications SET consumed_at = NOW() WHERE id = ?", [id]);
}

// --- password reset ---

export async function createPasswordReset({ userId, tokenHash, expiresAt }) {
    await pool.execute(
        `INSERT INTO password_resets (user_id, token_hash, expires_at)
         VALUES (?, ?, ?)`,
        [userId, tokenHash, expiresAt]
    );
}

export async function findActivePasswordReset(tokenHash) {
    const [rows] = await pool.execute(
        `SELECT * FROM password_resets
         WHERE token_hash = ? AND consumed_at IS NULL AND expires_at > NOW()
         LIMIT 1`,
        [tokenHash]
    );
    return rows[0] || null;
}

export async function consumePasswordReset(id) {
    await pool.execute("UPDATE password_resets SET consumed_at = NOW() WHERE id = ?", [id]);
}
