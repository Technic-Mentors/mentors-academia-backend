-- A structured, numeric estimate of how long a course takes (duration_text
-- stays as the free-text display label, e.g. "6 weeks") plus per-enrollment
-- tracking of how much time a student has actually spent studying - both
-- feed into the certificate-eligibility check alongside lesson completion
-- and quizzes (see enrollments.controller.js checkAndMaybeIssueCertificate).
ALTER TABLE courses ADD COLUMN duration_hours DECIMAL(6,1) NULL AFTER duration_text;

ALTER TABLE enrollments ADD COLUMN time_spent_minutes INT UNSIGNED NOT NULL DEFAULT 0 AFTER status;
ALTER TABLE enrollments ADD COLUMN last_tracked_at DATETIME NULL AFTER time_spent_minutes;
