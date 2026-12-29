-- Daily/weekly missions - a fixed catalog (same predefined-rules approach as
-- badges.js), each check computed live from existing tables (lesson_progress,
-- quiz_attempts, task_submissions), never duplicate-tracked. This table only
-- records a one-time completion+point-award per student per mission per
-- period (period_key = "2026-12-28" for daily, "2026-W52" for weekly), so
-- recordActivity can safely re-check every time without double-awarding.
-- No FK constraints (app-layer cascade, matches every other table here).
CREATE TABLE IF NOT EXISTS student_mission_completions (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    student_id BIGINT UNSIGNED NOT NULL,
    mission_key VARCHAR(60) NOT NULL,
    period_key VARCHAR(20) NOT NULL,
    points_awarded SMALLINT UNSIGNED NOT NULL,
    completed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_student_mission_period (student_id, mission_key, period_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- A simple cumulative points ledger - didn't exist before missions.
CREATE TABLE IF NOT EXISTS student_points (
    student_id BIGINT UNSIGNED PRIMARY KEY,
    points INT UNSIGNED NOT NULL DEFAULT 0,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
