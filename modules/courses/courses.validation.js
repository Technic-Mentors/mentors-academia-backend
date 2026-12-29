import { z } from "zod";
import { jsonArray, booleanish } from "../../utils/zodHelpers.js";

// Accepts a real array (plain JSON requests) or a JSON-encoded string
// (multipart requests that also carry a file, e.g. a thumbnail/video upload).
const stringArray = jsonArray(z.string().trim().min(1)).optional();

export const createCourseSchema = z.object({
    title: z.string().trim().min(5).max(255),
    categoryId: z.coerce.number().int().positive(),
    level: z.enum(["beginner", "intermediate", "advanced"]).default("beginner"),
    durationText: z.string().trim().max(100).optional(),
    // A structured hours estimate used to gate certificate issuance - how
    // long the course is meant to take, separate from durationText's
    // free-text display label (e.g. "6 weeks").
    durationHours: z.coerce.number().positive().max(2000).optional(),
    description: z.string().trim().max(5000).optional(),
    outcomes: stringArray,
    prerequisites: stringArray,
    targetAudience: stringArray,
    // thumbnailUrl is not a client-supplied field - it's derived from an
    // uploaded file (see uploadImage middleware in courses.routes.js).
    requiresEnrollmentApproval: z.coerce.boolean().optional(),
    capacity: z.coerce.number().int().positive().optional(),
    // Admin-only in practice (enforced in the controller, not here) - null/0
    // means free, matching every existing course's unchanged behavior.
    price: z.coerce.number().min(0).max(999999).optional()
});

export const updateCourseSchema = createCourseSchema.partial();

export const rejectCourseSchema = z.object({
    reason: z.string().trim().min(2).max(500)
});

export const createModuleSchema = z.object({
    title: z.string().trim().min(2).max(255),
    position: z.coerce.number().int().min(0).optional()
});

export const updateModuleSchema = createModuleSchema.partial();

export const createLessonSchema = z.object({
    title: z.string().trim().min(2).max(255),
    description: z.string().trim().max(5000).optional(),
    contentType: z.enum(["video", "document", "quiz"]).default("video"),
    // videoUrl is either a YouTube/external link supplied directly here, or
    // (when omitted) derived from an uploaded file - see uploadVideo
    // middleware in curriculum.routes.js and the controller's fallback logic.
    videoUrl: z.string().trim().max(500).optional(),
    durationSeconds: z.coerce.number().int().positive().optional(),
    position: z.coerce.number().int().min(0).optional(),
    // Udemy-style "free preview" - visible with its video to anyone on the
    // public course page, no enrollment required.
    isPreview: booleanish().optional(),
    // Drip content - null/omitted means available immediately, matching
    // every existing lesson's unchanged behavior. "" lets an update clear a
    // previously-set release date (z.coerce.date() would otherwise turn "" into
    // the 1970 epoch instead of rejecting/clearing it).
    releaseAt: z.union([z.coerce.date(), z.literal("")]).optional()
});

export const updateLessonSchema = createLessonSchema.partial();
