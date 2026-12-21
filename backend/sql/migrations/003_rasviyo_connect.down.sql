-- Rollback Migration 003: Rasviyo Connect
DROP TABLE IF EXISTS connect_ai_sessions;
DROP TABLE IF EXISTS connect_sync_queue;
DROP TABLE IF EXISTS connect_order_idempotency;
DROP TABLE IF EXISTS connect_websites;
