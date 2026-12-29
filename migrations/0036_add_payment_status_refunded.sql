-- A refunded enrollment is deliberately NOT in hasCourseAccess()'s
-- payment_status allow-list (enrollments.queries.js) - the moment this is
-- set, course access is revoked through the exact same gate every other
-- access check already goes through, no parallel check needed.
ALTER TABLE enrollments MODIFY COLUMN payment_status
    ENUM('not_required','pending','approved','rejected','refunded') NOT NULL DEFAULT 'not_required';
