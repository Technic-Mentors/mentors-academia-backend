-- Peer-reviewed assignments: an instructor opts a task into peer review
-- (tasks.is_peer_reviewed). When a student submits such a task, 2 random
-- other enrolled classmates are auto-assigned as reviewers (see
-- peerReviews.controller.js assignReviewers). Reviews are double-blind -
-- the reviewer is never shown the submitter's name, and the submitter is
-- never shown the reviewer's name - only the instructor (who still enters
-- the one official grade in task_results, unchanged) can see both sides.
-- No FK constraints (app-layer cascade, matches every other table here).
ALTER TABLE tasks ADD COLUMN is_peer_reviewed TINYINT(1) NOT NULL DEFAULT 0 AFTER total_marks;

CREATE TABLE IF NOT EXISTS task_peer_reviews (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    task_id BIGINT UNSIGNED NOT NULL,
    submission_id BIGINT UNSIGNED NOT NULL,
    reviewer_student_id BIGINT UNSIGNED NOT NULL,
    score DECIMAL(6,2) NULL,
    feedback VARCHAR(2000) NULL,
    assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    submitted_at DATETIME NULL,
    UNIQUE KEY uq_peer_review_submission_reviewer (submission_id, reviewer_student_id),
    KEY idx_peer_reviews_task_id (task_id),
    KEY idx_peer_reviews_reviewer (reviewer_student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
