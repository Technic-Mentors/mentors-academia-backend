import AppError from "../utils/AppError.js";

/**
 * Validates req.body against a zod schema, replaces it with the parsed
 * (trimmed/typed) result, and turns the first validation issue into a
 * 400 AppError instead of a raw zod stack trace.
 */
export default function validate(schema) {
    return (req, res, next) => {
        const result = schema.safeParse(req.body);

        if (!result.success) {
            const firstIssue = result.error.issues[0];
            return next(new AppError(400, firstIssue?.message || "Invalid request"));
        }

        req.body = result.data;
        next();
    };
}
