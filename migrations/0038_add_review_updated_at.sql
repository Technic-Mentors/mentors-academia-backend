-- Lets the UI show "edited" on a review a student has updated since they
-- first posted it (see reviews.controller.js updateReview).
ALTER TABLE reviews ADD COLUMN updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at;
