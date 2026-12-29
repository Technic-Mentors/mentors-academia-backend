-- Small additive gap closed for the existing per-lesson quiz system too (not
-- just the new practice-quiz sibling): an optional rationale shown after a
-- student submits an attempt, alongside the correct/incorrect marking that
-- already exists - see quizzes.controller.js submitAttempt.
ALTER TABLE quiz_options ADD COLUMN explanation VARCHAR(1000) NULL AFTER is_correct;
