import { z } from "zod";

export const createMessageSchema = z.object({
    name: z.string().trim().min(2).max(150),
    email: z.string().trim().email("Enter a valid email address"),
    subject: z.string().trim().max(255).optional(),
    message: z.string().trim().min(10, "Please provide a few more details").max(5000)
});

export const replyMessageSchema = z.object({
    subject: z.string().trim().min(2).max(255),
    message: z.string().trim().min(2).max(5000)
});
