import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import cookieParser from "cookie-parser";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";

import authRoutes from "../modules/auth/auth.routes.js";
import userRoutes from "../modules/users/users.routes.js";
import categoryRoutes from "../modules/categories/categories.routes.js";
import instructorRoutes from "../modules/instructors/instructors.routes.js";
import courseRoutes from "../modules/courses/courses.routes.js";
import curriculumRoutes from "../modules/courses/curriculum.routes.js";
import enrollmentRoutes from "../modules/enrollments/enrollments.routes.js";
import taskRoutes from "../modules/tasks/tasks.routes.js";
import reviewRoutes from "../modules/reviews/reviews.routes.js";
import notificationRoutes from "../modules/notifications/notifications.routes.js";
import certificateRoutes from "../modules/certificates/certificates.routes.js";
import faqRoutes from "../modules/faqs/faqs.routes.js";
import contactRoutes from "../modules/contact/contact.routes.js";
import platformRoutes from "../modules/platform/platform.routes.js";
import testimonialRoutes from "../modules/testimonials/testimonials.routes.js";
import quizRoutes from "../modules/quizzes/quizzes.routes.js";
import paymentRoutes from "../modules/payments/payments.routes.js";
import discussionRoutes from "../modules/discussions/discussions.routes.js";
import learningPathRoutes from "../modules/learningPaths/learningPaths.routes.js";
import gamificationRoutes from "../modules/gamification/gamification.routes.js";
import wishlistRoutes from "../modules/wishlist/wishlist.routes.js";
import peerReviewRoutes from "../modules/peerReviews/peerReviews.routes.js";
import resourceRoutes from "../modules/resources/resources.routes.js";
import announcementRoutes from "../modules/announcements/announcements.routes.js";
import lessonNoteRoutes from "../modules/lessonNotes/lessonNotes.routes.js";
import videoBookmarkRoutes from "../modules/videoBookmarks/videoBookmarks.routes.js";
import calendarRoutes from "../modules/calendar/calendar.routes.js";
import practiceQuizRoutes from "../modules/practiceQuizzes/practiceQuizzes.routes.js";
import portfolioRoutes from "../modules/portfolio/portfolio.routes.js";
import instructorAnalyticsRoutes from "../modules/instructorAnalytics/instructorAnalytics.routes.js";
import messagingRoutes from "../modules/messaging/messaging.routes.js";
import reportRoutes from "../modules/reports/reports.routes.js";
import refundRoutes from "../modules/refunds/refunds.routes.js";
import missionRoutes from "../modules/missions/missions.routes.js";

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

// In production this sits behind exactly one reverse proxy hop (OpenLiteSpeed
// -> 127.0.0.1:3013), which sets X-Forwarded-For. Without this, Express
// ignores that header for req.ip, and express-rate-limit (which keys by IP)
// throws ERR_ERL_UNEXPECTED_X_FORWARDED_FOR since it sees a forwarded header
// it isn't configured to trust. `1` trusts only that one hop's value instead
// of the whole chain, so a client can't spoof their own IP via the header.
app.set("trust proxy", 1);

const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);

// crossOriginResourcePolicy is relaxed because /uploads serves images/videos
// that the separate frontend origin renders directly in <img>/<video> tags.
app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(compression());
app.use(
    cors({
        origin: allowedOrigins.length > 0 ? allowedOrigins : false,
        credentials: true
    })
);
app.use(express.json());
app.use(cookieParser());

// Local disk storage for uploaded images/videos/documents (PROJECT_PLAN.md
// storage decision - no Cloudinary), named `${Date.now()}-${originalname}`.
// helmet's default X-Frame-Options/frame-ancestors block a cross-origin page
// from embedding these files in an <iframe> (e.g. the certificate PDF
// viewer), even though plain <img>/<video> tags are unaffected - relax just
// that for this route, same spirit as the crossOriginResourcePolicy relax above.
app.use("/uploads", (req, res, next) => {
    res.removeHeader("X-Frame-Options");
    res.setHeader("Content-Security-Policy", `frame-ancestors 'self' ${allowedOrigins.join(" ")}`);
    next();
});
app.use("/uploads", express.static(path.join(__dirname, "..", "uploads")));

app.get("/api/v1/health", (req, res) => {
    res.json({ success: true, data: { status: "ok" } });
});

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/users", userRoutes);
app.use("/api/v1/categories", categoryRoutes);
app.use("/api/v1/instructors", instructorRoutes);
app.use("/api/v1/courses", courseRoutes);
app.use("/api/v1", curriculumRoutes);
app.use("/api/v1", enrollmentRoutes);
app.use("/api/v1", taskRoutes);
app.use("/api/v1", reviewRoutes);
app.use("/api/v1/notifications", notificationRoutes);
app.use("/api/v1", certificateRoutes);
app.use("/api/v1/faqs", faqRoutes);
app.use("/api/v1/contact", contactRoutes);
app.use("/api/v1/platform", platformRoutes);
app.use("/api/v1/testimonials", testimonialRoutes);
app.use("/api/v1", quizRoutes);
app.use("/api/v1", paymentRoutes);
app.use("/api/v1", discussionRoutes);
app.use("/api/v1", learningPathRoutes);
app.use("/api/v1", gamificationRoutes);
app.use("/api/v1", wishlistRoutes);
app.use("/api/v1", peerReviewRoutes);
app.use("/api/v1", resourceRoutes);
app.use("/api/v1", announcementRoutes);
app.use("/api/v1", lessonNoteRoutes);
app.use("/api/v1", videoBookmarkRoutes);
app.use("/api/v1", calendarRoutes);
app.use("/api/v1", practiceQuizRoutes);
app.use("/api/v1", portfolioRoutes);
app.use("/api/v1", instructorAnalyticsRoutes);
app.use("/api/v1", messagingRoutes);
app.use("/api/v1", reportRoutes);
app.use("/api/v1", refundRoutes);
app.use("/api/v1", missionRoutes);

app.use((req, res) => {
    res.status(404).json({ success: false, message: "Not found" });
});

// Centralized error handler - every route is wrapped so unexpected errors land here
// instead of crashing the process or leaking a raw stack trace to the client.
app.use((err, req, res, next) => {
    // multer rejects bad uploads (too large, wrong type) with a MulterError
    // that has no .status - treat it as a client error, not a server failure.
    const status = err.status || (err.name === "MulterError" ? 400 : 500);

    // Only log unexpected (5xx) failures with a stack trace - expected 4xx
    // AppErrors (bad password, missing token, ...) are normal traffic, not bugs.
    if (status >= 500) {
        console.error(err);
    }

    res.status(status).json({ success: false, message: err.message || "Internal server error" });
});

export default app;
