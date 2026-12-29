import asyncHandler from "../../middleware/asyncHandler.js";
import pool from "../../db/pool.js";
import { dateRangeConditions } from "../../utils/dateRangeFilter.js";

/**
 * Turns a raw activity_logs row into one readable sentence for the admin
 * dashboard's "Recent Activity" feed. actorName is the user who performed
 * the action, joined in from the users table - null for actions with no
 * signed-in actor (e.g. a public contact form submission).
 */
const ACTION_MESSAGES = {
    "category.create": (actorName) => `${actorName || "An admin"} added a new category`,
    "category.update": (actorName) => `${actorName || "An admin"} updated a category`,
    "category.delete": (actorName) => `${actorName || "An admin"} deleted a category`,
    "course.submit_review": () => "Course review submitted",
    "course.publish": (actorName) => `${actorName || "An admin"} published a course`,
    "course.reject": (actorName) => `${actorName || "An admin"} sent a course back for changes`,
    "course.restore": (actorName) => `${actorName || "An admin"} restored a course`,
    "enrollment.approve": (actorName) => `${actorName || "An admin"} approved a student's enrollment`,
    "enrollment.reject": (actorName) => `${actorName || "An admin"} declined a student's enrollment`,
    "instructor.apply": (actorName) => `New instructor application received from ${actorName || "a user"}`,
    "instructor.approve": (actorName) => `${actorName || "An admin"} approved an instructor application`,
    "instructor.reject": (actorName) => `${actorName || "An admin"} declined an instructor application`,
    "contact.create": () => "Contact message received from a user",
    "payment.approve": (actorName) => `${actorName || "An admin"} approved a student's payment`,
    "payment.reject": (actorName) => `${actorName || "An admin"} declined a student's payment`
};

/**
 * Broad grouping for the Recent Activity feed's filter dropdown - derived
 * from the action's prefix so a new "foo.bar" action auto-falls under "Foo"
 * without needing a new entry here.
 */
function categoryFor(action) {
    const prefix = action.split(".")[0];
    const labels = {
        category: "Categories",
        course: "Courses",
        enrollment: "Enrollments",
        instructor: "Instructors",
        contact: "Messages",
        payment: "Payments"
    };
    return labels[prefix] || "Other";
}

/**
 * Live, verifiable platform counts for the homepage trust strip - computed
 * from real rows, never hard-coded, per the request not to publish invented stats.
 */
export const getStats = asyncHandler(async (req, res) => {
    const [[courses], [instructors], [students], [categories]] = await Promise.all([
        pool.execute("SELECT COUNT(*) AS total FROM courses WHERE status = 'published' AND deleted_at IS NULL"),
        pool.execute("SELECT COUNT(*) AS total FROM instructor_profiles WHERE status = 'approved'"),
        pool.execute(
            "SELECT COUNT(DISTINCT student_id) AS total FROM enrollments WHERE status IN ('approved','completed')"
        ),
        pool.execute("SELECT COUNT(*) AS total FROM categories")
    ]);

    res.json({
        success: true,
        data: {
            publishedCourses: courses[0].total,
            approvedInstructors: instructors[0].total,
            enrolledStudents: students[0].total,
            categories: categories[0].total
        }
    });
});

/**
 * The most recent admin-relevant events, for the dashboard's "Recent
 * Activity" feed - real rows from activity_logs, never invented.
 */
export const getRecentActivity = asyncHandler(async (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 10, 50);
    const [rows] = await pool.execute(
        `SELECT al.id, al.action, al.created_at, u.name AS actor_name
         FROM activity_logs al
         LEFT JOIN users u ON u.id = al.user_id
         ORDER BY al.created_at DESC
         LIMIT ?`,
        [limit]
    );

    const data = rows.map((row) => ({
        id: row.id,
        message: (ACTION_MESSAGES[row.action] || (() => row.action.replace(/[._]/g, " ")))(row.actor_name),
        category: categoryFor(row.action),
        created_at: row.created_at
    }));

    res.json({ success: true, data });
});

/**
 * Admin-only trend data for the Overview page's charts - real aggregations
 * over existing tables, nothing pre-computed/stored. No ORM/chart library on
 * either side of this - the frontend renders these flat arrays with a
 * hand-rolled inline-SVG chart component.
 */
/**
 * Both trend charts and the "top courses" ranking are scoped to the
 * requested date range (defaulting to the last 30 days, unchanged from
 * before date filtering existed, when no range is given) - the course
 * status breakdown is deliberately NOT date-filtered, since course.status
 * is a current snapshot with no time dimension to filter by.
 */
export const getAnalyticsTrends = asyncHandler(async (req, res) => {
    const hasRange = Boolean(req.query.dateFrom || req.query.dateTo);
    const rangeOrDefault = (column) =>
        hasRange
            ? dateRangeConditions(req.query, column)
            : { clauses: [`${column} >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)`], params: [] };

    const bareRange = rangeOrDefault("created_at");
    const aliasedRange = rangeOrDefault("e.created_at");

    const [enrollmentTrend, revenueTrend, statusBreakdown, topCourses] = await Promise.all([
        pool.execute(
            `SELECT DATE(created_at) AS day, COUNT(*) AS count
             FROM enrollments
             WHERE ${bareRange.clauses.join(" AND ")}
             GROUP BY DATE(created_at)
             ORDER BY day`,
            bareRange.params
        ),
        pool.execute(
            `SELECT DATE(e.created_at) AS day, COALESCE(SUM(c.price), 0) AS revenue
             FROM enrollments e
             JOIN courses c ON c.id = e.course_id
             WHERE e.payment_status = 'approved' AND ${aliasedRange.clauses.join(" AND ")}
             GROUP BY DATE(e.created_at)
             ORDER BY day`,
            aliasedRange.params
        ),
        pool.execute(
            `SELECT status, COUNT(*) AS count FROM courses WHERE deleted_at IS NULL GROUP BY status`
        ),
        pool.execute(
            `SELECT c.id, c.title,
                    (SELECT COUNT(*) FROM enrollments e WHERE e.course_id = c.id AND e.status IN ('approved','completed')
                        AND ${aliasedRange.clauses.join(" AND ")}) AS student_count
             FROM courses c
             WHERE c.deleted_at IS NULL AND c.status = 'published'
             ORDER BY student_count DESC
             LIMIT 5`,
            aliasedRange.params
        )
    ]);

    res.json({
        success: true,
        data: {
            enrollmentTrend: enrollmentTrend[0],
            revenueTrend: revenueTrend[0],
            statusBreakdown: statusBreakdown[0],
            topCourses: topCourses[0]
        }
    });
});
