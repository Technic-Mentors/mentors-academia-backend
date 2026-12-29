import pool from "../../db/pool.js";
import { dateRangeConditions } from "../../utils/dateRangeFilter.js";

export async function findCertificate(courseId, studentId) {
    const [rows] = await pool.execute(
        "SELECT * FROM certificates WHERE course_id = ? AND student_id = ? LIMIT 1",
        [courseId, studentId]
    );
    return rows[0] || null;
}

export async function findCertificateById(id) {
    const [rows] = await pool.execute("SELECT * FROM certificates WHERE id = ? LIMIT 1", [id]);
    return rows[0] || null;
}

export async function createCertificate({ courseId, studentId, certificateNumber, pdfUrl }) {
    const [result] = await pool.execute(
        `INSERT INTO certificates (course_id, student_id, certificate_number, pdf_url)
         VALUES (?, ?, ?, ?)`,
        [courseId, studentId, certificateNumber, pdfUrl]
    );
    return findCertificateById(result.insertId);
}

/**
 * Students whose enrollment is `completed` for this course and don't already
 * have a certificate - the eligible-but-not-yet-issued set for a generate run.
 */
export async function listEligibleStudentsWithoutCertificate(courseId) {
    const [rows] = await pool.execute(
        `SELECT e.student_id, u.name AS student_name, u.email AS student_email
         FROM enrollments e
         JOIN users u ON u.id = e.student_id
         LEFT JOIN certificates c ON c.course_id = e.course_id AND c.student_id = e.student_id
         WHERE e.course_id = ? AND e.status = 'completed' AND c.id IS NULL`,
        [courseId]
    );
    return rows;
}

/**
 * Every certificate ever issued, across every course and student - the
 * admin-wide view (PROJECT_PLAN.md certificate oversight), as opposed to
 * listCertificatesForStudent's single-student scope.
 */
export async function listAllCertificates({ limit, offset, search, dateFrom, dateTo }) {
    const where = [];
    const params = [];

    if (search) {
        where.push("(u.name LIKE ? OR u.email LIKE ? OR co.title LIKE ? OR c.certificate_number LIKE ?)");
        const term = `%${search}%`;
        params.push(term, term, term, term);
    }
    const dateRange = dateRangeConditions({ dateFrom, dateTo }, "c.issued_at");
    where.push(...dateRange.clauses);
    params.push(...dateRange.params);
    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

    const [rows] = await pool.execute(
        `SELECT c.*, co.title AS course_title, u.name AS student_name, u.email AS student_email
         FROM certificates c
         JOIN courses co ON co.id = c.course_id
         JOIN users u ON u.id = c.student_id
         ${whereSql}
         ORDER BY c.issued_at DESC
         LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );

    const [countRows] = await pool.execute(
        `SELECT COUNT(*) AS total
         FROM certificates c
         JOIN courses co ON co.id = c.course_id
         JOIN users u ON u.id = c.student_id
         ${whereSql}`,
        params
    );

    return { rows, total: countRows[0].total };
}

export async function listCertificatesForStudent({ studentId, limit, offset }) {
    const [rows] = await pool.execute(
        `SELECT c.*, co.title AS course_title
         FROM certificates c
         JOIN courses co ON co.id = c.course_id
         WHERE c.student_id = ?
         ORDER BY c.issued_at DESC
         LIMIT ? OFFSET ?`,
        [studentId, limit, offset]
    );
    const [countRows] = await pool.execute(
        "SELECT COUNT(*) AS total FROM certificates WHERE student_id = ?",
        [studentId]
    );
    return { rows, total: countRows[0].total };
}

export async function findCertificateByNumber(number) {
    const [rows] = await pool.execute(
        `SELECT c.*, co.title AS course_title, u.name AS student_name
         FROM certificates c
         JOIN courses co ON co.id = c.course_id
         JOIN users u ON u.id = c.student_id
         WHERE c.certificate_number = ?
         LIMIT 1`,
        [number]
    );
    return rows[0] || null;
}

const DEFAULT_CERTIFICATE_SETTINGS = {
    id: 1,
    signer_name: "Mentors Academia",
    signer_title: "Authorized Signature",
    signature_image_url: null
};

export async function getCertificateSettings() {
    const [rows] = await pool.execute("SELECT * FROM certificate_settings WHERE id = 1 LIMIT 1");
    return rows[0] || DEFAULT_CERTIFICATE_SETTINGS;
}

export async function updateCertificateSettings({ signerName, signerTitle, signatureImageUrl }) {
    const columns = [];
    const params = [];
    if (signerName !== undefined) {
        columns.push("signer_name = ?");
        params.push(signerName);
    }
    if (signerTitle !== undefined) {
        columns.push("signer_title = ?");
        params.push(signerTitle);
    }
    if (signatureImageUrl !== undefined) {
        columns.push("signature_image_url = ?");
        params.push(signatureImageUrl);
    }
    if (columns.length > 0) {
        await pool.execute(`UPDATE certificate_settings SET ${columns.join(", ")} WHERE id = 1`, params);
    }
    return getCertificateSettings();
}
