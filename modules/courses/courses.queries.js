import pool from "../../db/pool.js";
import { dateRangeConditions } from "../../utils/dateRangeFilter.js";

// mysql2 already parses MySQL JSON columns into JS values - this only
// normalizes null to an empty array, it never re-parses a string.
function asArray(value) {
    if (Array.isArray(value)) return value;
    if (typeof value === "string") return JSON.parse(value);
    return [];
}

function parseCourseRow(row) {
    if (!row) return row;
    return {
        ...row,
        outcomes: asArray(row.outcomes),
        prerequisites: asArray(row.prerequisites),
        target_audience: asArray(row.target_audience)
    };
}

export async function findCourseById(id) {
    const [rows] = await pool.execute("SELECT * FROM courses WHERE id = ? AND deleted_at IS NULL LIMIT 1", [id]);
    return parseCourseRow(rows[0]);
}

export async function findCourseBySlug(slug) {
    const [rows] = await pool.execute(
        `SELECT c.*,
                (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status IN ('approved','completed')) AS student_count
         FROM courses c WHERE c.slug = ? AND c.deleted_at IS NULL LIMIT 1`,
        [slug]
    );
    return parseCourseRow(rows[0]);
}

export async function slugExists(slug) {
    const [rows] = await pool.execute("SELECT id FROM courses WHERE slug = ? LIMIT 1", [slug]);
    return rows.length > 0;
}

