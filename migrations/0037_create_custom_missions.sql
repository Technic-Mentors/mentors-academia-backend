-- Admin-creatable missions, additive to the fixed built-in catalog in
-- gamification/missions.js (daily-lesson/weekly-quiz/weekly-task). An admin
-- picks a metric (one of the same raw counts the built-ins already use) and
-- a goal/points/period - this parameterizes the existing mechanism instead
-- of inventing an arbitrary rule engine. Completions are still recorded in
-- the existing student_mission_completions table, keyed as "custom-{id}" so
-- there's no collision with the built-in mission keys.
-- No FK constraints (app-layer cascade, matches every other table here).
CREATE TABLE IF NOT EXISTS custom_missions (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description VARCHAR(500) NOT NULL,
    metric ENUM('lessons_completed','quizzes_passed','tasks_submitted') NOT NULL,
    period ENUM('daily','weekly') NOT NULL,
    goal SMALLINT UNSIGNED NOT NULL,
    points SMALLINT UNSIGNED NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_by BIGINT UNSIGNED NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    KEY idx_custom_missions_is_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
