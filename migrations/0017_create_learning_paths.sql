-- Admin-curated "specializations": an ordered bundle of existing published
-- courses. Joining a path auto-enrolls the student in every free course it
-- contains (a priced course is left for the student to pay for separately,
-- same as joining it directly - see learningPaths.controller.js enrollInPath).
-- Completing every course in the path issues a combined specialization
-- certificate (specialization_certificates), separate from each course's own
-- certificate. No FK constraints (app-layer cascade, matches every other
-- table in this schema).
CREATE TABLE IF NOT EXISTS learning_paths (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    slug VARCHAR(255) NOT NULL UNIQUE,
    description VARCHAR(2000) NULL,
    thumbnail_url VARCHAR(500) NULL,
    status ENUM('draft', 'published') NOT NULL DEFAULT 'draft',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS learning_path_courses (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    learning_path_id BIGINT UNSIGNED NOT NULL,
    course_id BIGINT UNSIGNED NOT NULL,
    position INT NOT NULL DEFAULT 0,
    UNIQUE KEY uq_path_course (learning_path_id, course_id),
    KEY idx_learning_path_courses_path_id (learning_path_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS learning_path_enrollments (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    learning_path_id BIGINT UNSIGNED NOT NULL,
    student_id BIGINT UNSIGNED NOT NULL,
    status ENUM('active', 'completed') NOT NULL DEFAULT 'active',
    enrolled_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at DATETIME NULL,
    UNIQUE KEY uq_path_enrollment (learning_path_id, student_id),
    KEY idx_learning_path_enrollments_student_id (student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS specialization_certificates (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    learning_path_id BIGINT UNSIGNED NOT NULL,
    student_id BIGINT UNSIGNED NOT NULL,
    certificate_number VARCHAR(100) NOT NULL UNIQUE,
    pdf_url VARCHAR(500) NOT NULL,
    issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_specialization_certificate (learning_path_id, student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
