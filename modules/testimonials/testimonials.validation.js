import { z } from "zod";

export const submitSchema = z.object({
    message: z.string().trim().min(10, "Please share a few more details").max(1000),
    rating: z.coerce.number().int().min(1).max(5).optional()
});

export const rejectSchema = z.object({
    reason: z.string().trim().min(2).max(500).optional()
});
