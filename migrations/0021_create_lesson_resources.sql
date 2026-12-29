-- Downloadable attachments per lesson (slides/PDFs/zips) an instructor can
-- attach, separate from the lesson's own video - see resources.controller.js.
-- No FK constraints (app-layer cascade, matches every other table here).
CREATE TABLE IF NOT EXISTS lesson_resources (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    lesson_id BIGINT UNSIGNED NOT NULL,
    title VARCHAR(255) NOT NULL,
    file_url VARCHAR(500) NOT NULL,
    file_size INT UNSIGNED NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_lesson_resources_lesson_id (lesson_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
