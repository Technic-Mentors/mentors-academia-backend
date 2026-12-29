import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import { getPagination, paginatedResponse } from "../../utils/paginate.js";
import { notifyUser } from "../../utils/notify.js";
import { buildFileUrl } from "../../utils/fileUrl.js";
import * as coursesQueries from "../courses/courses.queries.js";
import * as usersQueries from "../users/users.queries.js";
import * as enrollmentsQueries from "../enrollments/enrollments.queries.js";
import * as learningPathsQueries from "../learningPaths/learningPaths.queries.js";
import * as certificatesQueries from "./certificates.queries.js";
import { renderCertificatePdf, renderCertificatePdfBuffer, resolveUploadedImagePath } from "./certificatePdf.js";

async function signingDetails() {
    const settings = await certificatesQueries.getCertificateSettings();
    return {
        signerName: settings.signer_name,
        signerTitle: settings.signer_title,
        signatureImagePath: resolveUploadedImagePath(settings.signature_image_url)
    };
}

function verifyUrlFor(certificateNumber) {
    return `${process.env.FRONTEND_URL}/verify/${certificateNumber}`;
}

const ADMIN_ROLES = ["admin", "super_admin"];
const isAdmin = (role) => ADMIN_ROLES.includes(role);

function assertOwnerOrAdmin(course, user) {
    if (isAdmin(user.role)) return;
    if (course.instructor_id !== user.id) {
        throw new AppError(403, "You do not have permission to manage this course's certificates");
    }
}

/**
 * Issues one certificate for one student, if they don't already have one for
 * this course - the single shared path behind both the manual "Generate
 * certificates" action and the automatic issue-on-completion hook
 * (enrollments.controller.js completeLesson), so there is only one place a
 * certificate is ever actually produced.
 */
export async function issueCertificateForStudent({ course, studentId, studentName }) {
    const existing = await certificatesQueries.findCertificate(course.id, studentId);
    if (existing) return existing;

    const name = studentName || (await usersQueries.findSafeUserById(studentId))?.name || "Student";
    const issuedAt = new Date();
    const certificateNumber = `MA-${course.id}-${studentId}-${issuedAt.getTime()}`;
    const filename = await renderCertificatePdf({
        studentName: name,
        courseTitle: course.title,
        certificateNumber,
        issuedAt,
        ...(await signingDetails()),
        verifyUrl: verifyUrlFor(certificateNumber)
    });
    const pdfUrl = `${process.env.BACKEND_PUBLIC_URL}/uploads/documents/${filename}`;

    const certificate = await certificatesQueries.createCertificate({
        courseId: course.id,
        studentId,
        certificateNumber,
        pdfUrl
    });

    await notifyUser({
        userId: studentId,
        type: "certificate",
        title: "Your certificate is ready",
        message: `Your certificate for "${course.title}" has been issued.`
    });

    return certificate;
}

export const generateCertificates = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }
    assertOwnerOrAdmin(course, req.user);

    const eligible = await certificatesQueries.listEligibleStudentsWithoutCertificate(course.id);
    if (eligible.length === 0) {
        return res.json({ success: true, data: [], message: "No newly-eligible students to certify" });
    }

    const generated = [];
    for (const student of eligible) {
        generated.push(
            await issueCertificateForStudent({
                course,
                studentId: student.student_id,
                studentName: student.student_name
            })
        );
    }

    res.status(201).json({ success: true, data: generated });
});

export const listAllCertificates = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const { rows, total } = await certificatesQueries.listAllCertificates({
        limit,
        offset,
        search: req.query.search?.trim() || null,
        dateFrom: req.query.dateFrom,
        dateTo: req.query.dateTo
    });
    res.json(paginatedResponse(rows, total, page, limit));
});

export const listMyCertificates = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const { rows, total } = await certificatesQueries.listCertificatesForStudent({
        studentId: req.user.id,
        limit,
        offset
    });
    res.json(paginatedResponse(rows, total, page, limit));
});

/**
 * A sample, unsaved certificate a student can download for a course they're
 * enrolled in but haven't finished yet - the same real design, with their own
 * name and the course title, so they can see what they're working towards.
 * Nothing is persisted and no real certificate number is assigned.
 */
