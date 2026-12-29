-- A curated subset of a student's own task_submissions, each with an
-- optional portfolio-specific note and a public/private toggle for sharing.
-- No FK constraints (app-layer cascade, matches every other table here).
CREATE TABLE IF NOT EXISTS portfolio_items (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    student_id BIGINT UNSIGNED NOT NULL,
    submission_id BIGINT UNSIGNED NOT NULL,
    note VARCHAR(1000) NULL,
    is_public TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_portfolio_items_submission (student_id, submission_id),
    KEY idx_portfolio_items_student_id (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
