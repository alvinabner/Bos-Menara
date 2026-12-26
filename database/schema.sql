-- ============================================================================
-- BOS MENARA — Skema Database MySQL (MySQL 8+ / MariaDB 10.4+)
-- Impor file ini via phpMyAdmin, MySQL Workbench, atau CLI:
--   mysql -u root -p < database/schema.sql
-- ============================================================================

CREATE DATABASE IF NOT EXISTS bos_menara
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE bos_menara;

-- 1. Tabel akun pemain (Login Google + UID unik + Nama Menara)
CREATE TABLE IF NOT EXISTS users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  uid VARCHAR(16) NOT NULL UNIQUE COMMENT 'Unique ID ramah pemain untuk add friend, misal: BM-8F4K2A',
  google_sub VARCHAR(128) NOT NULL UNIQUE COMMENT 'Subject ID unik dari akun Google',
  email VARCHAR(191) NOT NULL,
  display_name VARCHAR(120) NOT NULL,
  avatar_url VARCHAR(512) NULL,
  tower_name VARCHAR(64) NULL COMMENT 'Diisi saat pemain pertama kali masuk',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_users_uid (uid),
  INDEX idx_users_tower_name (tower_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Tabel progres & save game pemain
CREATE TABLE IF NOT EXISTS player_saves (
  user_id BIGINT UNSIGNED PRIMARY KEY,
  cash DOUBLE NOT NULL DEFAULT 12000,
  total_earned DOUBLE NOT NULL DEFAULT 12000,
  max_built_floor INT UNSIGNED NOT NULL DEFAULT 1,
  width_tier TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '1=4 ruko, 2=8 ruko, 3=12 ruko',
  ruko_per_floor TINYINT UNSIGNED NOT NULL DEFAULT 4,
  parking_width_level TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '1..4 (4..10 mobil per lantai)',
  parking_height_level TINYINT UNSIGNED NOT NULL DEFAULT 1 COMMENT '1..6 tingkat parkir',
  happiness DECIMAL(5,2) NOT NULL DEFAULT 78.00,
  total_visitors_served BIGINT UNSIGNED NOT NULL DEFAULT 0,
  total_cars_served BIGINT UNSIGNED NOT NULL DEFAULT 0,
  income_per_sec DOUBLE NOT NULL DEFAULT 0,
  occupied_slots INT UNSIGNED NOT NULL DEFAULT 0,
  state_json LONGTEXT NOT NULL COMMENT 'Data penuh lantai, ruko, stand, lift, eskalator, milestone',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_saves_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_saves_floor (max_built_floor DESC, total_earned DESC)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Tabel pertemanan berdasarkan UID
CREATE TABLE IF NOT EXISTS friendships (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  friend_user_id BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_friendship (user_id, friend_user_id),
  CONSTRAINT fk_friend_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_friend_target FOREIGN KEY (friend_user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT chk_not_self CHECK (user_id <> friend_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. View opsional: Peringkat Menara Terbaik
CREATE OR REPLACE VIEW tower_leaderboard AS
SELECT
  u.uid,
  u.tower_name,
  u.display_name,
  u.avatar_url,
  s.max_built_floor,
  s.ruko_per_floor,
  s.parking_width_level,
  s.parking_height_level,
  s.happiness,
  s.income_per_sec,
  s.total_earned,
  s.occupied_slots,
  s.updated_at
FROM users u
INNER JOIN player_saves s ON s.user_id = u.id
WHERE u.tower_name IS NOT NULL
ORDER BY s.max_built_floor DESC, s.total_earned DESC;
