import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import PDFDocument from "pdfkit";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOCUMENTS_DIR = path.join(__dirname, "..", "..", "uploads", "documents");
const LOGO_PATH = path.join(__dirname, "..", "..", "uploads", "images", "mentors-logo-default.png");

const NAVY = "#182B4D";
const TEAL = "#17A2A0";
const TEAL_LIGHT = "#1CBCB8";
const TEAL_DARK = "#0E7C78";
const GOLD = "#D9A440";
const GOLD_RING = "#B8832A";
const MUTED = "#6b7a8d";
const MUTED_LIGHT = "#5b6b7d";
const HAIRLINE = "#e2e6ea";

if (!fs.existsSync(DOCUMENTS_DIR)) {
    fs.mkdirSync(DOCUMENTS_DIR, { recursive: true });
}

/**
 * Draws the certificate design onto an already-created PDFDocument - shared
 * by the real, persisted certificate (renderCertificatePdf) and the unsaved
 * sample preview a student can download before they've actually earned one
 * (renderCertificatePdfBuffer).
 *
 * Left-aligned modern layout: logo + cert ID/date header, name/course/
 * description block, signature footer on the left; a teal/navy ribbon with a
 * gold "course completion" medallion on the right - matches the platform's
 * reference certificate design (and the frontend's static preview of it).
 */
function drawCertificate(doc, {
    studentName,
    courseTitle,
    certificateNumber,
    issuedAt,
    signerName,
    signerTitle,
    signatureImagePath,
    verifyUrl,
    // Overridable text, so the same design can also produce a "specialization"
    // certificate (several courses completed as a bundle) rather than a
    // single course's - see learningPaths.controller.js issueSpecializationCertificate.
    eyebrowText = "CERTIFICATE OF COMPLETION",
    completionPhrase = "has successfully completed the course",
    medallionLine1 = "COURSE",
    medallionLine2 = "COMPLETION"
}) {
    const { width: W, height: H } = doc.page;

    doc.rect(0, 0, W, H).fill("#ffffff");

    const marginX = W * 0.055;
    const contentRight = W * 0.72;
    const contentWidth = contentRight - marginX;

    // --- right-side ribbon + gold medallion (drawn first, behind nothing) ---
    const ribbonTealX = W * 0.795;
    const ribbonTealW = W * 0.05;
    const tealGrad = doc.linearGradient(ribbonTealX, 0, ribbonTealX, H);
    tealGrad.stop(0, TEAL_LIGHT).stop(1, TEAL_DARK);
    doc.rect(ribbonTealX, 0, ribbonTealW, H).fill(tealGrad);

    const ribbonNavyX = W * 0.875;
    const ribbonNavyW = W * 0.07;
    const notchY = H * 0.84;
    doc
        .path(
            `M ${ribbonNavyX} 0 L ${ribbonNavyX + ribbonNavyW} 0 L ${ribbonNavyX + ribbonNavyW} ${notchY} ` +
                `L ${ribbonNavyX + ribbonNavyW / 2} ${H} L ${ribbonNavyX} ${notchY} Z`
        )
        .fill(NAVY);

    const medalCx = W * 0.885;
    const medalCy = H * 0.33;
    const medalR = H * 0.135;
    doc.circle(medalCx, medalCy, medalR).fill(GOLD);
    doc.circle(medalCx, medalCy, medalR).lineWidth(3).stroke(GOLD_RING);
    doc.save();
    doc.dash(2.5, { space: 2.5 });
    doc.circle(medalCx, medalCy, medalR * 0.8).lineWidth(1).strokeColor("#8a6a22").stroke();
    doc.undash();
    doc.restore();
    doc
        .font("Helvetica-Bold")
        .fontSize(medalR * 0.205)
        .fillColor(NAVY)
        .text(medallionLine1, medalCx - medalR * 0.85, medalCy - medalR * 0.22, { width: medalR * 1.7, align: "center" })
        .text(medallionLine2, medalCx - medalR * 0.85, medalCy + medalR * 0.02, { width: medalR * 1.7, align: "center" });

    // --- header: logo left, certificate ID / issue date right ---
    let y = H * 0.07;
    if (fs.existsSync(LOGO_PATH)) {
        doc.image(LOGO_PATH, marginX, y, { height: H * 0.065 });
    }
    doc
        .font("Helvetica")
        .fontSize(9.5)
        .fillColor(MUTED)
        .text(`Certificate ID: ${certificateNumber}`, marginX, y, { width: contentWidth, align: "right" })
        .text(
            `Issued on: ${new Date(issuedAt).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" })}`,
            marginX,
            y + 13,
            { width: contentWidth, align: "right" }
        );

    y += H * 0.11;
    doc.moveTo(marginX, y).lineTo(contentRight, y).lineWidth(1).stroke(TEAL);
    y += H * 0.045;

    // --- name / course / description ---
    doc.font("Helvetica-Bold").fontSize(11).fillColor("#44546b").text(eyebrowText, marginX, y, { characterSpacing: 2 });
    y += H * 0.065;

    doc.font("Helvetica-Bold").fontSize(32).fillColor(NAVY).text(studentName, marginX, y, { width: contentWidth });
    y += H * 0.095;

    doc.font("Helvetica").fontSize(12).fillColor(MUTED_LIGHT).text(completionPhrase, marginX, y);
    y += H * 0.045;

    doc.font("Helvetica-Bold").fontSize(20).fillColor(NAVY).text(courseTitle, marginX, y, { width: contentWidth });
    y += H * 0.075;

    doc
        .font("Helvetica")
        .fontSize(10)
        .fillColor(MUTED)
        .text(
            "This certifies that the learner has demonstrated excellent understanding of the course material through hands-on projects and assessments.",
            marginX,
            y,
            { width: contentWidth * 0.85, lineGap: 3 }
        );
    y += H * 0.12;

    if (verifyUrl) {
        doc.font("Helvetica").fontSize(8.5).fillColor(TEAL).text(`Verify at ${verifyUrl}`, marginX, y, { width: contentWidth });
    }

    // --- footer: signature + signer, then the secondary logo lockup ---
    const footerY = H - H * 0.17;
    doc.moveTo(marginX, footerY - 10).lineTo(contentRight, footerY - 10).lineWidth(1).stroke(HAIRLINE);

    if (signatureImagePath && fs.existsSync(signatureImagePath)) {
        try {
            doc.image(signatureImagePath, marginX, footerY - 26, { height: 24, fit: [110, 24] });
        } catch {
            // A corrupt/unreadable signature file shouldn't break certificate generation.
        }
    }
    doc.font("Helvetica-Bold").fontSize(11).fillColor(NAVY).text(signerName || "Mentors Academia", marginX, footerY);
    doc.font("Helvetica").fontSize(9).fillColor(MUTED).text(signerTitle || "Authorized Signature", marginX, footerY + 14);

    const dividerX = marginX + 170;
    doc.moveTo(dividerX, footerY - 6).lineTo(dividerX, footerY + 34).lineWidth(1).stroke(HAIRLINE);

    const markX = dividerX + 18;
    doc.circle(markX + 8, footerY + 10, 8).lineWidth(1).stroke(NAVY);
    doc.font("Times-Bold").fontSize(11).fillColor(NAVY).text("Mentors Academia", markX + 22, footerY + 2);
    doc.font("Helvetica").fontSize(8).fillColor(MUTED).text("Learn · Practice · Grow", markX + 22, footerY + 16);
}

