import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config();

let transporter = null;

function getTransporter() {
    if (transporter) return transporter;

    transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === "true",
        auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_APP_PASSWORD
        }
    });

    return transporter;
}

/**
 * Sends one email via Gmail SMTP (server-side only - never from the browser,
 * per PROJECT_PLAN.md §17). Every module that needs to email someone goes
 * through this single function.
 *
 * If SMTP_APP_PASSWORD hasn't been filled in to .env yet, this logs the
 * email instead of failing the calling request - signup/password-reset
 * stay usable in local dev before the real Gmail App Password is in place.
 * Real environments must set SMTP_APP_PASSWORD for email to actually send.
 */
export async function sendMail({ to, subject, html }) {
    if (!process.env.SMTP_APP_PASSWORD) {
        console.warn(
            `[mailer] SMTP_APP_PASSWORD not set - not sending email. Would have sent "${subject}" to ${to}.`
        );
        return { sent: false, reason: "smtp_not_configured" };
    }

    await getTransporter().sendMail({
        from: `"${process.env.SMTP_FROM || "Mentors Academia"}" <${process.env.SMTP_USER}>`,
        to,
        subject,
        html
    });

    return { sent: true };
}
