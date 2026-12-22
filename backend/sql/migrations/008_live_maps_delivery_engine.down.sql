-- Rollback Migration 008: Rasviyo Live Maps & Delivery Management Engine
DROP TABLE IF EXISTS tracking_subscriptions;
DROP TABLE IF EXISTS delivery_exceptions;
DROP TABLE IF EXISTS location_consents;
DROP TABLE IF EXISTS delivery_routes;
DROP TABLE IF EXISTS rider_location_history;
DROP TABLE IF EXISTS rider_current_locations;
DROP TABLE IF EXISTS delivery_status_history;
DROP TABLE IF EXISTS delivery_records;
DROP TABLE IF EXISTS delivery_quotes_geo;
DROP TABLE IF EXISTS delivery_fee_rules;
DROP TABLE IF EXISTS delivery_zones_geo;
DROP TABLE IF EXISTS restaurant_location_configs;
DROP TABLE IF EXISTS map_provider_configs;