export async function createCourse({
    title, slug, instructorId, categoryId, level, durationText, durationHours, description,
    outcomes, prerequisites, targetAudience, thumbnailUrl, requiresEnrollmentApproval, capacity, price
}) {
    const [result] = await pool.execute(
        `INSERT INTO courses
            (title, slug, instructor_id, category_id, level, duration_text, duration_hours, description,
             outcomes, prerequisites, target_audience, thumbnail_url, requires_enrollment_approval, capacity, price)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            title, slug, instructorId, categoryId, level, durationText || null, durationHours || null, description || null,
            JSON.stringify(outcomes || []),
            JSON.stringify(prerequisites || []),
            JSON.stringify(targetAudience || []),
            thumbnailUrl || null,
            requiresEnrollmentApproval ? 1 : 0,
            capacity || null,
            price || null
        ]
    );
    return findCourseById(result.insertId);
}

export async function updateCourse(id, fields) {
    const columns = [];
    const params = [];
    const jsonFields = { outcomes: true, prerequisites: true, target_audience: true };

    for (const [key, value] of Object.entries(fields)) {
        columns.push(`${key} = ?`);
        params.push(jsonFields[key] ? JSON.stringify(value) : value);
    }
    if (columns.length === 0) return findCourseById(id);

    params.push(id);
    await pool.execute(`UPDATE courses SET ${columns.join(", ")} WHERE id = ?`, params);
    return findCourseById(id);
}

export async function setCourseStatus(id, { status, rejectionReason = null }) {
    await pool.execute(
        "UPDATE courses SET status = ?, rejection_reason = ? WHERE id = ?",
        [status, rejectionReason, id]
    );
    return findCourseById(id);
}

/**
 * Public catalogue listing - always restricted to published courses,
 * with search/filter/sort and the standard page/limit pagination (PROJECT_PLAN.md §15.1).
 */
export async function listPublishedCourses({ limit, offset, search, categoryId, level, sort, order }) {
    const where = ["c.status = 'published'", "c.deleted_at IS NULL"];
    const params = [];

    if (search) {
        where.push("c.title LIKE ?");
        params.push(`%${search}%`);
    }
    if (categoryId) {
        where.push("c.category_id = ?");
        params.push(categoryId);
    }
    if (level) {
        where.push("c.level = ?");
        params.push(level);
    }

    const whereSql = `WHERE ${where.join(" AND ")}`;
    const allowedSortColumns = { created_at: "c.created_at", title: "c.title" };
    const sortColumn = allowedSortColumns[sort] || "c.created_at";
    const sortOrder = order === "asc" ? "ASC" : "DESC";

    const [rows] = await pool.execute(
        `SELECT c.*, cat.name AS category_name, u.name AS instructor_name
         FROM courses c
         JOIN categories cat ON cat.id = c.category_id
         JOIN users u ON u.id = c.instructor_id
         ${whereSql}
         ORDER BY ${sortColumn} ${sortOrder}
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );

    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total FROM courses c ${whereSql}`,
        params
    );

    return { rows: rows.map(parseCourseRow), total: countRows[0].total };
}

export async function listCoursesByInstructor({ instructorId, limit, offset, status, search, dateFrom, dateTo }) {
    const where = ["c.instructor_id = ?", "c.deleted_at IS NULL"];
    const params = [instructorId];

    if (status) {
        where.push("c.status = ?");
        params.push(status);
    }
    if (search) {
        where.push("c.title LIKE ?");
        params.push(`%${search}%`);
    }
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "c.created_at");
    where.push(...dateRange.clauses);
    params.push(...dateRange.params);
    const whereSql = `WHERE ${where.join(" AND ")}`;

    const [rows] = await pool.execute(
        `SELECT c.*, cat.name AS category_name,
                (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status IN ('approved','completed')) AS student_count
         FROM courses c
         JOIN categories cat ON cat.id = c.category_id
         ${whereSql}
         ORDER BY c.created_at DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );

    const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM courses c ${whereSql}`, params);

    return { rows: rows.map(parseCourseRow), total: countRows[0].total };
}

export async function getInstructorCourseStats(instructorId) {
    const [rows] = await pool.execute(
        `SELECT
            COUNT(*) AS total,
            SUM(c.status = 'published') AS published,
            SUM(c.status = 'pending_review') AS pending_review,
            SUM(c.status = 'draft') AS draft,
            (SELECT COUNT(*) FROM enrollments e
             JOIN courses c2 ON c2.id = e.course_id
             WHERE c2.instructor_id = ? AND c2.deleted_at IS NULL
               AND e.status IN ('approved','completed')) AS total_students
         FROM courses c
         WHERE c.instructor_id = ? AND c.deleted_at IS NULL`,
        [instructorId, instructorId]
    );
    const row = rows[0];
    return {
        total: Number(row.total) || 0,
        published: Number(row.published) || 0,
        pendingReview: Number(row.pending_review) || 0,
        draft: Number(row.draft) || 0,
        totalStudents: Number(row.total_students) || 0
    };
}

/**
 * Admin-wide course listing across every instructor (unlike listPublishedCourses,
 * status isn't forced - admins need to find pending_review/draft/rejected courses
 * too, in order to run the review queue in PROJECT_PLAN.md §11).
 */
export async function listCoursesForAdmin({ limit, offset, status, search, dateFrom, dateTo }) {
    const where = ["c.deleted_at IS NULL"];
    const params = [];

    if (status) {
        where.push("c.status = ?");
        params.push(status);
    }
    if (search) {
        where.push("c.title LIKE ?");
        params.push(`%${search}%`);
    }
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "c.created_at");
    where.push(...dateRange.clauses);
    params.push(...dateRange.params);
    const whereSql = `WHERE ${where.join(" AND ")}`;

    const [rows] = await pool.execute(
        `SELECT c.*, cat.name AS category_name, u.name AS instructor_name
         FROM courses c
         JOIN categories cat ON cat.id = c.category_id
         JOIN users u ON u.id = c.instructor_id
         ${whereSql}
         ORDER BY c.created_at DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );

    const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM courses c ${whereSql}`, params);

    return { rows: rows.map(parseCourseRow), total: countRows[0].total };
}

// --- curriculum (modules + lessons) ---

export async function listModulesByCourse(courseId) {
    const [rows] = await pool.execute(
        "SELECT * FROM course_modules WHERE course_id = ? ORDER BY position ASC, id ASC",
        [courseId]
    );
    return rows;
}

export async function findModuleById(id) {
    const [rows] = await pool.execute("SELECT * FROM course_modules WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function createModule({ courseId, title, position }) {
    const [result] = await pool.execute(
        "INSERT INTO course_modules (course_id, title, position) VALUES (?, ?, ?)",
        [courseId, title, position || 0]
    );
    return findModuleById(result.insertId);
}

export async function updateModule(id, fields) {
    const columns = [];
    const params = [];
    for (const [key, value] of Object.entries(fields)) {
        columns.push(`${key} = ?`);
        params.push(value);
    }
    if (columns.length === 0) return findModuleById(id);
    params.push(id);
    await pool.execute(`UPDATE course_modules SET ${columns.join(", ")} WHERE id = ?`, params);
    return findModuleById(id);
}

export async function deleteModuleWithLessons(id) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        // No FK/cascade at the DB level - the application does the cascade explicitly
        // inside a transaction (PROJECT_PLAN.md §13).
        await connection.execute("DELETE FROM lessons WHERE module_id = ?", [id]);
        await connection.execute("DELETE FROM course_modules WHERE id = ?", [id]);
        await connection.commit();
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

export async function listLessonsByModule(moduleId) {
    const [rows] = await pool.execute(
        "SELECT * FROM lessons WHERE module_id = ? ORDER BY position ASC, id ASC",
        [moduleId]
    );
    return rows;
}

export async function listLessonsByCourse(courseId) {
    const [rows] = await pool.execute(
        `SELECT l.*, EXISTS(SELECT 1 FROM quizzes q WHERE q.lesson_id = l.id) AS has_quiz,
                EXISTS(SELECT 1 FROM lesson_resources r WHERE r.lesson_id = l.id) AS has_resources
         FROM lessons l
         WHERE l.course_id = ?
         ORDER BY l.module_id ASC, l.position ASC, l.id ASC`,
        [courseId]
    );
    return rows;
}

export async function findLessonById(id) {
    const [rows] = await pool.execute("SELECT * FROM lessons WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function createLesson({ moduleId, courseId, title, description, contentType, videoUrl, durationSeconds, position, isPreview, releaseAt }) {
    const [result] = await pool.execute(
        `INSERT INTO lessons (module_id, course_id, title, description, content_type, video_url, duration_seconds, position, is_preview, release_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [moduleId, courseId, title, description || null, contentType || "video", videoUrl || null, durationSeconds || null, position || 0, isPreview ? 1 : 0, releaseAt || null]
    );
    return findLessonById(result.insertId);
}

