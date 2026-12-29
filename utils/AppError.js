/**
 * A controlled, expected error with an HTTP status attached, so the
 * centralized error handler in app.js can respond correctly instead of
 * treating every thrown error as a 500.
 */
export default class AppError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}
