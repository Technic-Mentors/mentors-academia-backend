import { z } from "zod";

export const createMissionSchema = z.object({
    title: z.string().trim().min(2).max(255),
    description: z.string().trim().min(2).max(500),
    metric: z.enum(["lessons_completed", "quizzes_passed", "tasks_submitted"]),
    period: z.enum(["daily", "weekly"]),
    goal: z.coerce.number().int().positive().max(1000),
    points: z.coerce.number().int().positive().max(1000)
});

export const updateMissionSchema = createMissionSchema.partial().extend({
    isActive: z.coerce.boolean().optional()
});
