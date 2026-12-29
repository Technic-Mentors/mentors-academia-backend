/**
 * Wraps an async route handler so rejected promises reach the centralized
 * error handler in app.js instead of crashing the process or needing a
 * try/catch in every single route (the old project repeated this everywhere).
 */
export default function asyncHandler(fn) {
    return (req, res, next) => {
        Promise.resolve(fn(req, res, next)).catch(next);
    };
}
