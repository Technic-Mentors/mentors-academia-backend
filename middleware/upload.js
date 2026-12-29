import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import AppError from "../utils/AppError.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const UPLOADS_ROOT = path.join(__dirname, "..", "uploads");

/**
 * Local disk storage, per PROJECT_PLAN.md's updated storage decision:
 * images/videos/documents saved under backend/uploads/<kind>/, filenames as
 * `${Date.now()}-${originalname}` (matches the old project's naming convention),
 * served back out via the static route mounted in src/app.js. No Cloudinary.
 */
function diskStorageFor(kind) {
    const dir = path.join(UPLOADS_ROOT, kind);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }

    return multer.diskStorage({
        destination: (req, file, callback) => callback(null, dir),
        filename: (req, file, callback) => {
            const safeName = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, "_");
            callback(null, `${Date.now()}-${safeName}`);
        }
    });
}

function mimeFilter(allowedPrefixes) {
    return (req, file, callback) => {
        const ok = allowedPrefixes.some((prefix) => file.mimetype.startsWith(prefix));
        if (ok) return callback(null, true);
        callback(new AppError(400, `Unsupported file type: ${file.mimetype}`));
    };
}

export const uploadImage = multer({
    storage: diskStorageFor("images"),
    fileFilter: mimeFilter(["image/"]),
    limits: { fileSize: 5 * 1024 * 1024 } // 5MB
});

export const uploadVideo = multer({
    storage: diskStorageFor("videos"),
    fileFilter: mimeFilter(["video/"]),
    limits: { fileSize: 500 * 1024 * 1024 } // 500MB
});

export const uploadDocument = multer({
    storage: diskStorageFor("documents"),
    fileFilter: mimeFilter(["application/pdf", "application/msword", "application/vnd.openxmlformats"]),
    limits: { fileSize: 20 * 1024 * 1024 } // 20MB
});

// Lesson attachments (slides/handouts/starter-code bundles) - same folder as
// uploadDocument (so buildFileUrl's kind-detection doesn't need a new branch)
// but also allows zip archives, which uploadDocument's filter rejects.
export const uploadLessonResource = multer({
    storage: diskStorageFor("documents"),
    fileFilter: mimeFilter(["application/pdf", "application/msword", "application/vnd.openxmlformats", "application/zip", "application/x-zip-compressed"]),
    limits: { fileSize: 20 * 1024 * 1024 } // 20MB
});

// Task attachments can legitimately be a video, PDF, or document (old project
// allowed the same mix via AllFileFilter.js) - route by mimetype into the
// matching folder instead of one undifferentiated bucket.
export const uploadTaskAttachment = multer({
    storage: multer.diskStorage({
        destination: (req, file, callback) => {
            const kind = file.mimetype.startsWith("video/") ? "videos" : "documents";
            const dir = path.join(UPLOADS_ROOT, kind);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            callback(null, dir);
        },
        filename: (req, file, callback) => {
            const safeName = file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, "_");
            callback(null, `${Date.now()}-${safeName}`);
        }
    }),
    limits: { fileSize: 500 * 1024 * 1024 }
});
