import pool from "../../db/pool.js";
import { dateRangeConditions } from "../../utils/dateRangeFilter.js";

export async function findProfileByUserId(userId) {
    const [rows] = await pool.execute(
        "SELECT * FROM instructor_profiles WHERE user_id = ? LIMIT 1",
        [userId]
    );
    return rows[0] || null;
}

export async function findProfileById(id) {
    const [rows] = await pool.execute("SELECT * FROM instructor_profiles WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function findProfileWithApplicant(id) {
    const [rows] = await pool.execute(
        `SELECT ip.*, u.name AS applicant_name, u.email AS applicant_email, u.avatar_url AS applicant_avatar_url
         FROM instructor_profiles ip
         JOIN users u ON u.id = ip.user_id
         WHERE ip.id = ?
         LIMIT 1`,
        [id]
    );
    return rows[0] || null;
}

export async function createProfile({ userId, qualification, experience, expertise, bio, resumeUrl, socials }) {
    const [result] = await pool.execute(
        `INSERT INTO instructor_profiles
            (user_id, qualification, experience, expertise, bio, resume_url, socials)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
            userId,
            qualification || null,
            experience || null,
            expertise || null,
            bio || null,
            resumeUrl || null,
            socials ? JSON.stringify(socials) : null
        ]
    );
    return findProfileById(result.insertId);
}

export async function listProfiles({ limit, offset, status, dateFrom, dateTo }) {
    const where = [];
    const params = [];

    if (status) {
        where.push("ip.status = ?");
        params.push(status);
    }
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "ip.created_at");
    where.push(...dateRange.clauses);
    params.push(...dateRange.params);
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [rows] = await pool.execute(
        `SELECT ip.*, u.name AS applicant_name, u.email AS applicant_email, u.avatar_url AS applicant_avatar_url
         FROM instructor_profiles ip
         JOIN users u ON u.id = ip.user_id
         ${whereSql}
         ORDER BY ip.created_at DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );

    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total FROM instructor_profiles ip ${whereSql}`,
        params
    );

    return { rows, total: countRows[0].total };
}

export async function setProfileStatus(id, { status, reviewedBy, rejectionReason }) {
    await pool.execute(
        `UPDATE instructor_profiles
         SET status = ?, reviewed_by = ?, reviewed_at = NOW(), rejection_reason = ?
         WHERE id = ?`,
        [status, reviewedBy, rejectionReason || null, id]
    );
    return findProfileById(id);
}

export async function promoteUserToInstructor(userId) {
    await pool.execute("UPDATE users SET role = 'instructor' WHERE id = ?", [userId]);
}

/**
 * Public homepage/about listing - only instructors who are both approved AND
 * actually have at least one published course, so "featured" means genuinely
 * teaching right now, not just an approved-but-inactive application.
 */
export async function listFeaturedInstructors(limit) {
    const [rows] = await pool.execute(
        `SELECT ip.id, ip.expertise, ip.bio, u.id AS user_id, u.name, u.avatar_url,
                COUNT(c.id) AS course_count
         FROM instructor_profiles ip
         JOIN users u ON u.id = ip.user_id
         JOIN courses c ON c.instructor_id = u.id AND c.status = 'published' AND c.deleted_at IS NULL
         WHERE ip.status = 'approved'
         GROUP BY ip.id, ip.expertise, ip.bio, u.id, u.name, u.avatar_url
         ORDER BY course_count DESC, ip.created_at ASC
         LIMIT ?`,
        [limit]
    );
    return rows;
}
