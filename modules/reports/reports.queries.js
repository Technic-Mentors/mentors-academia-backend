import pool from "../../db/pool.js";
import { dateRangeConditions } from "../../utils/dateRangeFilter.js";

// limit/offset are optional on every function below - omitted entirely (CSV
// export) means "every matching row"; passed (the on-page paginated table)
// means a real LIMIT/OFFSET, with a COUNT(*) run alongside for the total.
const maybeLimit = (limit, offset) => (limit != null ? `LIMIT ${Number(limit)} OFFSET ${Number(offset) || 0}` : "");

// Stats cards for each report - scoped to the same date range as the table,
// but deliberately ignoring the table's own secondary filters (status,
// rating, etc.) so the breakdown stays meaningful no matter which slice of
// rows the admin is currently viewing on the page.

export async function getEnrollmentStats({ dateFrom, dateTo } = {}) {
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "e.created_at");
    const whereSql = dateRange.clauses.length ? `WHERE ${dateRange.clauses.join(" AND ")}` : "";
    const [rows] = await pool.execute(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM(e.status = 'approved'), 0) AS approved,
                COALESCE(SUM(e.status = 'pending'), 0) AS pending,
                COALESCE(SUM(e.status = 'completed'), 0) AS completed
         FROM enrollments e
         ${whereSql}`,
        dateRange.params
    );
    return rows[0];
}

export async function getCoursePerformanceStats({ dateFrom, dateTo } = {}) {
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "c.created_at");
    const where = ["c.deleted_at IS NULL", ...dateRange.clauses];
    const whereSql = `WHERE ${where.join(" AND ")}`;
    const [rows] = await pool.execute(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM(c.status = 'published'), 0) AS published,
                COALESCE(SUM((SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status IN ('approved','completed'))), 0) AS total_students,
                COALESCE(AVG((SELECT AVG(rating) FROM reviews r WHERE r.course_id = c.id)), 0) AS avg_rating
         FROM courses c
         ${whereSql}`,
        dateRange.params
    );
    return rows[0];
}

export async function getStudentStats({ dateFrom, dateTo } = {}) {
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "u.created_at");
    const where = ["u.role = 'student'", ...dateRange.clauses];
    const whereSql = `WHERE ${where.join(" AND ")}`;
    const [rows] = await pool.execute(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM((SELECT COUNT(*) FROM enrollments e WHERE e.student_id = u.id)), 0) AS total_enrollments,
                COALESCE(SUM((SELECT COUNT(*) FROM enrollments e WHERE e.student_id = u.id AND e.status = 'completed')), 0) AS completed_courses,
                COALESCE(SUM((SELECT COUNT(*) FROM certificates ce WHERE ce.student_id = u.id)), 0) AS certificates_earned
         FROM users u
         ${whereSql}`,
        dateRange.params
    );
    return rows[0];
}

export async function getInstructorStats({ dateFrom, dateTo } = {}) {
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "u.created_at");
    const where = ["u.role = 'instructor'", ...dateRange.clauses];
    const whereSql = `WHERE ${where.join(" AND ")}`;
    const [rows] = await pool.execute(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM((SELECT COUNT(*) FROM courses c WHERE c.instructor_id = u.id AND c.deleted_at IS NULL)), 0) AS total_courses,
                COALESCE(SUM((SELECT COUNT(*) FROM enrollments e JOIN courses c ON c.id = e.course_id
                              WHERE c.instructor_id = u.id AND e.status IN ('approved','completed'))), 0) AS total_students,
                COALESCE(SUM((SELECT COALESCE(SUM(c.price), 0) FROM enrollments e JOIN courses c ON c.id = e.course_id
                              WHERE c.instructor_id = u.id AND e.payment_status = 'approved' AND e.status IN ('approved','completed'))), 0) AS total_revenue
         FROM users u
         ${whereSql}`,
        dateRange.params
    );
    return rows[0];
}

