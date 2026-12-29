-- Udemy-style "free preview" lessons: visible (with video) to anyone on the
-- public course page, without needing to enroll.
ALTER TABLE lessons ADD COLUMN is_preview TINYINT(1) NOT NULL DEFAULT 0 AFTER status;
