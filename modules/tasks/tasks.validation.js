import { z } from "zod";
import { booleanish } from "../../utils/zodHelpers.js";

export const createTaskSchema = z.object({
    title: z.string().trim().min(2).max(255),
    description: z.string().trim().max(5000).optional(),
    lessonId: z.coerce.number().int().positive().optional(),
    dueDate: z.coerce.date().optional(),
    totalMarks: z.coerce.number().int().positive().optional(),
    // When set, a submission auto-assigns 2 random classmates as anonymous
    // peer reviewers (see peerReviews.controller.js).
    isPeerReviewed: booleanish().optional()
    // attachmentUrl is not a client-supplied field - it's derived from an
    // uploaded file (see uploadTaskAttachment middleware in tasks.routes.js).
});

export const updateTaskSchema = createTaskSchema.partial().extend({
    status: z.enum(["draft", "published"]).optional()
});

export const submitTaskSchema = z.object({
    description: z.string().trim().min(1).max(5000)
});

export const gradeSubmissionSchema = z.object({
    obtainedMarks: z.coerce.number().min(0),
    // Optional rubric scoring - a task with no rubric criteria is graded
    // with just obtainedMarks, unchanged (see tasks.controller.js gradeSubmission).
    criterionScores: z
        .array(z.object({ criterionId: z.coerce.number().int().positive(), score: z.coerce.number().min(0), feedback: z.string().trim().max(1000).optional() }))
        .optional()
});

export const saveRubricSchema = z.object({
    criteria: z.array(z.object({ label: z.string().trim().min(1).max(255), maxMarks: z.coerce.number().int().positive() })).max(20)
});
