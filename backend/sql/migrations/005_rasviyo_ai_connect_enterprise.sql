-- ============================================================================
-- Migration 005: Rasviyo AI Connect Enterprise Ecosystem
-- Extends Migrations 002, 003, 004 without duplicating existing tables.
-- Adds: connector versioning, 17-capability matrix, external entity mappings,
-- canonical field mappings, sync checkpoints, import review queue,
-- Khana Khajana marketplace settings & price overrides, 20-state order events,
-- transactional outbox, forwarding attempts, service areas, AI usage metrics.
-- ============================================================================

CREATE TABLE IF NOT EXISTS integration_connectors (
  id VARCHAR(64) PRIMARY KEY,
  connector_type VARCHAR(48) NOT NULL,
  display_name VARCHAR(160) NOT NULL,
  category VARCHAR(48) NOT NULL,
  active_version VARCHAR(32) NOT NULL DEFAULT '1.0.0',
  lifecycle_status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE | DEPRECATED | BETA | DISABLED
  capabilities_json JSON NOT NULL,
  auth_methods_json JSON NOT NULL,
  config_schema_json JSON NULL,
  health_score INT NOT NULL DEFAULT 100,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_connector_type (connector_type),
  INDEX idx_connector_lifecycle (lifecycle_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS connector_versions (
  id VARCHAR(64) PRIMARY KEY,
  connector_id VARCHAR(64) NOT NULL,
  version VARCHAR(32) NOT NULL,
  protocol_version VARCHAR(32) NOT NULL DEFAULT 'rasviyo-connect/1.0',
  release_notes TEXT NULL,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  deprecated TINYINT(1) NOT NULL DEFAULT 0,
  released_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_connector_ver (connector_id, version),
  INDEX idx_connector_ver_connector (connector_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS integration_capabilities (
  id VARCHAR(64) PRIMARY KEY,
  integration_id VARCHAR(64) NOT NULL,
  capability_key VARCHAR(48) NOT NULL,
  supported TINYINT(1) NOT NULL DEFAULT 0,
  verified TINYINT(1) NOT NULL DEFAULT 0,
  verification_note VARCHAR(255) NULL,
  verified_at VARCHAR(40) NULL,
  UNIQUE KEY uq_integration_cap (integration_id, capability_key),
  INDEX idx_integration_cap_int (integration_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS external_entity_mappings (
  id VARCHAR(64) PRIMARY KEY,
  connector_id VARCHAR(64) NOT NULL,
  tenant_id VARCHAR(64) NOT NULL,
  branch_id VARCHAR(64) NOT NULL DEFAULT '',
  entity_type VARCHAR(32) NOT NULL, -- RESTAURANT | BRANCH | CATEGORY | MENU_ITEM | VARIANT | ADDON | ORDER
  external_entity_id VARCHAR(160) NOT NULL,
  internal_entity_id VARCHAR(64) NOT NULL,
  source_provenance VARCHAR(64) NOT NULL DEFAULT 'EXTERNAL_SYSTEM',
  field_ownership_json JSON NULL,
  checksum VARCHAR(64) NULL,
  soft_deleted TINYINT(1) NOT NULL DEFAULT 0,
  published TINYINT(1) NOT NULL DEFAULT 1,
  last_synced_at VARCHAR(40) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_ext_entity_identity (connector_id, tenant_id, branch_id, entity_type, external_entity_id),
  INDEX idx_ext_entity_internal (entity_type, internal_entity_id),
  INDEX idx_ext_entity_tenant (tenant_id, soft_deleted)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS field_mappings (
  id VARCHAR(64) PRIMARY KEY,
  connector_id VARCHAR(64) NOT NULL,
  schema_version VARCHAR(32) NOT NULL DEFAULT '1.0',
  entity_type VARCHAR(32) NOT NULL, -- RESTAURANT | BRANCH | CATEGORY | MENU_ITEM | ORDER
  source_path VARCHAR(160) NOT NULL,
  target_field VARCHAR(120) NOT NULL,
  transform_type VARCHAR(32) NOT NULL DEFAULT 'DIRECT', -- DIRECT | NESTED | ARRAY | ENUM | CURRENCY_MINOR | BOOLEAN | NUMBER
  transform_config_json JSON NULL,
  required_field TINYINT(1) NOT NULL DEFAULT 0,
  ai_suggested TINYINT(1) NOT NULL DEFAULT 0,
  review_status VARCHAR(24) NOT NULL DEFAULT 'APPROVED', -- PENDING_REVIEW | APPROVED | REJECTED
  reviewed_by VARCHAR(64) NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_field_map_conn_entity (connector_id, entity_type, schema_version)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS sync_checkpoints (
  id VARCHAR(64) PRIMARY KEY,
  integration_id VARCHAR(64) NOT NULL,
  sync_type VARCHAR(40) NOT NULL,
  cursor_token VARCHAR(255) NULL,
  last_external_updated_at VARCHAR(40) NULL,
  records_synced INT NOT NULL DEFAULT 0,
  batch_size INT NOT NULL DEFAULT 100,
  stale_threshold_minutes INT NOT NULL DEFAULT 60,
  lock_owner VARCHAR(80) NULL,
  lock_expires_at VARCHAR(40) NULL,
  last_success_at VARCHAR(40) NULL,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_sync_checkpoint (integration_id, sync_type),
  INDEX idx_sync_checkpoint_lock (lock_expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS import_review_queue (
  id VARCHAR(64) PRIMARY KEY,
  integration_id VARCHAR(64) NOT NULL,
  tenant_id VARCHAR(64) NOT NULL,
  entity_type VARCHAR(32) NOT NULL,
  external_entity_id VARCHAR(160) NULL,
  raw_payload_json JSON NOT NULL,
  validation_errors_json JSON NOT NULL,
  missing_fields_json JSON NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING_REVIEW', -- PENDING_REVIEW | APPROVED_FIXED | DISMISSED
  resolved_by VARCHAR(64) NULL,
  resolution_note VARCHAR(255) NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_import_review_status (status, integration_id),
  INDEX idx_import_review_tenant (tenant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS khana_khajana_marketplace_settings (
  outlet_id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL DEFAULT 'ten_rasviyo',
  marketplace_enabled TINYINT(1) NOT NULL DEFAULT 1,
  publish_restaurant_profile TINYINT(1) NOT NULL DEFAULT 1,
  publish_food_categories TINYINT(1) NOT NULL DEFAULT 1,
  selected_category_ids_json JSON NULL,
  selected_item_ids_json JSON NULL,
  sync_food_images TINYINT(1) NOT NULL DEFAULT 1,
  sync_menu_prices TINYINT(1) NOT NULL DEFAULT 1,
  sync_stock_availability TINYINT(1) NOT NULL DEFAULT 1,
  sync_variants_addons TINYINT(1) NOT NULL DEFAULT 1,
  accept_rasviyo_orders TINYINT(1) NOT NULL DEFAULT 1,
  forward_to_pos TINYINT(1) NOT NULL DEFAULT 1,
  forward_to_kitchen_tv TINYINT(1) NOT NULL DEFAULT 1,
  enable_order_status_sync TINYINT(1) NOT NULL DEFAULT 1,
  delivery_available TINYINT(1) NOT NULL DEFAULT 1,
  updated_by VARCHAR(64) NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_kk_mkt_tenant (tenant_id, marketplace_enabled)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS khana_khajana_price_overrides (
  id VARCHAR(64) PRIMARY KEY,
  outlet_id VARCHAR(64) NOT NULL,
  menu_item_id VARCHAR(64) NOT NULL,
  marketplace_price_minor INT NOT NULL,
  currency VARCHAR(8) NOT NULL DEFAULT 'INR',
  active TINYINT(1) NOT NULL DEFAULT 1,
  updated_by VARCHAR(64) NULL,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_kk_price_override (outlet_id, menu_item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_events (
  id VARCHAR(64) PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  sequence_no INT NOT NULL DEFAULT 1,
  from_state VARCHAR(48) NULL,
  to_state VARCHAR(48) NOT NULL,
  external_event_id VARCHAR(128) NULL,
  external_status VARCHAR(64) NULL,
  actor_id VARCHAR(64) NOT NULL,
  actor_role VARCHAR(40) NOT NULL,
  note VARCHAR(512) NULL,
  payload_json JSON NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_order_events_order (order_id, sequence_no),
  UNIQUE KEY uq_order_ext_event (order_id, external_event_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_external_mappings (
  id VARCHAR(64) PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  integration_id VARCHAR(64) NOT NULL,
  tenant_id VARCHAR(64) NOT NULL,
  branch_id VARCHAR(64) NOT NULL,
  external_order_id VARCHAR(160) NOT NULL,
  pos_ticket_id VARCHAR(128) NULL,
  kds_ticket_id VARCHAR(128) NULL,
  order_source VARCHAR(32) NOT NULL DEFAULT 'RASVIYO',
  external_status VARCHAR(64) NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_order_ext_map (order_id),
  INDEX idx_order_ext_lookup (integration_id, external_order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_forwarding_attempts (
  id VARCHAR(64) PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  integration_id VARCHAR(64) NOT NULL,
  idempotency_key VARCHAR(128) NOT NULL,
  attempt_number INT NOT NULL DEFAULT 1,
  status VARCHAR(32) NOT NULL, -- PENDING | SUCCEEDED | FAILED | RETRY_SCHEDULED | DEAD_LETTER
  http_status INT NULL,
  latency_ms INT NULL,
  error_code VARCHAR(64) NULL,
  error_message TEXT NULL,
  next_retry_at VARCHAR(40) NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_order_fwd_order (order_id, attempt_number),
  INDEX idx_order_fwd_status (status, next_retry_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS outbox_events (
  id VARCHAR(64) PRIMARY KEY,
  aggregate_type VARCHAR(48) NOT NULL,
  aggregate_id VARCHAR(64) NOT NULL,
  event_type VARCHAR(64) NOT NULL,
  idempotency_key VARCHAR(128) NOT NULL,
  payload_json JSON NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING', -- PENDING | PROCESSING | DELIVERED | FAILED | DEAD_LETTER
  attempt_count INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 5,
  next_attempt_at VARCHAR(40) NOT NULL,
  last_error TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  processed_at VARCHAR(40) NULL,
  UNIQUE KEY uq_outbox_idem (idempotency_key),
  INDEX idx_outbox_dispatch (status, next_attempt_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS restaurant_service_areas (
  id VARCHAR(64) PRIMARY KEY,
  restaurant_master_id VARCHAR(64) NOT NULL,
  branch_id VARCHAR(64) NOT NULL,
  country_code VARCHAR(8) NOT NULL DEFAULT 'IN',
  state_name VARCHAR(120) NOT NULL,
  city_name VARCHAR(120) NOT NULL,
  center_lat DOUBLE NOT NULL,
  center_lng DOUBLE NOT NULL,
  delivery_radius_km DOUBLE NOT NULL DEFAULT 8.0,
  serviceable_pin_codes_json JSON NOT NULL,
  polygon_json JSON NULL,
  opening_hours_json JSON NULL,
  holiday_dates_json JSON NULL,
  prep_time_minutes INT NOT NULL DEFAULT 20,
  delivery_enabled TINYINT(1) NOT NULL DEFAULT 1,
  pickup_enabled TINYINT(1) NOT NULL DEFAULT 1,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_service_area_branch (branch_id),
  INDEX idx_service_area_city (city_name, delivery_enabled)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ai_usage_metrics (
  id VARCHAR(64) PRIMARY KEY,
  session_id VARCHAR(64) NOT NULL,
  operation VARCHAR(48) NOT NULL,
  provider VARCHAR(48) NOT NULL,
  model VARCHAR(80) NOT NULL,
  prompt_tokens INT NOT NULL DEFAULT 0,
  completion_tokens INT NOT NULL DEFAULT 0,
  estimated_cost_usd DOUBLE NOT NULL DEFAULT 0,
  prompt_injection_flags INT NOT NULL DEFAULT 0,
  actor_id VARCHAR(64) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_ai_usage_created (created_at),
  INDEX idx_ai_usage_op (operation)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS system_notifications (
  id VARCHAR(64) PRIMARY KEY,
  severity VARCHAR(16) NOT NULL DEFAULT 'INFO', -- INFO | WARNING | CRITICAL
  category VARCHAR(48) NOT NULL,
  title VARCHAR(180) NOT NULL,
  message TEXT NOT NULL,
  related_entity_id VARCHAR(64) NULL,
  acknowledged TINYINT(1) NOT NULL DEFAULT 0,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_sys_notif_ack (acknowledged, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
