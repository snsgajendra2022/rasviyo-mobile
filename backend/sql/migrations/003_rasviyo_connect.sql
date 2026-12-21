-- ============================================================================
-- Migration 003: Rasviyo Connect — Universal Restaurant Website Integration Engine
-- Supports 100+ -> 1,000+ connected restaurant websites, Multi-Tenant Hubs,
-- Idempotent Order Routing, POS/KDS references, Async Sync Queue & AI Diagnostics
-- ============================================================================

CREATE TABLE IF NOT EXISTS connect_websites (
  id VARCHAR(64) PRIMARY KEY,
  platform_id VARCHAR(64) NOT NULL,
  tenant_id VARCHAR(64) NOT NULL DEFAULT 'tenant_default',
  website_url VARCHAR(512) NOT NULL,
  merchant_name VARCHAR(255) NOT NULL,
  connection_mode VARCHAR(32) NOT NULL, -- MULTI_TENANT_HUB | SDK_STANDARD | CUSTOM_AI_MAPPED
  platform_runtime VARCHAR(32) NOT NULL DEFAULT 'node-express',
  lifecycle_state VARCHAR(32) NOT NULL DEFAULT 'DISCOVERED', -- DISCOVERED | AUTHORIZED | SYNCED | TESTED | PUBLISHED | PAUSED | DEGRADED
  published TINYINT(1) NOT NULL DEFAULT 0,
  tenant_filter_json JSON NULL,
  capabilities_json JSON NOT NULL,
  manifest_json JSON NULL,
  webhook_secret_enc TEXT NULL,
  sync_interval_minutes INT NOT NULL DEFAULT 15,
  last_synced_at VARCHAR(40) NULL,
  last_tested_at VARCHAR(40) NULL,
  published_at VARCHAR(40) NULL,
  health_score INT NOT NULL DEFAULT 100,
  avg_latency_ms INT NOT NULL DEFAULT 0,
  synced_restaurants_count INT NOT NULL DEFAULT 0,
  synced_items_count INT NOT NULL DEFAULT 0,
  payload_json JSON NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_connect_websites_platform (platform_id),
  INDEX idx_connect_websites_state (lifecycle_state, published),
  INDEX idx_connect_websites_tenant (tenant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS connect_order_idempotency (
  idempotency_key VARCHAR(128) PRIMARY KEY,
  website_id VARCHAR(64) NOT NULL,
  universal_order_id VARCHAR(64) NOT NULL,
  external_order_id VARCHAR(128) NULL,
  pos_ticket_id VARCHAR(128) NULL,
  kds_ticket_id VARCHAR(128) NULL,
  status VARCHAR(40) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_connect_idem_website (website_id),
  INDEX idx_connect_idem_order (universal_order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS connect_sync_queue (
  id VARCHAR(64) PRIMARY KEY,
  website_id VARCHAR(64) NOT NULL,
  sync_type VARCHAR(32) NOT NULL,
  state VARCHAR(24) NOT NULL, -- QUEUED | RUNNING | COMPLETED | FAILED | RETRYING
  attempt INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 3,
  next_retry_at VARCHAR(40) NULL,
  records_processed INT NOT NULL DEFAULT 0,
  error_message TEXT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_connect_queue_state (state, next_retry_at),
  INDEX idx_connect_queue_website (website_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS connect_ai_sessions (
  id VARCHAR(64) PRIMARY KEY,
  website_id VARCHAR(64) NULL,
  session_type VARCHAR(32) NOT NULL, -- ONBOARDING_DOCS | FIELD_MAPPING | ERROR_DIAGNOSIS
  input_summary VARCHAR(512) NOT NULL,
  result_json JSON NOT NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_connect_ai_website (website_id),
  INDEX idx_connect_ai_type (session_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
