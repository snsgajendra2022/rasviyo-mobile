-- ============================================================================
-- Migration 004: Automatic 256-Bit API Credential Lifecycle for Rasviyo Connect
-- Stores unique API key identifiers + AES-256-GCM encrypted 256-bit API & webhook
-- secrets (with unique IV & GCM auth tag), rotation versions, and revocation state.
-- ============================================================================

CREATE TABLE IF NOT EXISTS connect_credentials (
  id VARCHAR(64) PRIMARY KEY,
  website_id VARCHAR(64) NOT NULL,
  api_key VARCHAR(128) NOT NULL,
  encrypted_api_secret TEXT NOT NULL,
  encrypted_webhook_secret TEXT NOT NULL,
  api_secret_masked VARCHAR(32) NOT NULL,
  webhook_secret_masked VARCHAR(32) NOT NULL,
  credential_source VARCHAR(32) NOT NULL, -- AUTO_GENERATED | PROVIDER_ISSUED
  key_version INT NOT NULL DEFAULT 1,
  status VARCHAR(24) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE | ROTATED | REVOKED
  established_on_remote TINYINT(1) NOT NULL DEFAULT 0,
  rotated_at VARCHAR(40) NULL,
  revoked_at VARCHAR(40) NULL,
  revoked_reason VARCHAR(255) NULL,
  created_by VARCHAR(64) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_connect_cred_apikey (api_key),
  INDEX idx_connect_cred_website_status (website_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
