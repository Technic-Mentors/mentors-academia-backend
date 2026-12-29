import pool from "../../db/pool.js";
import { dateRangeConditions } from "../../utils/dateRangeFilter.js";

const SAFE_COLUMNS =
    "id, name, email, phone, role, status, avatar_url, email_verified_at, created_at";

/**
 * The one place that turns a raw `users` row into the shape ever exposed to
 * a client. Every endpoint that returns a user - signin/signup/refresh
 * (auth.service.js) and /users/me (this module) - goes through this, so the
 * frontend's AuthContext always holds the same shape no matter which call set it.
 */
export function toSafeUser(row) {
    if (!row) return null;
    return {
        id: row.id,
        name: row.name,
        email: row.email,
        phone: row.phone,
        role: row.role,
        status: row.status,
        avatarUrl: row.avatar_url,
        emailVerified: Boolean(row.email_verified_at),
        createdAt: row.created_at
    };
}

export async function findSafeUserById(id) {
    const [rows] = await pool.execute(`SELECT ${SAFE_COLUMNS} FROM users WHERE id = ? LIMIT 1`, [id]);
    return toSafeUser(rows[0]);
}

export async function updateUser(id, fields) {
    const columns = [];
    const params = [];
    for (const [key, value] of Object.entries(fields)) {
        columns.push(`${key} = ?`);
        params.push(value);
    }
    if (columns.length === 0) return findSafeUserById(id);
    params.push(id);
    await pool.execute(`UPDATE users SET ${columns.join(", ")} WHERE id = ?`, params);
    return findSafeUserById(id);
}

export async function listAdminIds() {
    const [rows] = await pool.execute("SELECT id FROM users WHERE role IN ('admin','super_admin')");
    return rows.map((row) => row.id);
}

export async function countByRole(role) {
    const [rows] = await pool.execute("SELECT COUNT(*) AS total FROM users WHERE role = ?", [role]);
    return rows[0].total;
}

export async function deleteUser(id) {
    await pool.execute("DELETE FROM users WHERE id = ?", [id]);
}

/**
 * Paginated user list for the admin dashboard - follows the backend pagination
 * contract in PROJECT_PLAN.md §15.1 (separate COUNT query, LIMIT/OFFSET, no
 * full-collection fetch).
 */
export async function listUsers({ limit, offset, search, role, dateFrom, dateTo }) {
    const where = [];
    const params = [];

    if (search) {
        where.push("(name LIKE ? OR email LIKE ?)");
        params.push(`%${search}%`, `%${search}%`);
    }
    if (role) {
        where.push("role = ?");
        params.push(role);
    }
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "created_at");
    where.push(...dateRange.clauses);
    params.push(...dateRange.params);

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [rows] = await pool.execute(
        `SELECT ${SAFE_COLUMNS} FROM users ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );

    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total FROM users ${whereSql}`,
        params
    );

    return { rows: rows.map(toSafeUser), total: countRows[0].total };
}
