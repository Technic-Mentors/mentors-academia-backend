-- Optional scheduled lesson release ("drip content") - NULL means the
-- lesson is available immediately once enrolled, exactly as before. See
-- enrollments.controller.js completeLesson and quizzes.controller.js
-- submitAttempt for the server-side gate (not just hidden in the UI).
ALTER TABLE lessons ADD COLUMN release_at DATETIME NULL AFTER is_preview;
