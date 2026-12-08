-- =====================================================================
-- SpotLight seed data  |  Design version 1.0  |  7 Dec 2026
-- Run after spotlight_schema.sql:  mysql -u root -p spotlight < spotlight_seed.sql
-- =====================================================================
USE spotlight;

-- Fixed category list (decision D6). IDs are relied on by the API docs.
INSERT INTO categories (category_id, category_name) VALUES
  (1, 'Nature'),
  (2, 'Cafes'),
  (3, 'Parks'),
  (4, 'Cultural/Historical');

-- First administrator (decision D17).
-- Development password: Admin@2026   (bcrypt, cost 10)
-- CHANGE THIS PASSWORD before any shared or public deployment.
INSERT INTO users (username, email, password_hash, role) VALUES
  ('admin', 'admin@spotlight.local',
   '$2b$10$Zi9HfZ3T3aC1PfqrgPBO0eFtGPEAmW.Ftf071BN4i6mvCeICJcbYm', 'admin');
