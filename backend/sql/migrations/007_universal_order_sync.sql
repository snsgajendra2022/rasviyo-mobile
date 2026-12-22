-- Rasviyo Connect — Universal Two-Way Order Synchronization (Migration 007)
-- Tenant-isolated tables with unique order mappings, transactional outbox, retries,
-- status history, webhook deduplication, and dead-letter queue.

CREATE TABLE IF NOT EXISTS connector_order_sync_settings (
  website_id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  order_sync_enabled TINYINT(1) NOT NULL DEFAULT 0,
  bidirectional_status_enabled TINYINT(1) NOT NULL DEFAULT 0,
  webhook_url VARCHAR(512) NULL,
  retry_max_attempts INT NOT NULL DEFAULT 5,
  retry_base_backoff_ms INT NOT NULL DEFAULT 1000,
  request_timeout_ms INT NOT NULL DEFAULT 10000,
  circuit_state VARCHAR(24) NOT NULL DEFAULT 'CLOSED',
  consecutive_failures INT NOT NULL DEFAULT 0,
  circuit_opened_at DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_coss_tenant (tenant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS order_external_mappings (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  rasviyo_order_id VARCHAR(64) NOT NULL,
  rasviyo_public_ref VARCHAR(64) NOT NULL,
  website_id VARCHAR(64) NOT NULL,
  restaurant_id VARCHAR(64) NOT NULL,
  external_order_id VARCHAR(128) NULL,
  external_kot_id VARCHAR(128) NULL,
  order_source VARCHAR(32) NOT NULL DEFAULT 'RASVIYO_WEB',
  sync_status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
  fulfillment_status VARCHAR(32) NOT NULL DEFAULT 'SUBMITTED',
  payment_status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
  refund_status VARCHAR(32) NOT NULL DEFAULT 'NONE',
  idempotency_key VARCHAR(128) NOT NULL,
  correlation_id VARCHAR(64) NOT NULL,
  last_event_version INT NOT NULL DEFAULT 1,
  acknowledged_at DATETIME NULL,
  last_synced_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_oem_tenant_order_site (tenant_id, rasviyo_order_id, website_id),
  UNIQUE KEY uq_oem_site_external (website_id, external_order_id),
  UNIQUE KEY uq_oem_idempotency (idempotency_key),
  INDEX idx_oem_tenant_status (tenant_id, sync_status),
  INDEX idx_oem_website (website_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS order_sync_outbox (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  rasviyo_order_id VARCHAR(64) NOT NULL,
  website_id VARCHAR(64) NOT NULL,
  event_type VARCHAR(48) NOT NULL,
  idempotency_key VARCHAR(128) NOT NULL,
  correlation_id VARCHAR(64) NOT NULL,
  payload_json JSON NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'PENDING',
  attempt_count INT NOT NULL DEFAULT 0,
  max_attempts INT NOT NULL DEFAULT 5,
  next_retry_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_error TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_oso_idempotency (idempotency_key),
  INDEX idx_oso_pending (status, next_retry_at),
  INDEX idx_oso_tenant_order (tenant_id, rasviyo_order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS order_sync_attempts (
  id VARCHAR(64) PRIMARY KEY,
  outbox_id VARCHAR(64) NOT NULL,
  tenant_id VARCHAR(64) NOT NULL,
  rasviyo_order_id VARCHAR(64) NOT NULL,
  website_id VARCHAR(64) NOT NULL,
  attempt_number INT NOT NULL,
  action VARCHAR(48) NOT NULL,
  http_status INT NULL,
  latency_ms INT NOT NULL DEFAULT 0,
  outcome VARCHAR(24) NOT NULL,
  error_code VARCHAR(64) NULL,
  error_message TEXT NULL,
  correlation_id VARCHAR(64) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_osa_outbox (outbox_id),
  INDEX idx_osa_order (rasviyo_order_id, created_at),
  INDEX idx_osa_site (website_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS order_status_history (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  rasviyo_order_id VARCHAR(64) NOT NULL,
  website_id VARCHAR(64) NOT NULL,
  event_id VARCHAR(128) NOT NULL,
  origin VARCHAR(32) NOT NULL,
  event_version INT NOT NULL DEFAULT 1,
  from_status VARCHAR(32) NULL,
  to_status VARCHAR(32) NOT NULL,
  payment_status VARCHAR(32) NULL,
  refund_status VARCHAR(32) NULL,
  note TEXT NULL,
  occurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_osh_event_id (event_id),
  INDEX idx_osh_order_ver (rasviyo_order_id, event_version),
  INDEX idx_osh_tenant (tenant_id, occurred_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS order_webhook_events (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  website_id VARCHAR(64) NOT NULL,
  event_id VARCHAR(128) NOT NULL,
  event_type VARCHAR(64) NOT NULL,
  signature_verified TINYINT(1) NOT NULL DEFAULT 0,
  timestamp_epoch BIGINT NOT NULL,
  payload_hash VARCHAR(64) NOT NULL,
  processing_status VARCHAR(24) NOT NULL DEFAULT 'PROCESSED',
  error_message TEXT NULL,
  received_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_owe_site_event (website_id, event_id),
  INDEX idx_owe_tenant_received (tenant_id, received_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS order_sync_dead_letter (
  id VARCHAR(64) PRIMARY KEY,
  outbox_id VARCHAR(64) NOT NULL,
  tenant_id VARCHAR(64) NOT NULL,
  rasviyo_order_id VARCHAR(64) NOT NULL,
  website_id VARCHAR(64) NOT NULL,
  idempotency_key VARCHAR(128) NOT NULL,
  correlation_id VARCHAR(64) NOT NULL,
  reason TEXT NOT NULL,
  payload_json JSON NOT NULL,
  resolved TINYINT(1) NOT NULL DEFAULT 0,
  resolved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_osdl_tenant_resolved (tenant_id, resolved, created_at),
  INDEX idx_osdl_website (website_id, resolved)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
