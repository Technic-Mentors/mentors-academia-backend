import { z } from "zod";

export const rejectEnrollmentSchema = z.object({
    reason: z.string().trim().max(500).optional()
});
