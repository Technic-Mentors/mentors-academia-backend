import asyncHandler from "../../middleware/asyncHandler.js";
import { getPagination, paginatedResponse } from "../../utils/paginate.js";
import { toCsv, sendCsv } from "../../utils/csv.js";
import * as reportsQueries from "./reports.queries.js";
import * as paymentsQueries from "../payments/payments.queries.js";

// A single column spec per report drives both the on-page paginated table
// and the CSV export, so the two can never drift out of sync with each other.
const COLUMNS = {
    enrollments: [
        { key: "student_name", label: "Student" },
        { key: "student_email", label: "Email" },
        { key: "course_title", label: "Course" },
        { key: "status", label: "Status" },
        // Shown in the CSV export (a full data dump), not in the on-page
        // table - the enrollment "Status" column already covers it there.
        { key: "payment_status", label: "Payment Status", csvOnly: true },
        { value: (r) => new Date(r.enrolled_at).toISOString().slice(0, 10), label: "Enrolled At" }
    ],
    revenue: [
        { key: "student_name", label: "Student" },
        { key: "student_email", label: "Email" },
        { key: "course_title", label: "Course" },
        { key: "course_price", label: "Price" },
        { key: "payment_status", label: "Status" },
        { value: (r) => new Date(r.created_at).toISOString().slice(0, 10), label: "Submitted At" }
    ],
    coursePerformance: [
        { key: "title", label: "Course" },
        { key: "category_name", label: "Category" },
        { key: "instructor_name", label: "Instructor" },
        { key: "status", label: "Status" },
        { key: "student_count", label: "Students" },
        { key: "completed_count", label: "Completions" },
        { value: (r) => Number(r.avg_rating).toFixed(1), label: "Avg Rating" },
        { key: "price", label: "Price" }
    ],
    students: [
        { key: "name", label: "Name" },
        { key: "email", label: "Email" },
        { key: "total_enrollments", label: "Total Enrollments" },
        { key: "completed_courses", label: "Completed Courses" },
        { key: "certificates_earned", label: "Certificates Earned" },
        { value: (r) => new Date(r.joined_at).toISOString().slice(0, 10), label: "Joined" }
    ],
    instructors: [
        { key: "name", label: "Name" },
        { key: "email", label: "Email" },
        { key: "total_courses", label: "Total Courses" },
        { key: "published_courses", label: "Published Courses" },
        { key: "total_students", label: "Total Students" },
        { key: "total_revenue", label: "Total Revenue" },
        { value: (r) => new Date(r.joined_at).toISOString().slice(0, 10), label: "Joined" }
    ]
};

function toTableRows(rows, columns) {
    return rows.map((row) => columns.map((column) => (column.value ? column.value(row) : row[column.key])));
}

// The on-page table skips any column marked csvOnly - the CSV export (toCsv,
// called separately with the full, unfiltered column list) always has every
// column regardless.
function sendPaginatedTable(res, { rows, total }, columns, page, limit, stats) {
    const tableColumns = columns.filter((c) => !c.csvOnly);
    const response = paginatedResponse(toTableRows(rows, tableColumns), total, page, limit);
    res.json({ ...response, columns: tableColumns.map((c) => c.label), stats: numberizeStats(stats) });
}

// SUM()/AVG() come back as strings from mysql2 for some column types - coerce
// every stats value to a real number so the frontend can format it directly.
function numberizeStats(stats) {
    if (!stats) return stats;
    return Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, Number(v) || 0]));
}

export const exportEnrollments = asyncHandler(async (req, res) => {
    const rows = await reportsQueries.listAllEnrollments({
        dateFrom: req.query.dateFrom,
        dateTo: req.query.dateTo,
        status: req.query.status
    });
    sendCsv(res, "enrollments-report.csv", toCsv(rows, COLUMNS.enrollments));
});

export const listEnrollments = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const dateFrom = req.query.dateFrom, dateTo = req.query.dateTo;
    const [result, stats] = await Promise.all([
        reportsQueries.listAllEnrollments({ dateFrom, dateTo, status: req.query.status, limit, offset }),
        reportsQueries.getEnrollmentStats({ dateFrom, dateTo })
    ]);
    sendPaginatedTable(res, result, COLUMNS.enrollments, page, limit, stats);
});

export const exportRevenue = asyncHandler(async (req, res) => {
    // Reuses the existing admin payments listing query (payments.queries.js)
    // rather than duplicating its filter/join logic - a very high limit
    // stands in for "no pagination" since this endpoint always wants every
    // matching row, not one page of them.
    const { rows } = await paymentsQueries.listPayments({
        limit: 100000,
        offset: 0,
        status: req.query.status,
        dateFrom: req.query.dateFrom,
        dateTo: req.query.dateTo
    });
    sendCsv(res, "revenue-report.csv", toCsv(rows, COLUMNS.revenue));
});

export const listRevenue = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const dateFrom = req.query.dateFrom, dateTo = req.query.dateTo;
    const [{ rows, total }, stats] = await Promise.all([
        paymentsQueries.listPayments({ limit, offset, status: req.query.status, dateFrom, dateTo }),
        paymentsQueries.getPaymentStats({ dateFrom, dateTo })
    ]);
    sendPaginatedTable(res, { rows, total }, COLUMNS.revenue, page, limit, stats);
});

export const exportCoursePerformance = asyncHandler(async (req, res) => {
    const rows = await reportsQueries.listCoursePerformance({ dateFrom: req.query.dateFrom, dateTo: req.query.dateTo });
    sendCsv(res, "course-performance-report.csv", toCsv(rows, COLUMNS.coursePerformance));
});

export const listCoursePerformance = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const dateFrom = req.query.dateFrom, dateTo = req.query.dateTo;
    const [result, stats] = await Promise.all([
        reportsQueries.listCoursePerformance({ dateFrom, dateTo, limit, offset }),
        reportsQueries.getCoursePerformanceStats({ dateFrom, dateTo })
    ]);
    sendPaginatedTable(res, result, COLUMNS.coursePerformance, page, limit, stats);
});

export const exportStudents = asyncHandler(async (req, res) => {
    const rows = await reportsQueries.listStudentReport({ dateFrom: req.query.dateFrom, dateTo: req.query.dateTo });
    sendCsv(res, "students-report.csv", toCsv(rows, COLUMNS.students));
});

export const listStudents = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const dateFrom = req.query.dateFrom, dateTo = req.query.dateTo;
    const [result, stats] = await Promise.all([
        reportsQueries.listStudentReport({ dateFrom, dateTo, limit, offset }),
        reportsQueries.getStudentStats({ dateFrom, dateTo })
    ]);
    sendPaginatedTable(res, result, COLUMNS.students, page, limit, stats);
});

export const exportInstructors = asyncHandler(async (req, res) => {
    const rows = await reportsQueries.listInstructorReport({ dateFrom: req.query.dateFrom, dateTo: req.query.dateTo });
    sendCsv(res, "instructors-report.csv", toCsv(rows, COLUMNS.instructors));
});

export const listInstructors = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const dateFrom = req.query.dateFrom, dateTo = req.query.dateTo;
    const [result, stats] = await Promise.all([
        reportsQueries.listInstructorReport({ dateFrom, dateTo, limit, offset }),
        reportsQueries.getInstructorStats({ dateFrom, dateTo })
    ]);
    sendPaginatedTable(res, result, COLUMNS.instructors, page, limit, stats);
});