/**
 * Renders an actual certificate PDF to backend/uploads/documents/ (local
 * disk storage, per PROJECT_PLAN.md §17.1) and resolves with the filename -
 * this is the real file the old project never produced (PROJECT_PLAN.md §3/§13).
 */
export function renderCertificatePdf(options) {
    const { certificateNumber } = options;
    const filename = `${Date.now()}-certificate-${certificateNumber}.pdf`;
    const filePath = path.join(DOCUMENTS_DIR, filename);

    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ layout: "landscape", size: "A4", margin: 0 });
        const stream = fs.createWriteStream(filePath);
        doc.pipe(stream);
        drawCertificate(doc, options);
        doc.end();

        stream.on("finish", () => resolve(filename));
        stream.on("error", reject);
    });
}

/**
 * Same design, but rendered straight into memory and never written to disk -
 * used for a student's "preview your certificate" download before a course
 * (and any of its quizzes) is actually completed.
 */
export function renderCertificatePdfBuffer(options) {
    return new Promise((resolve, reject) => {
        const doc = new PDFDocument({ layout: "landscape", size: "A4", margin: 0 });
        const chunks = [];
        doc.on("data", (chunk) => chunks.push(chunk));
        doc.on("end", () => resolve(Buffer.concat(chunks)));
        doc.on("error", reject);
        drawCertificate(doc, options);
        doc.end();
    });
}

/**
 * Resolves an uploaded image's public URL (as buildFileUrl produced it) back
 * to its local path on disk, so pdfkit can embed it directly - mirrors how
 * LOGO_PATH is a plain filesystem path rather than a URL.
 */
export function resolveUploadedImagePath(imageUrl) {
    if (!imageUrl) return null;
    const filename = path.basename(imageUrl);
    return path.join(__dirname, "..", "..", "uploads", "images", filename);
}
