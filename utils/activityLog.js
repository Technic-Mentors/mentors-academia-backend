import pool from "../db/pool.js";

/**
 * Audit trail for admin actions (approve/reject/publish/...), since there's
 * no DB-level FK/cascade to lean on for accountability (PROJECT_PLAN.md §11/§13).
 * Never throws - logging failure should not break the action it's recording.
 */
export async function logActivity({ userId, action, entityType, entityId, metadata, req }) {
    try {
        await pool.execute(
            `INSERT INTO activity_logs (user_id, action, entity_type, entity_id, metadata, ip_address)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                userId || null,
                action,
                entityType,
                entityId || null,
                metadata ? JSON.stringify(metadata) : null,
                req?.ip || null
            ]
        );
    } catch (error) {
        console.error("Failed to write activity log:", error.message);
    }
}
