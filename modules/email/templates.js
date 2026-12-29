function baseLayout(title, bodyHtml) {
    return `
    <div style="font-family: Arial, Helvetica, sans-serif; max-width: 480px; margin: 0 auto; color: #1f2937;">
        <h2 style="color: #111827;">Mentors Academia</h2>
        <h3 style="color: #111827;">${title}</h3>
        ${bodyHtml}
        <p style="color: #6b7280; font-size: 12px; margin-top: 32px;">
            If you didn't request this, you can safely ignore this email.
        </p>
    </div>`;
}

export function contactReplyEmail({ name, originalMessage, replySubject, replyMessage }) {
    return {
        subject: replySubject,
        html: baseLayout(
            "A reply to your message",
            `<p>Hi ${name},</p>
             <div style="white-space: pre-wrap;">${escapeHtml(replyMessage)}</div>
             <hr style="margin: 24px 0; border: none; border-top: 1px solid #e5e7eb;" />
             <p style="color: #6b7280; font-size: 12px;">Your original message:</p>
             <blockquote style="color: #6b7280; font-size: 12px; white-space: pre-wrap; margin: 0; padding-left: 12px; border-left: 2px solid #e5e7eb;">${escapeHtml(originalMessage)}</blockquote>`
        )
    };
}

function escapeHtml(text) {
    return String(text)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;");
}

export function verificationEmail({ name, verifyUrl }) {
    return {
        subject: "Verify your Mentors Academia account",
        html: baseLayout(
            "Confirm your email address",
            `<p>Hi ${name},</p>
             <p>Thanks for signing up. Please confirm your email address to finish setting up your account.</p>
             <p><a href="${verifyUrl}" style="background:#111827;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">Verify email</a></p>
             <p>Or copy this link: ${verifyUrl}</p>`
        )
    };
}

export function passwordResetEmail({ name, resetUrl }) {
    return {
        subject: "Reset your Mentors Academia password",
        html: baseLayout(
            "Reset your password",
            `<p>Hi ${name},</p>
             <p>We received a request to reset your password. This link expires in 30 minutes.</p>
             <p><a href="${resetUrl}" style="background:#111827;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none;">Reset password</a></p>
             <p>Or copy this link: ${resetUrl}</p>
             <p>If you didn't request a password reset, your account is still safe - no change has been made.</p>`
        )
    };
}

export function instructorApplicationDecisionEmail({ name, approved, reason }) {
    return {
        subject: approved
            ? "Your instructor application has been approved"
            : "An update on your instructor application",
        html: baseLayout(
            approved ? "Instructor application approved" : "Instructor application update",
            approved
                ? `<p>Hi ${name},</p><p>Congratulations - your instructor application has been approved. You can now create and publish courses.</p>`
                : `<p>Hi ${name},</p><p>Thanks for applying to become an instructor. We're not able to approve your application at this time.</p>
                   ${reason ? `<p><strong>Reason:</strong> ${reason}</p>` : ""}`
        )
    };
}

export function enrollmentStatusEmail({ name, courseTitle, status, reason }) {
    const copy = {
        approved: {
            subject: `You're enrolled in "${courseTitle}"`,
            title: "Enrollment confirmed",
            body: `<p>Hi ${name},</p><p>You're enrolled in "${courseTitle}". You can start learning right away.</p>`
        },
        rejected: {
            subject: `Your enrollment request for "${courseTitle}" was not approved`,
            title: "Enrollment request update",
            body: `<p>Hi ${name},</p><p>Your request to enroll in "${courseTitle}" was not approved.</p>
                   ${reason ? `<p><strong>Reason:</strong> ${reason}</p>` : ""}`
        }
    }[status];

    return { subject: copy.subject, html: baseLayout(copy.title, copy.body) };
}

export function courseReviewDecisionEmail({ name, courseTitle, published, reason }) {
    return {
        subject: published
            ? `"${courseTitle}" has been published`
            : `Changes requested for "${courseTitle}"`,
        html: baseLayout(
            published ? "Course published" : "Course sent back for changes",
            published
                ? `<p>Hi ${name},</p><p>Your course "${courseTitle}" has been reviewed and is now published.</p>`
                : `<p>Hi ${name},</p><p>Your course "${courseTitle}" needs changes before it can be published.</p>
                   ${reason ? `<p><strong>Reason:</strong> ${reason}</p>` : ""}`
        )
    };
}
