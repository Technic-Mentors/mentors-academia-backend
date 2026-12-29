-- A waitlisted student is just an enrollment row with status='waitlisted' -
-- reuses the existing UNIQUE(student_id, course_id) dedup and
-- reactivateEnrollment machinery instead of a separate table. Excluded from
-- countApprovedEnrollments (only counts approved/completed), so capacity
-- logic needs no change - see enrollments.controller.js enroll/cancelEnrollment.
ALTER TABLE enrollments MODIFY COLUMN status
    ENUM('pending','approved','rejected','cancelled','completed','waitlisted') NOT NULL DEFAULT 'pending';
