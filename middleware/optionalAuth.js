import { verifyAccessToken } from "../utils/jwt.js";

/**
 * Like requireAuth, but never blocks the request - used on routes that behave
 * differently for an owner/admin vs an anonymous visitor (e.g. course detail,
 * which must show a draft to its owner but 404 it for everyone else).
 */
export default function optionalAuth(req, res, next) {
    const header = req.headers.authorization || "";
    const [scheme, token] = header.split(" ");

    if (scheme === "Bearer" && token) {
        try {
            const payload = verifyAccessToken(token);
            req.user = { id: payload.sub, role: payload.role };
        } catch (error) {
            // Invalid/expired token on an optional route - treat as anonymous.
        }
    }

    next();
}
