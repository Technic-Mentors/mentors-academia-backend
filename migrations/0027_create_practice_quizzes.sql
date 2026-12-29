-- A sibling to the existing per-lesson `quizzes` system, decoupled from any
-- one lesson. `kind` distinguishes two uses of the same mechanism rather than
-- building two parallel schemas:
--   'skill_assessment' - tied to a category, student can test themselves
--                        before/after studying that topic (course_id NULL).
--   'practice_test'    - tied to a course, unlimited practice attempts with
--                        explanations shown (category_id NULL).
-- No FK constraints (app-layer cascade, matches every other table here).
CREATE TABLE IF NOT EXISTS practice_quizzes (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    kind ENUM('skill_assessment','practice_test') NOT NULL,
    category_id BIGINT UNSIGNED NULL,
    course_id BIGINT UNSIGNED NULL,
    title VARCHAR(255) NOT NULL,
    description VARCHAR(1000) NULL,
    created_by BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_practice_quizzes_category (category_id),
    KEY idx_practice_quizzes_course (course_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS practice_quiz_questions (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    quiz_id BIGINT UNSIGNED NOT NULL,
    question_text VARCHAR(1000) NOT NULL,
    position INT NOT NULL DEFAULT 0,
    KEY idx_practice_quiz_questions_quiz_id (quiz_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS practice_quiz_options (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    question_id BIGINT UNSIGNED NOT NULL,
    option_text VARCHAR(500) NOT NULL,
    is_correct TINYINT(1) NOT NULL DEFAULT 0,
    explanation VARCHAR(1000) NULL,
    position INT NOT NULL DEFAULT 0,
    KEY idx_practice_quiz_options_question_id (question_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS practice_quiz_attempts (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    quiz_id BIGINT UNSIGNED NOT NULL,
    student_id BIGINT UNSIGNED NOT NULL,
    score TINYINT UNSIGNED NOT NULL,
    submitted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_practice_quiz_attempts_quiz_id (quiz_id),
    KEY idx_practice_quiz_attempts_student_id (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
