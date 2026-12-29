import asyncHandler from "../../middleware/asyncHandler.js";
import AppError from "../../utils/AppError.js";
import { getPagination, paginatedResponse } from "../../utils/paginate.js";
import { logActivity } from "../../utils/activityLog.js";
import { notifyUser, notifyUsers } from "../../utils/notify.js";
import { buildFileUrl } from "../../utils/fileUrl.js";
import { sendMail } from "../email/mailer.js";
import { instructorApplicationDecisionEmail } from "../email/templates.js";
import * as usersQueries from "../users/users.queries.js";
import * as instructorsQueries from "./instructors.queries.js";

export const apply = asyncHandler(async (req, res) => {
    const existing = await instructorsQueries.findProfileByUserId(req.user.id);
    if (existing) {
        throw new AppError(409, "You have already submitted an instructor application");
    }

    const profile = await instructorsQueries.createProfile({
        userId: req.user.id,
        ...req.body,
        resumeUrl: buildFileUrl(req, req.file)
    });

    const [applicant, adminIds] = await Promise.all([
        usersQueries.findSafeUserById(req.user.id),
        usersQueries.listAdminIds()
    ]);
    await notifyUsers(adminIds, {
        type: "instructor_application",
        title: "New instructor application",
        message: `${applicant.name} applied to become an instructor`
    });

    await logActivity({
        userId: req.user.id,
        action: "instructor.apply",
        entityType: "instructor_profile",
        entityId: profile.id,
        req
    });

    res.status(201).json({ success: true, data: profile });
});

export const listFeatured = asyncHandler(async (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 8, 20);
    const instructors = await instructorsQueries.listFeaturedInstructors(limit);
    res.json({ success: true, data: instructors });
});

export const listApplications = asyncHandler(async (req, res) => {
    const { page, limit, offset } = getPagination(req.query);
    const { rows, total } = await instructorsQueries.listProfiles({
        limit,
        offset,
        status: req.query.status || null,
        dateFrom: req.query.dateFrom,
        dateTo: req.query.dateTo
    });
    res.json(paginatedResponse(rows, total, page, limit));
});

export const approve = asyncHandler(async (req, res) => {
    const profile = await instructorsQueries.findProfileById(req.params.id);
    if (!profile) {
        throw new AppError(404, "Application not found");
    }
    if (profile.status === "approved") {
        throw new AppError(409, "This application is already approved");
    }

    const updated = await instructorsQueries.setProfileStatus(profile.id, {
        status: "approved",
        reviewedBy: req.user.id
    });
    await instructorsQueries.promoteUserToInstructor(profile.user_id);

    await logActivity({
        userId: req.user.id,
        action: "instructor.approve",
        entityType: "instructor_profile",
        entityId: profile.id,
        req
    });

    const applicant = await instructorsQueries.findProfileWithApplicant(profile.id);
    await sendMail({
        to: applicant.applicant_email,
        ...instructorApplicationDecisionEmail({ name: applicant.applicant_name, approved: true })
    }).catch((error) => console.error("Failed to send instructor approval email:", error.message));
    await notifyUser({
        userId: profile.user_id,
        type: "instructor_application",
        title: "Instructor application approved",
        message: "You can now create and publish courses."
    });

    res.json({ success: true, data: updated });
});

export const reject = asyncHandler(async (req, res) => {
    const profile = await instructorsQueries.findProfileById(req.params.id);
    if (!profile) {
        throw new AppError(404, "Application not found");
    }

    const updated = await instructorsQueries.setProfileStatus(profile.id, {
        status: "rejected",
        reviewedBy: req.user.id,
        rejectionReason: req.body.reason
    });

    await logActivity({
        userId: req.user.id,
        action: "instructor.reject",
        entityType: "instructor_profile",
        entityId: profile.id,
        metadata: { reason: req.body.reason },
        req
    });

    const applicant = await instructorsQueries.findProfileWithApplicant(profile.id);
    await sendMail({
        to: applicant.applicant_email,
        ...instructorApplicationDecisionEmail({
            name: applicant.applicant_name,
            approved: false,
            reason: req.body.reason
        })
    }).catch((error) => console.error("Failed to send instructor rejection email:", error.message));

    await notifyUser({
        userId: profile.user_id,
        type: "instructor_application",
        title: "Instructor application update",
        message: req.body.reason || "Your instructor application was not approved."
    });

    res.json({ success: true, data: updated });
});
