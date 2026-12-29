-- Per-lesson Q&A: any enrolled student (or the course's instructor/admin)
-- can ask a question on a lesson, and any enrolled student or the
-- instructor/admin can answer it - a lightweight community Q&A, not a
-- full forum. No FK constraints (app-layer cascade, matches every other
-- table in this schema) - see courses.controller.js deleteLesson/deleteModule.
CREATE TABLE IF NOT EXISTS lesson_questions (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    lesson_id BIGINT UNSIGNED NOT NULL,
    course_id BIGINT UNSIGNED NOT NULL,
    author_id BIGINT UNSIGNED NOT NULL,
    body VARCHAR(2000) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_lesson_questions_lesson_id (lesson_id),
    KEY idx_lesson_questions_course_id (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS lesson_answers (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    question_id BIGINT UNSIGNED NOT NULL,
    author_id BIGINT UNSIGNED NOT NULL,
    body VARCHAR(2000) NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_lesson_answers_question_id (question_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
