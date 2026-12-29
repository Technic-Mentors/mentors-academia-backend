import { z } from "zod";
import { jsonObject } from "../../utils/zodHelpers.js";

export const applySchema = z.object({
    qualification: z.string().trim().min(2).max(500).optional(),
    experience: z.string().trim().min(2).max(255).optional(),
    expertise: z.string().trim().min(2).max(255).optional(),
    bio: z.string().trim().max(500).optional(),
    // resumeUrl is not a client-supplied field - it's derived from an
    // uploaded file (see uploadDocument middleware in instructors.routes.js).
    socials: jsonObject(z.string().url()).optional()
});

export const rejectSchema = z.object({
    reason: z.string().trim().min(2).max(500).optional()
});
