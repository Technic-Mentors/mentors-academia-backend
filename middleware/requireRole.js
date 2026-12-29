import AppError from "../utils/AppError.js";

/**
 * Role gate used on top of requireAuth. Pass the exact roles allowed for a
 * route, e.g. requireRole("admin", "super_admin"). No implicit role
 * hierarchy here - each route states explicitly who may call it, matching
 * the permissions matrix in PROJECT_PLAN.md §7.
 */
export default function requireRole(...allowedRoles) {
    return (req, res, next) => {
        if (!req.user) {
            return next(new AppError(401, "Authentication required"));
        }
        if (!allowedRoles.includes(req.user.role)) {
            return next(new AppError(403, "You do not have permission to perform this action"));
        }
        next();
    };
}
