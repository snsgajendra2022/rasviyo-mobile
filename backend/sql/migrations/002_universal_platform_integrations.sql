-- Migration 002: Khana Khajana Universal Platform Integration & Global Geography Schema
-- Preserves existing MySQL 8/9 tables from sql/schema.sql and adds all 47 marketplace integration entities.

CREATE TABLE IF NOT EXISTS countries (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL DEFAULT 'tenant_kk_in',
  name VARCHAR(120) NOT NULL,
  code VARCHAR(8) NOT NULL UNIQUE,
  currency VARCHAR(8) NOT NULL,
  currency_symbol VARCHAR(8) NOT NULL,
  calling_code VARCHAR(12) NOT NULL,
  default_language VARCHAR(12) NOT NULL DEFAULT 'en',
  timezone VARCHAR(64) NOT NULL,
  tax_rate_bps INT NOT NULL DEFAULT 500,
  active TINYINT(1) NOT NULL DEFAULT 1,
  payload_json JSON NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_countries_tenant_active (tenant_id, active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS states (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL DEFAULT 'tenant_kk_in',
  country_id VARCHAR(64) NOT NULL,
  name VARCHAR(120) NOT NULL,
  code VARCHAR(16) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  payload_json JSON NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_states_country (country_id, active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS districts (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL DEFAULT 'tenant_kk_in',
  country_id VARCHAR(64) NOT NULL,
  state_id VARCHAR(64) NOT NULL,
  name VARCHAR(120) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  payload_json JSON NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_districts_state (state_id, active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cities (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL DEFAULT 'tenant_kk_in',
  country_id VARCHAR(64) NOT NULL,
  state_id VARCHAR(64) NOT NULL,
  district_id VARCHAR(64) NOT NULL,
  name VARCHAR(120) NOT NULL,
  lat DOUBLE NOT NULL,
  lng DOUBLE NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  payload_json JSON NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_cities_state (state_id, active),
  INDEX idx_cities_geo (lat, lng)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS localities (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL DEFAULT 'tenant_kk_in',
  city_id VARCHAR(64) NOT NULL,
  name VARCHAR(140) NOT NULL,
  pin_code VARCHAR(16) NOT NULL,
  lat DOUBLE NOT NULL,
  lng DOUBLE NOT NULL,
  delivery_zone_id VARCHAR(64) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  payload_json JSON NOT NULL,
  INDEX idx_localities_city_pin (city_id, pin_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS postal_codes (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL DEFAULT 'tenant_kk_in',
  code VARCHAR(16) NOT NULL,
  city_id VARCHAR(64) NOT NULL,
  locality_id VARCHAR(64) NOT NULL,
  delivery_zone_id VARCHAR(64) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uk_postal_tenant_code (tenant_id, code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS delivery_zones (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL DEFAULT 'tenant_kk_in',
  city_id VARCHAR(64) NOT NULL,
  name VARCHAR(140) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  payload_json JSON NOT NULL,
  INDEX idx_dz_city (city_id, active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_integrations (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL DEFAULT 'tenant_kk_in',
  code VARCHAR(64) NOT NULL,
  name VARCHAR(160) NOT NULL,
  category VARCHAR(48) NOT NULL,
  adapter_key VARCHAR(64) NOT NULL,
  is_sandbox TINYINT(1) NOT NULL DEFAULT 1,
  authorization_status VARCHAR(32) NOT NULL,
  status VARCHAR(32) NOT NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  maintenance_mode TINYINT(1) NOT NULL DEFAULT 0,
  payload_json JSON NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uk_platform_tenant_code (tenant_id, code),
  INDEX idx_platform_status (status, enabled)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_credentials (
  id VARCHAR(64) PRIMARY KEY,
  platform_id VARCHAR(64) NOT NULL,
  key_ref VARCHAR(160) NOT NULL,
  auth_method VARCHAR(40) NOT NULL,
  status VARCHAR(24) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_pcred_platform (platform_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_capabilities (
  id VARCHAR(64) PRIMARY KEY,
  platform_id VARCHAR(64) NOT NULL,
  capability_key VARCHAR(48) NOT NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uk_pcap (platform_id, capability_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_api_configurations (
  platform_id VARCHAR(64) PRIMARY KEY,
  base_url VARCHAR(255) NOT NULL,
  api_version VARCHAR(24) NOT NULL,
  payload_json JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_location_mappings (
  id VARCHAR(64) PRIMARY KEY,
  platform_id VARCHAR(64) NOT NULL,
  payload_json JSON NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_ploc_platform (platform_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_webhooks (
  id VARCHAR(64) PRIMARY KEY,
  platform_id VARCHAR(64) NOT NULL,
  webhook_url VARCHAR(255) NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  payload_json JSON NOT NULL,
  INDEX idx_pwh_platform (platform_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_rate_limits (
  platform_id VARCHAR(64) PRIMARY KEY,
  limit_per_minute INT NOT NULL,
  circuit_breaker_state VARCHAR(24) NOT NULL,
  payload_json JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS integration_adapters (
  adapter_key VARCHAR(64) PRIMARY KEY,
  display_name VARCHAR(160) NOT NULL,
  is_sandbox TINYINT(1) NOT NULL DEFAULT 1,
  manifest_json JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS integration_health_checks (
  id VARCHAR(64) PRIMARY KEY,
  platform_id VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL,
  latency_ms INT NOT NULL,
  checked_at VARCHAR(40) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_ihc_platform (platform_id, checked_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS integration_sync_jobs (
  id VARCHAR(64) PRIMARY KEY,
  platform_id VARCHAR(64) NOT NULL,
  sync_type VARCHAR(32) NOT NULL,
  state VARCHAR(24) NOT NULL,
  started_at VARCHAR(40) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_isj_platform (platform_id, state)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS integration_sync_logs (
  id VARCHAR(64) PRIMARY KEY,
  platform_id VARCHAR(64) NOT NULL,
  level VARCHAR(16) NOT NULL,
  operation VARCHAR(64) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_isl_platform (platform_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS integration_errors (
  id VARCHAR(64) PRIMARY KEY,
  platform_id VARCHAR(64) NOT NULL,
  entity_type VARCHAR(32) NOT NULL,
  error_code VARCHAR(64) NOT NULL,
  status VARCHAR(24) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_ierr_platform_status (platform_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS restaurant_master (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL DEFAULT 'tenant_kk_in',
  brand_id VARCHAR(64) NOT NULL,
  name VARCHAR(160) NOT NULL,
  verified_business_id VARCHAR(80) NOT NULL,
  verification_status VARCHAR(24) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_rm_verified (verified_business_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS restaurant_branches (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL DEFAULT 'tenant_kk_in',
  restaurant_master_id VARCHAR(64) NOT NULL,
  city_id VARCHAR(64) NOT NULL,
  pin_code VARCHAR(16) NOT NULL,
  lat DOUBLE NOT NULL,
  lng DOUBLE NOT NULL,
  is_open TINYINT(1) NOT NULL DEFAULT 1,
  payload_json JSON NOT NULL,
  INDEX idx_rb_master (restaurant_master_id),
  INDEX idx_rb_city_pin (city_id, pin_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_restaurant_mappings (
  id VARCHAR(64) PRIMARY KEY,
  platform_id VARCHAR(64) NOT NULL,
  restaurant_master_id VARCHAR(64) NOT NULL,
  branch_id VARCHAR(64) NOT NULL,
  external_restaurant_id VARCHAR(120) NOT NULL,
  status VARCHAR(32) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_prm_platform (platform_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_branch_mappings (
  id VARCHAR(64) PRIMARY KEY,
  platform_id VARCHAR(64) NOT NULL,
  branch_id VARCHAR(64) NOT NULL,
  external_branch_id VARCHAR(120) NOT NULL,
  status VARCHAR(32) NOT NULL,
  UNIQUE KEY uk_pbm (platform_id, external_branch_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS menu_categories (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  slug VARCHAR(120) NOT NULL UNIQUE,
  active TINYINT(1) NOT NULL DEFAULT 1,
  payload_json JSON NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_category_mappings (
  id VARCHAR(64) PRIMARY KEY,
  platform_id VARCHAR(64) NOT NULL,
  external_category_name VARCHAR(160) NOT NULL,
  master_category_id VARCHAR(64) NULL,
  status VARCHAR(24) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_pcm_platform (platform_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS food_items (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL DEFAULT 'tenant_kk_in',
  restaurant_master_id VARCHAR(64) NOT NULL,
  branch_id VARCHAR(64) NOT NULL,
  master_category_id VARCHAR(64) NOT NULL,
  name VARCHAR(180) NOT NULL,
  diet_label VARCHAR(16) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_fi_branch (branch_id),
  INDEX idx_fi_cat (master_category_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS food_variants (
  id VARCHAR(64) PRIMARY KEY,
  food_item_id VARCHAR(64) NOT NULL,
  label VARCHAR(120) NOT NULL,
  price_delta_minor INT NOT NULL,
  available TINYINT(1) NOT NULL DEFAULT 1,
  INDEX idx_fv_item (food_item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS food_addons (
  id VARCHAR(64) PRIMARY KEY,
  food_item_id VARCHAR(64) NOT NULL,
  label VARCHAR(120) NOT NULL,
  price_delta_minor INT NOT NULL,
  available TINYINT(1) NOT NULL DEFAULT 1,
  INDEX idx_fa_item (food_item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_food_item_mappings (
  id VARCHAR(64) PRIMARY KEY,
  platform_id VARCHAR(64) NOT NULL,
  food_item_id VARCHAR(64) NOT NULL,
  external_food_item_id VARCHAR(120) NOT NULL,
  UNIQUE KEY uk_pfim (platform_id, external_food_item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_food_offers (
  id VARCHAR(64) PRIMARY KEY,
  platform_id VARCHAR(64) NOT NULL,
  food_item_id VARCHAR(64) NOT NULL,
  branch_id VARCHAR(64) NOT NULL,
  ordering_model VARCHAR(32) NOT NULL,
  available TINYINT(1) NOT NULL DEFAULT 1,
  discounted_price_minor INT NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_pfo_item (food_item_id, available),
  INDEX idx_pfo_platform (platform_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_price_history (
  id VARCHAR(64) PRIMARY KEY,
  offer_id VARCHAR(64) NOT NULL,
  platform_id VARCHAR(64) NOT NULL,
  food_item_id VARCHAR(64) NOT NULL,
  old_price_minor INT NOT NULL,
  new_price_minor INT NOT NULL,
  recorded_at VARCHAR(40) NOT NULL,
  INDEX idx_pph_offer (offer_id, recorded_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS platform_availability (
  offer_id VARCHAR(64) PRIMARY KEY,
  platform_id VARCHAR(64) NOT NULL,
  available TINYINT(1) NOT NULL DEFAULT 1,
  updated_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customers (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  tenant_id VARCHAR(64) NOT NULL DEFAULT 'tenant_kk_in',
  created_at VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customer_addresses (
  id VARCHAR(64) PRIMARY KEY,
  customer_id VARCHAR(64) NOT NULL,
  city_id VARCHAR(64) NOT NULL,
  pin_code VARCHAR(16) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_ca_cust (customer_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id VARCHAR(64) PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  food_item_id VARCHAR(64) NOT NULL,
  quantity INT NOT NULL,
  unit_price_minor INT NOT NULL,
  line_total_minor INT NOT NULL,
  INDEX idx_oi_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS external_orders (
  id VARCHAR(64) PRIMARY KEY,
  public_ref VARCHAR(40) NOT NULL UNIQUE,
  platform_id VARCHAR(64) NOT NULL,
  external_order_id VARCHAR(120) NULL,
  normalized_status VARCHAR(32) NOT NULL,
  external_status VARCHAR(64) NULL,
  total_minor INT NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_extord_platform (platform_id, normalized_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_events (
  id VARCHAR(64) PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL,
  external_status VARCHAR(64) NULL,
  created_at VARCHAR(40) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_oe_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id VARCHAR(64) PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  amount_minor INT NOT NULL,
  method VARCHAR(24) NOT NULL,
  state VARCHAR(24) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_pay_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS refunds (
  id VARCHAR(64) PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  amount_minor INT NOT NULL,
  state VARCHAR(24) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_ref_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS delivery_assignments (
  id VARCHAR(64) PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  delivery_owner VARCHAR(32) NOT NULL,
  rider_name VARCHAR(120) NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_da_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS delivery_tracking (
  id VARCHAR(64) PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  location_provided_by_source TINYINT(1) NOT NULL DEFAULT 0,
  lat DOUBLE NULL,
  lng DOUBLE NULL,
  recorded_at VARCHAR(40) NOT NULL,
  INDEX idx_dt_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS commission_rules (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  revenue_model VARCHAR(32) NOT NULL,
  scope_level VARCHAR(24) NOT NULL,
  scope_id VARCHAR(64) NOT NULL,
  rate_bps INT NOT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  payload_json JSON NOT NULL,
  INDEX idx_cr_scope (scope_level, scope_id, active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS financial_ledger (
  id VARCHAR(64) PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  platform_id VARCHAR(64) NOT NULL,
  collected_minor INT NOT NULL,
  commission_minor INT NOT NULL,
  restaurant_payable_minor INT NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_fl_order (order_id),
  INDEX idx_fl_platform (platform_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS settlements (
  id VARCHAR(64) PRIMARY KEY,
  platform_id VARCHAR(64) NOT NULL,
  period_start VARCHAR(24) NOT NULL,
  period_end VARCHAR(24) NOT NULL,
  net_payable_minor INT NOT NULL,
  status VARCHAR(32) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_set_platform (platform_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS referral_transactions (
  id VARCHAR(64) PRIMARY KEY,
  customer_id VARCHAR(64) NOT NULL,
  platform_id VARCHAR(64) NOT NULL,
  status VARCHAR(32) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_reftx_platform (platform_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS integration_audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  actor_id VARCHAR(64) NOT NULL,
  actor_role VARCHAR(32) NOT NULL,
  platform_id VARCHAR(64) NULL,
  action VARCHAR(96) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  payload_json JSON NOT NULL,
  INDEX idx_ial_platform (platform_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Write-through snapshot table for atomic hydration of platform integration state alongside normalized tables
CREATE TABLE IF NOT EXISTS platform_state_snapshots (
  snapshot_key VARCHAR(64) PRIMARY KEY,
  updated_at VARCHAR(40) NOT NULL,
  payload_json LONGTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
