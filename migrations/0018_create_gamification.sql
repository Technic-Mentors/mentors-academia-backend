-- Daily study streaks + a fixed, system-awarded badge catalog (no admin
-- configuration - see gamification.badges.js for the actual rules). Both are
-- driven entirely by data this app already tracks (lesson completion, quiz
-- attempts, certificates) - see gamification.controller.js recordActivity,
-- called from enrollments.controller.js (completeLesson/trackTime) and
-- quizzes.controller.js (submitAttempt).
CREATE TABLE IF NOT EXISTS student_streaks (
    student_id BIGINT UNSIGNED PRIMARY KEY,
    current_streak INT UNSIGNED NOT NULL DEFAULT 0,
    longest_streak INT UNSIGNED NOT NULL DEFAULT 0,
    last_activity_date DATE NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS student_badges (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    student_id BIGINT UNSIGNED NOT NULL,
    badge_key VARCHAR(100) NOT NULL,
    earned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_student_badge (student_id, badge_key),
    KEY idx_student_badges_student_id (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
