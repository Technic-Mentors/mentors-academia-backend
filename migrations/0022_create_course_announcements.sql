-- Instructor-to-enrolled-students announcements per course. Posting one
-- bulk-notifies every approved/completed enrollment via notifyUsers - see
-- announcements.controller.js createAnnouncement.
-- No FK constraints (app-layer cascade, matches every other table here).
CREATE TABLE IF NOT EXISTS course_announcements (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    course_id BIGINT UNSIGNED NOT NULL,
    instructor_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(255) NOT NULL,
    message VARCHAR(2000) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_course_announcements_course_id (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
