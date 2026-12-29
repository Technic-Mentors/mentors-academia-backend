-- Optional grading rubrics for a task - when a task has criteria defined
-- here, gradeSubmission (tasks.controller.js) accepts a per-criterion score
-- alongside the existing single obtained_marks number (which must still
-- equal the sum of the criterion scores); a task with no criteria rows
-- grades exactly as it always has - zero behavior change for existing tasks.
-- No FK constraints (app-layer cascade, matches every other table here).
CREATE TABLE IF NOT EXISTS task_rubric_criteria (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    task_id BIGINT UNSIGNED NOT NULL,
    label VARCHAR(255) NOT NULL,
    max_marks SMALLINT UNSIGNED NOT NULL,
    position INT NOT NULL DEFAULT 0,
    KEY idx_task_rubric_criteria_task_id (task_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS task_result_criterion_scores (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    task_id BIGINT UNSIGNED NOT NULL,
    student_id BIGINT UNSIGNED NOT NULL,
    criterion_id BIGINT UNSIGNED NOT NULL,
    score SMALLINT UNSIGNED NOT NULL,
    feedback VARCHAR(1000) NULL,
    UNIQUE KEY uq_criterion_score (task_id, student_id, criterion_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
