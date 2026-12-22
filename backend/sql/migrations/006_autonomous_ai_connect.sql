-- ============================================================================
-- Migration 006: Rasviyo AI Connect — Autonomous Universal Integration Engine
-- Adds autonomous URL-first connection runs, verified merchant consent records,
-- reusable connector strategy history, and self-healing recovery logs.
-- ============================================================================

CREATE TABLE IF NOT EXISTS autonomous_connect_runs (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL DEFAULT 'ten_rasviyo',
  website_url VARCHAR(512) NOT NULL,
  normalized_origin VARCHAR(255) NOT NULL,
  status VARCHAR(40) NOT NULL, -- RUNNING | COMPLETED | AUTHORIZATION_REQUIRED | FALLBACK_READY | FAILED
  connection_level INT NOT NULL DEFAULT 0, -- 0..7
  connection_level_label VARCHAR(120) NOT NULL,
  selected_strategy_id VARCHAR(64) NULL,
  selected_connector_type VARCHAR(48) NULL,
  selected_sync_strategy VARCHAR(48) NULL,
  website_id VARCHAR(64) NULL,
  stages_json JSON NOT NULL,
  profile_json JSON NULL,
  decision_history_json JSON NOT NULL,
  authorization_request_json JSON NULL,
  menu_stats_json JSON NULL,
  ordering_status_json JSON NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  INDEX idx_auto_runs_origin (normalized_origin),
  INDEX idx_auto_runs_status (status, connection_level)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS merchant_consent_records (
  id VARCHAR(64) PRIMARY KEY,
  tenant_id VARCHAR(64) NOT NULL,
  outlet_id VARCHAR(64) NULL,
  verified_domain VARCHAR(255) NOT NULL,
  domain_verification_method VARCHAR(48) NOT NULL, -- FIRST_PARTY_OWNED | DNS_TXT | WELL_KNOWN_TOKEN | MERCHANT_PORTAL_SIGNIN
  consent_status VARCHAR(24) NOT NULL DEFAULT 'GRANTED', -- GRANTED | PENDING | REVOKED
  consent_scope_json JSON NOT NULL,
  auto_publish_approved TINYINT(1) NOT NULL DEFAULT 0,
  granted_by VARCHAR(64) NOT NULL,
  granted_at VARCHAR(40) NOT NULL,
  revoked_at VARCHAR(40) NULL,
  UNIQUE KEY uq_consent_domain_tenant (tenant_id, verified_domain),
  INDEX idx_consent_domain (verified_domain, consent_status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS connector_strategy_history (
  id VARCHAR(64) PRIMARY KEY,
  technology_fingerprint VARCHAR(120) NOT NULL,
  connector_type VARCHAR(48) NOT NULL,
  integration_mode VARCHAR(48) NOT NULL,
  auth_method VARCHAR(48) NOT NULL,
  sync_strategy VARCHAR(48) NOT NULL,
  total_runs INT NOT NULL DEFAULT 1,
  successful_runs INT NOT NULL DEFAULT 1,
  avg_connection_level DOUBLE NOT NULL DEFAULT 0,
  reviewed_approved TINYINT(1) NOT NULL DEFAULT 1,
  reusable_config_json JSON NULL,
  last_used_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_strategy_hist (technology_fingerprint, connector_type),
  INDEX idx_strategy_hist_tech (technology_fingerprint)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS self_healing_events (
  id VARCHAR(64) PRIMARY KEY,
  website_id VARCHAR(64) NOT NULL,
  incident_type VARCHAR(48) NOT NULL,
  severity VARCHAR(16) NOT NULL, -- INFO | WARNING | CRITICAL
  action_taken VARCHAR(160) NOT NULL,
  outcome VARCHAR(24) NOT NULL, -- RECOVERED | SCHEDULED_RETRY | ESCALATED_TO_HUMAN
  details_json JSON NULL,
  created_at VARCHAR(40) NOT NULL,
  INDEX idx_self_heal_website (website_id, created_at),
  INDEX idx_self_heal_outcome (outcome)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
