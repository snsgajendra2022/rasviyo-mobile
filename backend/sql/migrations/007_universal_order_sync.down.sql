-- Rollback Migration 007: Universal Two-Way Order Synchronization
DROP TABLE IF EXISTS order_sync_dead_letter;
DROP TABLE IF EXISTS order_webhook_events;
DROP TABLE IF EXISTS order_status_history;
DROP TABLE IF EXISTS order_sync_attempts;
DROP TABLE IF EXISTS order_sync_outbox;
DROP TABLE IF EXISTS order_external_mappings;
DROP TABLE IF EXISTS connector_order_sync_settings;
