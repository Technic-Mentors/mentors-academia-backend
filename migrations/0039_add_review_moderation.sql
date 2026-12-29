-- Course reviews gain the same pending/approved/rejected moderation
-- workflow testimonials already have (see testimonials table) - a new
-- review no longer shows on the public course page until an admin approves
-- it; editing a review resets it to pending so the edited text is also
-- reviewed (see reviews.controller.js updateReview).
ALTER TABLE reviews ADD COLUMN status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending' AFTER comment;
ALTER TABLE reviews ADD COLUMN reviewed_by BIGINT UNSIGNED NULL AFTER status;
ALTER TABLE reviews ADD COLUMN reviewed_at DATETIME NULL AFTER reviewed_by;
ALTER TABLE reviews ADD COLUMN rejection_reason VARCHAR(500) NULL AFTER reviewed_at;

-- Every review that already existed was already live under the old
-- no-moderation model - grandfather them in as approved so this migration
-- doesn't retroactively hide real reviews already shown on course pages.
UPDATE reviews SET status = 'approved', reviewed_at = created_at WHERE status = 'pending';
