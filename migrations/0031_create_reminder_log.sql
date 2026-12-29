-- Guards the reminders job (backend/jobs/reminders.js) against sending the
-- same reminder twice - a nodemon restart (or any other re-run) re-checks
-- everyone, so this table is what actually makes a day's reminders
-- idempotent, not the job's own in-memory state.
-- No FK constraints (app-layer cascade, matches every other table here).
CREATE TABLE IF NOT EXISTS reminder_log (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    student_id BIGINT UNSIGNED NOT NULL,
    reminder_key VARCHAR(60) NOT NULL,
    period_key VARCHAR(20) NOT NULL,
    sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_reminder_log_student_key_period (student_id, reminder_key, period_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
