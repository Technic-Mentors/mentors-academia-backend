import { z } from "zod";

export const updateMeSchema = z.object({
    name: z.string().trim().min(2).max(150).optional(),
    phone: z.string().trim().max(30).optional()
    // avatarUrl is not a client-supplied field - it's derived from an
    // uploaded file (see uploadImage middleware in users.routes.js).
});
