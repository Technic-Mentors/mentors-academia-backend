import pool from "../../db/pool.js";

// FAQs are a small, fixed list meant to render fully in an accordion -
// not paginated, same reasoning as the categories list (PROJECT_PLAN.md §15.1 scope note).
export async function listFaqs() {
    const [rows] = await pool.execute("SELECT * FROM faqs ORDER BY position ASC, id ASC");
    return rows;
}

export async function countFaqs() {
    const [rows] = await pool.execute("SELECT COUNT(*) AS total FROM faqs");
    return rows[0].total;
}

export async function createFaq({ question, answer, category, position }) {
    const [result] = await pool.execute(
        "INSERT INTO faqs (question, answer, category, position) VALUES (?, ?, ?, ?)",
        [question, answer, category || null, position || 0]
    );
    return result.insertId;
}