export async function listAllEnrollments({ dateFrom, dateTo, status, limit, offset } = {}) {
    const where = [];
    const params = [];
    if (status) {
        where.push("e.status = ?");
        params.push(status);
    }
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "e.created_at");
    where.push(...dateRange.clauses);
    params.push(...dateRange.params);
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [rows] = await pool.execute(
        `SELECT e.id, u.name AS student_name, u.email AS student_email, c.title AS course_title,
                e.status, e.payment_status, e.enrolled_at, e.created_at
         FROM enrollments e
         JOIN users u ON u.id = e.student_id
         JOIN courses c ON c.id = e.course_id
         ${whereSql}
         ORDER BY e.created_at DESC
         ${maybeLimit(limit, offset)}`,
        params
    );
    if (limit == null) return rows;

    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total FROM enrollments e JOIN users u ON u.id = e.student_id JOIN courses c ON c.id = e.course_id ${whereSql}`,
        params
    );
    return { rows, total: countRows[0].total };
}

export async function listCoursePerformance({ dateFrom, dateTo, limit, offset } = {}) {
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "c.created_at");
    const where = ["c.deleted_at IS NULL", ...dateRange.clauses];
    const whereSql = `WHERE ${where.join(" AND ")}`;

    const [rows] = await pool.execute(
        `SELECT c.id, c.title, cat.name AS category_name, u.name AS instructor_name, c.status, c.price, c.created_at,
                (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status IN ('approved','completed')) AS student_count,
                (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status = 'completed') AS completed_count,
                (SELECT COALESCE(AVG(rating), 0) FROM reviews r WHERE r.course_id = c.id) AS avg_rating
         FROM courses c
         JOIN categories cat ON cat.id = c.category_id
         JOIN users u ON u.id = c.instructor_id
         ${whereSql}
         ORDER BY student_count DESC
         ${maybeLimit(limit, offset)}`,
        dateRange.params
    );
    if (limit == null) return rows;

    const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM courses c ${whereSql}`, dateRange.params);
    return { rows, total: countRows[0].total };
}

export async function listStudentReport({ dateFrom, dateTo, limit, offset } = {}) {
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "u.created_at");
    const where = ["u.role = 'student'", ...dateRange.clauses];
    const whereSql = `WHERE ${where.join(" AND ")}`;

    const [rows] = await pool.execute(
        `SELECT u.id, u.name, u.email, u.created_at AS joined_at,
                (SELECT COUNT(*) FROM enrollments e WHERE e.student_id = u.id) AS total_enrollments,
                (SELECT COUNT(*) FROM enrollments e WHERE e.student_id = u.id AND e.status = 'completed') AS completed_courses,
                (SELECT COUNT(*) FROM certificates ce WHERE ce.student_id = u.id) AS certificates_earned
         FROM users u
         ${whereSql}
         ORDER BY u.created_at DESC
         ${maybeLimit(limit, offset)}`,
        dateRange.params
    );
    if (limit == null) return rows;

    const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM users u ${whereSql}`, dateRange.params);
    return { rows, total: countRows[0].total };
}

export async function listInstructorReport({ dateFrom, dateTo, limit, offset } = {}) {
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "u.created_at");
    const where = ["u.role = 'instructor'", ...dateRange.clauses];
    const whereSql = `WHERE ${where.join(" AND ")}`;

    const [rows] = await pool.execute(
        `SELECT u.id, u.name, u.email, u.created_at AS joined_at,
                (SELECT COUNT(*) FROM courses c WHERE c.instructor_id = u.id AND c.deleted_at IS NULL) AS total_courses,
                (SELECT COUNT(*) FROM courses c WHERE c.instructor_id = u.id AND c.status = 'published') AS published_courses,
                (SELECT COUNT(*) FROM enrollments e JOIN courses c ON c.id = e.course_id
                 WHERE c.instructor_id = u.id AND e.status IN ('approved','completed')) AS total_students,
                (SELECT COALESCE(SUM(c.price), 0) FROM enrollments e JOIN courses c ON c.id = e.course_id
                 WHERE c.instructor_id = u.id AND e.payment_status = 'approved' AND e.status IN ('approved','completed')) AS total_revenue
         FROM users u
         ${whereSql}
         ORDER BY u.created_at DESC
         ${maybeLimit(limit, offset)}`,
        dateRange.params
    );
    if (limit == null) return rows;

    const [countRows] = await pool.execute(`SELECT COUNT(*) AS total FROM users u ${whereSql}`, dateRange.params);
    return { rows, total: countRows[0].total };
}
