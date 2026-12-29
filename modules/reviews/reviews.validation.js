import { z } from "zod";

export const createReviewSchema = z.object({
    rating: z.coerce.number().int().min(1).max(5),
    comment: z.string().trim().max(2000).optional()
});

export const updateReviewSchema = createReviewSchema;

export const rejectReviewSchema = z.object({
    reason: z.string().trim().min(2).max(500).optional()
});
