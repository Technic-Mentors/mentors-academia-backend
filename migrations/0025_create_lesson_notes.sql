-- Private per-student notes inside a lesson - never visible to anyone but
-- the student who wrote them (not even the instructor). See
-- lessonNotes.controller.js for the ownership check.
-- No FK constraints (app-layer cascade, matches every other table here).
CREATE TABLE IF NOT EXISTS lesson_notes (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    student_id BIGINT UNSIGNED NOT NULL,
    lesson_id BIGINT UNSIGNED NOT NULL,
    body VARCHAR(4000) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_lesson_notes_student_lesson (student_id, lesson_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
