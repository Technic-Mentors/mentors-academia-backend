-- Student-submitted testimonials for the public Home page. No FK to users,
-- consistent with the rest of the schema (app-layer refs only, see
-- instructor_profiles for the same approve/reject-status pattern).
CREATE TABLE IF NOT EXISTS testimonials (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    student_id BIGINT UNSIGNED NOT NULL,
    message TEXT NOT NULL,
    rating TINYINT UNSIGNED NULL,
    status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
    reviewed_by BIGINT UNSIGNED NULL,
    reviewed_at DATETIME NULL,
    rejection_reason VARCHAR(500) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_testimonials_student_id (student_id),
    KEY idx_testimonials_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
