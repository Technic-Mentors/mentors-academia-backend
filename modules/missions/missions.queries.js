import pool from "../../db/pool.js";

export async function listCustomMissions() {
    const [rows] = await pool.execute("SELECT * FROM custom_missions ORDER BY created_at DESC");
    return rows;
}

export async function listActiveCustomMissions() {
    const [rows] = await pool.execute("SELECT * FROM custom_missions WHERE is_active = 1");
    return rows;
}

export async function findCustomMissionById(id) {
    const [rows] = await pool.execute("SELECT * FROM custom_missions WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function createCustomMission({ title, description, metric, period, goal, points, createdBy }) {
    const [result] = await pool.execute(
        `INSERT INTO custom_missions (title, description, metric, period, goal, points, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [title, description, metric, period, goal, points, createdBy]
    );
    return findCustomMissionById(result.insertId);
}

export async function updateCustomMission(id, fields) {
    const columns = [];
    const params = [];
    for (const [key, value] of Object.entries(fields)) {
        columns.push(`${key} = ?`);
        params.push(value);
    }
    if (columns.length === 0) return findCustomMissionById(id);
    params.push(id);
    await pool.execute(`UPDATE custom_missions SET ${columns.join(", ")} WHERE id = ?`, params);
    return findCustomMissionById(id);
}

export async function deleteCustomMission(id) {
    await pool.execute("DELETE FROM custom_missions WHERE id = ?", [id]);
}
