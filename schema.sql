CREATE DATABASE IF NOT EXISTS momo_store CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE momo_store;

CREATE TABLE IF NOT EXISTS admins (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(60) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS settings (
  setting_key VARCHAR(80) PRIMARY KEY,
  setting_value TEXT NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS orders (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  order_code VARCHAR(24) NOT NULL UNIQUE,
  roblox_username VARCHAR(40) NOT NULL,
  robux_amount INT UNSIGNED NOT NULL,
  unit_price_usd DECIMAL(12,6) NOT NULL,
  total_usd DECIMAL(12,2) NOT NULL,
  total_khr BIGINT UNSIGNED NOT NULL,
  currency CHAR(3) NOT NULL,
  payment_method ENUM('ABA KHQR','ACLEDA KHQR','Wing KHQR') NOT NULL,
  payment_reference VARCHAR(100) DEFAULT NULL,
  proof_file VARCHAR(255) DEFAULT NULL,
  status ENUM('pending_payment','payment_review','paid','processing','completed','cancelled','refunded') NOT NULL DEFAULT 'pending_payment',
  admin_note VARCHAR(500) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_orders_status(status),
  INDEX idx_orders_username(roblox_username),
  INDEX idx_orders_created(created_at)
);

INSERT IGNORE INTO settings(setting_key, setting_value) VALUES
('store_name','Momo Store'),
('unit_price_usd','0.01'),
('usd_to_khr','4100'),
('currency_default','USD'),
('store_notice','Please pay only after checking your order details. Admin manually verifies payment.'),
('aba_qr_path',''),
('acleda_qr_path',''),
('wing_qr_path',''),
('support_telegram','');
