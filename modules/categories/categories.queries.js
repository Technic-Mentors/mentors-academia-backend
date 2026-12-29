import pool from "../../db/pool.js";

export async function listCategories() {
    const [rows] = await pool.execute(
        `SELECT c.*,
                (SELECT COUNT(*) FROM courses co WHERE co.category_id = c.id AND co.deleted_at IS NULL) AS course_count
         FROM categories c
         ORDER BY c.name ASC`
    );
    return rows;
}

export async function findCategoryById(id) {
    const [rows] = await pool.execute("SELECT * FROM categories WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function findCategoryByName(name) {
    const [rows] = await pool.execute("SELECT id FROM categories WHERE name = ? LIMIT 1", [name]);
    return rows[0] || null;
}

export async function findCategoryBySlug(slug) {
    const [rows] = await pool.execute("SELECT id FROM categories WHERE slug = ? LIMIT 1", [slug]);
    return rows[0] || null;
}

export async function createCategory({ name, slug, description, imageUrl }) {
    const [result] = await pool.execute(
        "INSERT INTO categories (name, slug, description, image_url) VALUES (?, ?, ?, ?)",
        [name, slug, description || null, imageUrl || null]
    );
    return findCategoryById(result.insertId);
}

export async function updateCategory(id, fields) {
    const columns = [];
    const params = [];

    for (const [key, value] of Object.entries(fields)) {
        columns.push(`${key} = ?`);
        params.push(value);
    }
    if (columns.length === 0) return findCategoryById(id);

    params.push(id);
    await pool.execute(`UPDATE categories SET ${columns.join(", ")} WHERE id = ?`, params);
    return findCategoryById(id);
}

export async function deleteCategory(id) {
    const [result] = await pool.execute("DELETE FROM categories WHERE id = ?", [id]);
    return result.affectedRows > 0;
}

export async function countCoursesInCategory(id) {
    const [rows] = await pool.execute(
        "SELECT COUNT(*) AS total FROM courses WHERE category_id = ? AND deleted_at IS NULL",
        [id]
    );
    return rows[0].total;
}