export const previewCertificate = asyncHandler(async (req, res) => {
    const course = await coursesQueries.findCourseById(req.params.id);
    if (!course) {
        throw new AppError(404, "Course not found");
    }

    const enrollment = await enrollmentsQueries.findEnrollment(req.user.id, course.id);
    if (!enrollment || !enrollmentsQueries.hasCourseAccess(enrollment)) {
        throw new AppError(403, "You must be enrolled in this course to preview its certificate");
    }

    const student = await usersQueries.findSafeUserById(req.user.id);
    const buffer = await renderCertificatePdfBuffer({
        studentName: student?.name || "Student",
        courseTitle: course.title,
        certificateNumber: "PREVIEW",
        issuedAt: new Date(),
        ...(await signingDetails())
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="certificate-preview-${course.id}.pdf"`);
    res.send(buffer);
});

export const getSettings = asyncHandler(async (req, res) => {
    const settings = await certificatesQueries.getCertificateSettings();
    res.json({ success: true, data: settings });
});

/**
 * The same signer details, but public - they're printed on every certificate
 * anyway, and the frontend needs them to render its own static/offline
 * certificate preview for students who can't call the admin endpoint.
 */
export const getPublicSettings = asyncHandler(async (req, res) => {
    const settings = await certificatesQueries.getCertificateSettings();
    res.json({
        success: true,
        data: {
            signer_name: settings.signer_name,
            signer_title: settings.signer_title,
            signature_image_url: settings.signature_image_url
        }
    });
});

export const updateSettings = asyncHandler(async (req, res) => {
    const settings = await certificatesQueries.updateCertificateSettings({
        signerName: req.body.signerName,
        signerTitle: req.body.signerTitle,
        signatureImageUrl: req.file ? buildFileUrl(req, req.file) : undefined
    });
    res.json({ success: true, data: settings });
});

/**
 * Lets an admin see exactly how the certificate will look with the settings
 * they just saved, using placeholder student/course names - same unsaved,
 * in-memory render as a student's own preview.
 */
export const previewCertificateTemplate = asyncHandler(async (req, res) => {
    const buffer = await renderCertificatePdfBuffer({
        studentName: "Jordan Lee",
        courseTitle: "Sample Course Title",
        certificateNumber: "SAMPLE",
        issuedAt: new Date(),
        ...(await signingDetails())
    });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", 'attachment; filename="certificate-template-preview.pdf"');
    res.send(buffer);
});

/**
 * Public, unauthenticated lookup so anyone holding a certificate number (or
 * scanning the "Verify at ..." link printed on the PDF) can confirm it's real.
 */
export const verifyCertificate = asyncHandler(async (req, res) => {
    const certificate = await certificatesQueries.findCertificateByNumber(req.params.number);
    if (certificate) {
        return res.json({
            success: true,
            data: {
                valid: true,
                studentName: certificate.student_name,
                courseTitle: certificate.course_title,
                certificateNumber: certificate.certificate_number,
                issuedAt: certificate.issued_at
            }
        });
    }

    // Not a course certificate - check whether it's a combined specialization
    // certificate instead (same number scheme, different table - see
    // learningPaths.controller.js issueSpecializationCertificate).
    const specialization = await learningPathsQueries.findSpecializationCertificateByNumber(req.params.number);
    if (specialization) {
        return res.json({
            success: true,
            data: {
                valid: true,
                studentName: specialization.student_name,
                courseTitle: specialization.path_title,
                certificateNumber: specialization.certificate_number,
                issuedAt: specialization.issued_at,
                isSpecialization: true
            }
        });
    }

    res.json({ success: true, data: { valid: false } });
});

export const downloadCertificate = asyncHandler(async (req, res) => {
    const certificate = await certificatesQueries.findCertificateById(req.params.id);
    if (!certificate) {
        throw new AppError(404, "Certificate not found");
    }

    const isOwner = certificate.student_id === req.user.id;
    if (!isOwner) {
        const course = await coursesQueries.findCourseById(certificate.course_id);
        assertOwnerOrAdmin(course, req.user);
    }

    res.redirect(certificate.pdf_url);
});