export async function updateLesson(id, fields) {
    const columns = [];
    const params = [];
    for (const [key, value] of Object.entries(fields)) {
        columns.push(`${key} = ?`);
        params.push(value);
    }
    if (columns.length === 0) return findLessonById(id);
    params.push(id);
    await pool.execute(`UPDATE lessons SET ${columns.join(", ")} WHERE id = ?`, params);
    return findLessonById(id);
}

export async function deleteLesson(id) {
    await pool.execute("DELETE FROM lessons WHERE id = ?", [id]);
}

export async function setLessonStatus(id, status) {
    await pool.execute("UPDATE lessons SET status = ? WHERE id = ?", [status, id]);
    return findLessonById(id);
}

/**
 * "Students also enrolled in" - other published courses that students who
 * enrolled in this course also enrolled in, ranked by how many students
 * share both, highest first. Simple co-enrollment counting, no ML.
 */
export async function listRecommendedCourses(courseId, limit = 6) {
    const [rows] = await pool.execute(
        `SELECT c.id, c.title, c.slug, c.thumbnail_url, c.level, c.duration_text, c.price,
                c.category_id, cat.name AS category_name, COUNT(*) AS co_enrollment_count
         FROM enrollments e1
         JOIN enrollments e2 ON e2.student_id = e1.student_id AND e2.course_id != e1.course_id
         JOIN courses c ON c.id = e2.course_id
         LEFT JOIN categories cat ON cat.id = c.category_id
         WHERE e1.course_id = ?
           AND e1.status IN ('approved', 'completed')
           AND e2.status IN ('approved', 'completed')
           AND c.status = 'published' AND c.deleted_at IS NULL
         GROUP BY c.id
         ORDER BY co_enrollment_count DESC
         LIMIT ?`,
        [courseId, limit]
    );
    return rows;
}

/**
 * Personalized "recommended for you" rail - based on the categories of
 * courses THIS student has already enrolled in/completed (not just
 * co-enrollment with one specific course), excluding anything they're
 * already enrolled in. Falls back to platform-wide popular courses for a
 * brand-new student with no enrollment history yet (never random).
 */
export async function listRecommendationsForStudent(studentId, limit = 6) {
    const [categoryRows] = await pool.execute(
        `SELECT DISTINCT c.category_id
         FROM enrollments e
         JOIN courses c ON c.id = e.course_id
         WHERE e.student_id = ? AND e.status IN ('approved', 'completed')`,
        [studentId]
    );
    const categoryIds = categoryRows.map((r) => r.category_id);

    if (categoryIds.length > 0) {
        const placeholders = categoryIds.map(() => "?").join(",");
        const [rows] = await pool.execute(
            `SELECT c.id, c.title, c.slug, c.thumbnail_url, c.level, c.duration_text, c.price, c.category_id, cat.name AS category_name,
                    (SELECT COUNT(*) FROM enrollments e2 WHERE e2.course_id = c.id AND e2.status IN ('approved','completed')) AS student_count
             FROM courses c
             LEFT JOIN categories cat ON cat.id = c.category_id
             WHERE c.status = 'published' AND c.deleted_at IS NULL
               AND c.category_id IN (${placeholders})
               AND c.id NOT IN (SELECT course_id FROM enrollments WHERE student_id = ? AND status != 'cancelled')
             ORDER BY student_count DESC
             LIMIT ?`,
            [...categoryIds, studentId, limit]
        );
        if (rows.length > 0) return rows;
    }

    const [fallback] = await pool.execute(
        `SELECT c.id, c.title, c.slug, c.thumbnail_url, c.level, c.duration_text, c.price, c.category_id, cat.name AS category_name,
                (SELECT COUNT(*) FROM enrollments e2 WHERE e2.course_id = c.id AND e2.status IN ('approved','completed')) AS student_count
         FROM courses c
         LEFT JOIN categories cat ON cat.id = c.category_id
         WHERE c.status = 'published' AND c.deleted_at IS NULL
           AND c.id NOT IN (SELECT course_id FROM enrollments WHERE student_id = ? AND status != 'cancelled')
         ORDER BY student_count DESC
         LIMIT ?`,
        [studentId, limit]
    );
    return fallback;
}
