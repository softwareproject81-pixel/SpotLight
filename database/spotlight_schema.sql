-- =====================================================================
-- SpotLight: Hidden Gems & Travel Integration Platform
-- MySQL 8.0 database schema  |  Design version 1.0  |  7 Dec 2026
-- Source of truth: SDD v2.0 section 6 and the final ERD.
-- Run:  mysql -u root -p < spotlight_schema.sql
-- Then: mysql -u root -p spotlight < spotlight_seed.sql
-- Requires MySQL 8.0.16 or later (CHECK constraints are enforced).
-- =====================================================================

DROP DATABASE IF EXISTS spotlight;
CREATE DATABASE spotlight
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE spotlight;

-- ---------------------------------------------------------------------
-- 1. users : registered users and administrators
-- ---------------------------------------------------------------------
CREATE TABLE users (
  user_id        INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  username       VARCHAR(50)      NOT NULL,
  email          VARCHAR(100)     NOT NULL,
  password_hash  VARCHAR(255)     NOT NULL,
  role           ENUM('user','admin') NOT NULL DEFAULT 'user',
  created_at     DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_users PRIMARY KEY (user_id),
  CONSTRAINT uq_users_username UNIQUE (username),
  CONSTRAINT uq_users_email UNIQUE (email)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 2. categories : fixed list (Nature, Cafes, Parks, Cultural/Historical)
-- ---------------------------------------------------------------------
CREATE TABLE categories (
  category_id    INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  category_name  VARCHAR(50)      NOT NULL,
  CONSTRAINT pk_categories PRIMARY KEY (category_id),
  CONSTRAINT uq_categories_name UNIQUE (category_name)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 3. destinations : the published catalog (approved gems only)
-- ---------------------------------------------------------------------
CREATE TABLE destinations (
  destination_id    INT UNSIGNED   NOT NULL AUTO_INCREMENT,
  destination_name  VARCHAR(100)   NOT NULL,
  description       TEXT           NOT NULL,
  city              VARCHAR(100)   NOT NULL,
  category_id       INT UNSIGNED   NOT NULL,
  latitude          DECIMAL(10,7)  NOT NULL,
  longitude         DECIMAL(10,7)  NOT NULL,
  google_maps_link  VARCHAR(500)   NOT NULL,
  booking_link      VARCHAR(500)   NULL,
  image_url         VARCHAR(255)   NOT NULL,
  submitted_by      INT UNSIGNED   NULL,
  created_at        DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT pk_destinations PRIMARY KEY (destination_id),
  CONSTRAINT fk_destinations_category FOREIGN KEY (category_id)
    REFERENCES categories (category_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_destinations_submitted_by FOREIGN KEY (submitted_by)
    REFERENCES users (user_id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT chk_destinations_lat CHECK (latitude BETWEEN -90 AND 90),
  CONSTRAINT chk_destinations_lng CHECK (longitude BETWEEN -180 AND 180),
  INDEX idx_destinations_city (city),
  INDEX idx_destinations_category (category_id),
  FULLTEXT INDEX ftx_destinations_search (destination_name, description)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 4. reviews : one review (required rating + optional comment)
--              per user per destination
-- ---------------------------------------------------------------------
CREATE TABLE reviews (
  review_id       INT UNSIGNED     NOT NULL AUTO_INCREMENT,
  user_id         INT UNSIGNED     NOT NULL,
  destination_id  INT UNSIGNED     NOT NULL,
  rating          TINYINT UNSIGNED NOT NULL,
  comment         TEXT             NULL,
  review_date     DATETIME         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME         NULL,
  CONSTRAINT pk_reviews PRIMARY KEY (review_id),
  CONSTRAINT fk_reviews_user FOREIGN KEY (user_id)
    REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_reviews_destination FOREIGN KEY (destination_id)
    REFERENCES destinations (destination_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT uq_reviews_user_destination UNIQUE (user_id, destination_id),
  CONSTRAINT chk_reviews_rating CHECK (rating BETWEEN 1 AND 5),
  INDEX idx_reviews_destination (destination_id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 5. bookmarks : a user's favorite destinations
-- ---------------------------------------------------------------------
CREATE TABLE bookmarks (
  bookmark_id     INT UNSIGNED   NOT NULL AUTO_INCREMENT,
  user_id         INT UNSIGNED   NOT NULL,
  destination_id  INT UNSIGNED   NOT NULL,
  saved_date      DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT pk_bookmarks PRIMARY KEY (bookmark_id),
  CONSTRAINT fk_bookmarks_user FOREIGN KEY (user_id)
    REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_bookmarks_destination FOREIGN KEY (destination_id)
    REFERENCES destinations (destination_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT uq_bookmarks_user_destination UNIQUE (user_id, destination_id),
  INDEX idx_bookmarks_destination (destination_id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 6. location_submissions : "Add a Gem" staging area for moderation.
--    status flow: pending -> approved | rejected ; any edit -> pending
--    destination_id is set when the first approval publishes the gem.
-- ---------------------------------------------------------------------
CREATE TABLE location_submissions (
  submission_id     INT UNSIGNED   NOT NULL AUTO_INCREMENT,
  user_id           INT UNSIGNED   NOT NULL,
  destination_name  VARCHAR(100)   NOT NULL,
  description       TEXT           NOT NULL,
  city              VARCHAR(100)   NOT NULL,
  category_id       INT UNSIGNED   NOT NULL,
  latitude          DECIMAL(10,7)  NOT NULL,
  longitude         DECIMAL(10,7)  NOT NULL,
  google_maps_link  VARCHAR(500)   NULL,
  booking_link      VARCHAR(500)   NULL,
  image_url         VARCHAR(255)   NOT NULL,
  status            ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  reviewed_by       INT UNSIGNED   NULL,
  reviewed_at       DATETIME       NULL,
  destination_id    INT UNSIGNED   NULL,
  submission_date   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT pk_location_submissions PRIMARY KEY (submission_id),
  CONSTRAINT fk_submissions_user FOREIGN KEY (user_id)
    REFERENCES users (user_id) ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_submissions_category FOREIGN KEY (category_id)
    REFERENCES categories (category_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT fk_submissions_reviewed_by FOREIGN KEY (reviewed_by)
    REFERENCES users (user_id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT fk_submissions_destination FOREIGN KEY (destination_id)
    REFERENCES destinations (destination_id) ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT uq_submissions_destination UNIQUE (destination_id),
  CONSTRAINT chk_submissions_lat CHECK (latitude BETWEEN -90 AND 90),
  CONSTRAINT chk_submissions_lng CHECK (longitude BETWEEN -180 AND 180),
  INDEX idx_submissions_status (status),
  INDEX idx_submissions_user (user_id),
  INDEX idx_submissions_city_name (city, destination_name)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 7. sessions : login sessions (format used by express-mysql-session).
--    Managed by the session store only; the application never writes it.
-- ---------------------------------------------------------------------
CREATE TABLE sessions (
  session_id  VARCHAR(128) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  expires     INT UNSIGNED NOT NULL,
  data        MEDIUMTEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_bin,
  CONSTRAINT pk_sessions PRIMARY KEY (session_id)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- View: destination list with computed rating (average is never stored)
-- ---------------------------------------------------------------------
CREATE VIEW v_destination_summary AS
SELECT d.destination_id,
       d.destination_name,
       d.description,
       d.city,
       d.category_id,
       c.category_name,
       d.latitude,
       d.longitude,
       d.google_maps_link,
       d.booking_link,
       d.image_url,
       d.created_at,
       ROUND(COALESCE(AVG(r.rating), 0), 1) AS average_rating,
       COUNT(r.review_id)                   AS review_count
FROM destinations d
JOIN categories c      ON c.category_id = d.category_id
LEFT JOIN reviews r    ON r.destination_id = d.destination_id
GROUP BY d.destination_id, c.category_name;
