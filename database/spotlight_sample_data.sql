-- =====================================================================
-- OPTIONAL development sample data (fictional test records only).
-- Lets the Catalog, Reviews and Favorites modules be built before the
-- submission/moderation flow is finished. Do not load in production.
-- Run after spotlight_seed.sql.
-- Test user password for all sample users: User@2026
-- =====================================================================
USE spotlight;

INSERT INTO users (username, email, password_hash, role) VALUES
  ('test_user1', 'user1@spotlight.local', '$2b$10$89VIw8fNgVyXO7PpWqw4Y.0PK6TiKTyVDibEAXhyn0BXAnSMN9/MC', 'user'),
  ('test_user2', 'user2@spotlight.local', '$2b$10$89VIw8fNgVyXO7PpWqw4Y.0PK6TiKTyVDibEAXhyn0BXAnSMN9/MC', 'user');

INSERT INTO destinations
  (destination_name, description, city, category_id, latitude, longitude,
   google_maps_link, booking_link, image_url, submitted_by)
VALUES
  ('Sample Nature Spot', 'Test record for development. Replace with real approved gems.', 'Riyadh', 1,
   24.7135517, 46.6752957, 'https://www.google.com/maps/search/?api=1&query=24.7135517,46.6752957',
   NULL, '/uploads/sample-nature.jpg', NULL),
  ('Sample Cafe', 'Test record for development. Replace with real approved gems.', 'Dammam', 2,
   26.4206828, 50.0887943, 'https://www.google.com/maps/search/?api=1&query=26.4206828,50.0887943',
   'https://www.booking.com/', '/uploads/sample-cafe.jpg', NULL),
  ('Sample Park', 'Test record for development. Replace with real approved gems.', 'Jeddah', 3,
   21.4858110, 39.1925048, 'https://www.google.com/maps/search/?api=1&query=21.4858110,39.1925048',
   NULL, '/uploads/sample-park.jpg', NULL),
  ('Sample Heritage Site', 'Test record for development. Replace with real approved gems.', 'Al Khobar', 4,
   26.2172000, 50.1971000, 'https://www.google.com/maps/search/?api=1&query=26.2172000,50.1971000',
   NULL, '/uploads/sample-heritage.jpg', NULL);

INSERT INTO reviews (user_id, destination_id, rating, comment)
SELECT u.user_id, d.destination_id, 4, 'Sample review for testing.'
FROM users u JOIN destinations d
WHERE u.username = 'test_user1' AND d.destination_name = 'Sample Cafe';

INSERT INTO bookmarks (user_id, destination_id)
SELECT u.user_id, d.destination_id
FROM users u JOIN destinations d
WHERE u.username = 'test_user1' AND d.destination_name = 'Sample Nature Spot';

INSERT INTO location_submissions
  (user_id, destination_name, description, city, category_id, latitude, longitude, image_url)
SELECT user_id, 'Sample Pending Gem', 'Pending test submission for the admin queue.', 'Riyadh', 2,
       24.7000000, 46.7000000, '/uploads/sample-pending.jpg'
FROM users WHERE username = 'test_user2';
