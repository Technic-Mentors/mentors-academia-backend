-- A student's "save for later" list. No FK constraints (app-layer, matches
-- every other table in this schema).
CREATE TABLE IF NOT EXISTS wishlists (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    student_id BIGINT UNSIGNED NOT NULL,
    course_id BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_wishlist_student_course (student_id, course_id),
    KEY idx_wishlists_student_id (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
