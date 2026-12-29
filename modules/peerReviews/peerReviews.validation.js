import { z } from "zod";

export const submitPeerReviewSchema = z.object({
    score: z.coerce.number().min(0),
    feedback: z.string().trim().max(2000).optional()
});
