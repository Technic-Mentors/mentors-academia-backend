-- Singleton row admins edit to control who "signs" every certificate (name,
-- title, and an optional uploaded signature image) - no FK, single fixed id.
CREATE TABLE IF NOT EXISTS certificate_settings (
    id TINYINT UNSIGNED PRIMARY KEY DEFAULT 1,
    signer_name VARCHAR(150) NOT NULL DEFAULT 'Mentors Academia',
    signer_title VARCHAR(150) NOT NULL DEFAULT 'Authorized Signature',
    signature_image_url VARCHAR(500) NULL,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO certificate_settings (id) VALUES (1);
