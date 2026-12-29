-- A student's request to refund a paid enrollment - mirrors the existing
-- payment-proof approve/reject review pattern. No FK constraints (app-layer
-- cascade, matches every other table here). No uniqueness constraint on
-- enrollment_id: a rejected request can be re-submitted, same as payment
-- proof resubmission after a rejection - the controller enforces "at most
-- one pending request per enrollment" instead.
CREATE TABLE IF NOT EXISTS refund_requests (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    enrollment_id BIGINT UNSIGNED NOT NULL,
    student_id BIGINT UNSIGNED NOT NULL,
    course_id BIGINT UNSIGNED NOT NULL,
    reason VARCHAR(1000) NOT NULL,
    status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
    reviewed_by BIGINT UNSIGNED NULL,
    reviewed_at DATETIME NULL,
    rejection_reason VARCHAR(1000) NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_refund_requests_enrollment_id (enrollment_id),
    KEY idx_refund_requests_student_id (student_id),
    KEY idx_refund_requests_course_id (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
