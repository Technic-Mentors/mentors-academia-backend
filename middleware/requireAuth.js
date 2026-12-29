import { verifyAccessToken } from "../utils/jwt.js";
import AppError from "../utils/AppError.js";

/**
 * Verifies the JWT access token on every protected route and attaches
 * req.user = { id, role }. This is the server-side gate that the old
 * project never had (PROJECT_PLAN.md §4.3 / §16).
 */
export default function requireAuth(req, res, next) {
    const header = req.headers.authorization || "";
    const [scheme, token] = header.split(" ");

    if (scheme !== "Bearer" || !token) {
        return next(new AppError(401, "Authentication required"));
    }

    try {
        const payload = verifyAccessToken(token);
        req.user = { id: payload.sub, role: payload.role };
        next();
    } catch (error) {
        next(new AppError(401, "Invalid or expired access token"));
    }
}
