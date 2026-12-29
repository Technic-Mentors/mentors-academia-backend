/**
 * Builds a full, directly-usable URL for an uploaded file from the current
 * request's own host - works unmodified in local dev and in production
 * without a separate "public asset host" env var.
 */
export function buildFileUrl(req, file) {
    if (!file) return null;
    const kind = file.destination.includes("videos") ? "videos" : file.destination.includes("documents") ? "documents" : "images";
    return `${req.protocol}://${req.get("host")}/uploads/${kind}/${file.filename}`;
}

/**
 * The Mentors Academia logo, used as the default course thumbnail whenever an
 * instructor hasn't uploaded their own (never overwrites a real upload - the
 * caller only reaches for this when there's no req.file at all).
 */
export function getDefaultCourseThumbnailUrl() {
    return `${process.env.BACKEND_PUBLIC_URL}/uploads/images/mentors-logo-default.png`;
}
