-- Manual proof-of-payment model: admin sets a course price and their own
-- bank details/QR code; a student who enrolls in a paid course uploads a
-- payment screenshot, and an admin reviews and approves/rejects it. Course
-- access is gated on payment_status alongside the existing enrollment status
-- (see backend/modules/enrollments/enrollments.queries.js hasCourseAccess).

ALTER TABLE courses ADD COLUMN price DECIMAL(10,2) NULL AFTER capacity;

ALTER TABLE enrollments ADD COLUMN payment_status ENUM('not_required','pending','approved','rejected') NOT NULL DEFAULT 'not_required' AFTER status;
ALTER TABLE enrollments ADD COLUMN payment_proof_url VARCHAR(500) NULL AFTER payment_status;
ALTER TABLE enrollments ADD COLUMN payment_reviewed_by BIGINT UNSIGNED NULL AFTER payment_proof_url;
ALTER TABLE enrollments ADD COLUMN payment_reviewed_at DATETIME NULL AFTER payment_reviewed_by;
ALTER TABLE enrollments ADD COLUMN payment_rejection_reason VARCHAR(500) NULL AFTER payment_reviewed_at;
ALTER TABLE enrollments ADD KEY idx_enrollments_payment_status (payment_status);

CREATE TABLE IF NOT EXISTS payment_settings (
    id TINYINT UNSIGNED PRIMARY KEY DEFAULT 1,
    bank_details TEXT NULL,
    qr_image_url VARCHAR(500) NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO payment_settings (id) VALUES (1);
