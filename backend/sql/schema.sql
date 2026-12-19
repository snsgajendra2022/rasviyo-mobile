-- Khana Khajana Blueprint v1.1 — MySQL 8/9 Production Schema

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  phone_e164 VARCHAR(20) NOT NULL UNIQUE,
  email VARCHAR(160) NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  password_hash VARCHAR(255) NULL,
  roles_json JSON NOT NULL,
  outlet_ids_json JSON NOT NULL,
  locale VARCHAR(8) NOT NULL DEFAULT 'en',
  marketing_opt_in TINYINT(1) NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'ACTIVE',
  mfa_enabled TINYINT(1) NOT NULL DEFAULT 0,
  mfa_secret VARCHAR(64) NULL,
  created_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sessions (
  token VARCHAR(128) PRIMARY KEY,
  refresh_token VARCHAR(128) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  expires_at VARCHAR(40) NOT NULL,
  revoked_at VARCHAR(40) NULL,
  INDEX idx_sessions_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS zones (
  id VARCHAR(64) PRIMARY KEY,
  city VARCHAR(80) NOT NULL,
  name VARCHAR(120) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  base_delivery_fee_minor INT NOT NULL,
  cod_enabled TINYINT(1) NOT NULL DEFAULT 1,
  max_cod_minor INT NOT NULL DEFAULT 150000
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS addresses (
  id VARCHAR(64) PRIMARY KEY,
  customer_id VARCHAR(64) NOT NULL,
  label VARCHAR(32) NOT NULL,
  line1 VARCHAR(255) NOT NULL,
  landmark VARCHAR(160) NULL,
  apartment_gate VARCHAR(120) NULL,
  city VARCHAR(80) NOT NULL,
  zone_id VARCHAR(64) NOT NULL,
  lat DOUBLE NOT NULL,
  lng DOUBLE NOT NULL,
  instructions VARCHAR(255) NULL,
  serviceable TINYINT(1) NOT NULL DEFAULT 1,
  version INT NOT NULL DEFAULT 1,
  INDEX idx_addr_customer (customer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS outlets (
  id VARCHAR(64) PRIMARY KEY,
  restaurant_id VARCHAR(64) NOT NULL,
  name VARCHAR(160) NOT NULL,
  city VARCHAR(80) NOT NULL,
  zone_id VARCHAR(64) NOT NULL,
  fssai_license VARCHAR(64) NOT NULL,
  is_open TINYINT(1) NOT NULL DEFAULT 1,
  pure_veg TINYINT(1) NOT NULL DEFAULT 0,
  source_class VARCHAR(40) NOT NULL,
  dine_in_enabled TINYINT(1) NOT NULL DEFAULT 0,
  payload_json JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS menu_items (
  id VARCHAR(64) PRIMARY KEY,
  outlet_id VARCHAR(64) NOT NULL,
  category_name VARCHAR(80) NOT NULL,
  name VARCHAR(160) NOT NULL,
  diet_label VARCHAR(16) NOT NULL,
  price_minor INT NOT NULL,
  available TINYINT(1) NOT NULL DEFAULT 1,
  payload_json JSON NOT NULL,
  INDEX idx_menu_outlet (outlet_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS coupons (
  code VARCHAR(40) PRIMARY KEY,
  funding_party VARCHAR(24) NOT NULL,
  min_spend_minor INT NOT NULL,
  used_count INT NOT NULL DEFAULT 0,
  max_uses INT NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  payload_json JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS orders (
  id VARCHAR(64) PRIMARY KEY,
  public_ref VARCHAR(32) NOT NULL UNIQUE,
  customer_id VARCHAR(64) NOT NULL,
  outlet_id VARCHAR(64) NOT NULL,
  order_state VARCHAR(32) NOT NULL,
  payment_state VARCHAR(32) NOT NULL,
  delivery_state VARCHAR(32) NOT NULL,
  payment_method VARCHAR(16) NOT NULL,
  total_minor INT NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_orders_customer (customer_id),
  INDEX idx_orders_outlet (outlet_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS reservations (
  id VARCHAR(64) PRIMARY KEY,
  public_ref VARCHAR(32) NOT NULL UNIQUE,
  customer_id VARCHAR(64) NOT NULL,
  outlet_id VARCHAR(64) NOT NULL,
  booking_date VARCHAR(16) NOT NULL,
  slot_label VARCHAR(24) NOT NULL,
  party_size INT NOT NULL,
  status VARCHAR(32) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_res_customer (customer_id),
  INDEX idx_res_outlet_date (outlet_id, booking_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS connector_connections (
  id VARCHAR(64) PRIMARY KEY,
  provider_key VARCHAR(80) NOT NULL,
  provider_name VARCHAR(160) NOT NULL,
  connector_class VARCHAR(40) NOT NULL,
  outlet_id VARCHAR(64) NOT NULL,
  endpoint_host VARCHAR(160) NOT NULL,
  status VARCHAR(24) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_conn_outlet (outlet_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS integration_conflicts (
  id VARCHAR(64) PRIMARY KEY,
  connection_id VARCHAR(64) NOT NULL,
  outlet_id VARCHAR(64) NOT NULL,
  type VARCHAR(48) NOT NULL,
  status VARCHAR(24) NOT NULL,
  payload_json JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ledger_journals (
  id VARCHAR(64) PRIMARY KEY,
  source_type VARCHAR(40) NOT NULL,
  source_id VARCHAR(64) NOT NULL,
  event_id VARCHAR(128) NOT NULL UNIQUE,
  posted_at VARCHAR(40) NOT NULL,
  payload_json JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS support_tickets (
  id VARCHAR(64) PRIMARY KEY,
  customer_id VARCHAR(64) NOT NULL,
  category VARCHAR(64) NOT NULL,
  status VARCHAR(24) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  payload_json JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  actor_id VARCHAR(64) NOT NULL,
  actor_role VARCHAR(32) NOT NULL,
  action VARCHAR(80) NOT NULL,
  object_id VARCHAR(64) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  payload_json JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS riders (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  name VARCHAR(120) NOT NULL,
  online TINYINT(1) NOT NULL DEFAULT 1,
  payload_json JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
