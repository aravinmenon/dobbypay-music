-- Phase 1: Security & stability (DobbyPay Music)
-- Run automatically via initDatabase(); safe to re-run (IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS auth_refresh_tokens (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  device_id VARCHAR(64) NOT NULL,
  token_hash VARCHAR(128) NOT NULL,
  user_agent VARCHAR(512) DEFAULT NULL,
  ip_address VARCHAR(64) DEFAULT NULL,
  expires_at DATETIME NOT NULL,
  revoked_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_refresh_user (user_id),
  INDEX idx_refresh_device (device_id),
  UNIQUE KEY uniq_refresh_hash (token_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS auth_devices (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  device_id VARCHAR(64) NOT NULL,
  device_name VARCHAR(128) DEFAULT 'Unknown device',
  platform VARCHAR(64) DEFAULT 'web',
  user_agent VARCHAR(512) DEFAULT NULL,
  last_ip VARCHAR(64) DEFAULT NULL,
  last_seen_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_user_device (user_id, device_id),
  INDEX idx_devices_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS auth_otp_codes (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id INT DEFAULT NULL,
  identifier VARCHAR(128) NOT NULL,
  purpose VARCHAR(32) NOT NULL DEFAULT 'password_reset',
  code_hash VARCHAR(128) NOT NULL,
  channel VARCHAR(16) NOT NULL DEFAULT 'email',
  attempts INT NOT NULL DEFAULT 0,
  expires_at DATETIME NOT NULL,
  consumed_at DATETIME DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_otp_ident (identifier, purpose),
  INDEX idx_otp_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  actor_user_id INT DEFAULT NULL,
  actor_name VARCHAR(128) DEFAULT NULL,
  actor_role VARCHAR(32) DEFAULT NULL,
  action VARCHAR(64) NOT NULL,
  target_user_id INT DEFAULT NULL,
  target_email VARCHAR(128) DEFAULT NULL,
  meta_json JSON DEFAULT NULL,
  ip_address VARCHAR(64) DEFAULT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_actor (actor_user_id),
  INDEX idx_audit_target (target_user_id),
  INDEX idx_audit_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
