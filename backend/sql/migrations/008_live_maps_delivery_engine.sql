-- Migration 008: Rasviyo Intelligent Live Maps, GPS Tracking, Delivery Management & Rider Navigation
-- Extends existing Rasviyo schema without duplicating core orders/users/outlets tables.

CREATE TABLE IF NOT EXISTS map_provider_configs (
  id VARCHAR(64) PRIMARY KEY,
  provider_type ENUM('GOOGLE_MAPS', 'MAPBOX', 'HERE', 'OSM') NOT NULL,
  display_name VARCHAR(120) NOT NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 1,
  priority INT NOT NULL DEFAULT 100,
  encrypted_api_key TEXT NULL,
  base_url VARCHAR(512) NULL,
  rate_limit_per_min INT NOT NULL DEFAULT 120,
  cache_ttl_sec INT NOT NULL DEFAULT 300,
  requests_count BIGINT NOT NULL DEFAULT 0,
  errors_count BIGINT NOT NULL DEFAULT 0,
  circuit_state ENUM('CLOSED', 'OPEN', 'HALF_OPEN') NOT NULL DEFAULT 'CLOSED',
  last_health_check_at VARCHAR(40) NULL,
  last_error VARCHAR(512) NULL,
  updated_at VARCHAR(40) NOT NULL,
  KEY idx_map_provider_priority (enabled, priority)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS restaurant_location_configs (
  id VARCHAR(64) PRIMARY KEY,
  outlet_id VARCHAR(64) NOT NULL,
  connection_id VARCHAR(64) NULL,
  tenant_id VARCHAR(64) NOT NULL,
  branch_id VARCHAR(64) NULL,
  restaurant_name VARCHAR(160) NOT NULL,
  address VARCHAR(512) NOT NULL,
  lat DOUBLE NOT NULL,
  lng DOUBLE NOT NULL,
  pickup_lat DOUBLE NOT NULL,
  pickup_lng DOUBLE NOT NULL,
  pickup_entrance_details VARCHAR(255) NULL,
  pickup_instructions VARCHAR(512) NULL,
  coverage_radius_km DOUBLE NOT NULL DEFAULT 8.0,
  coverage_polygon_json LONGTEXT NULL,
  prep_time_minutes INT NOT NULL DEFAULT 20,
  fulfillment_mode ENUM(
    'RASVIYO_FLEET',
    'RESTAURANT_FLEET',
    'THIRD_PARTY_DELIVERY',
    'CUSTOMER_SELF_PICKUP',
    'SCHEDULED_DELIVERY'
  ) NOT NULL DEFAULT 'RASVIYO_FLEET',
  verified TINYINT(1) NOT NULL DEFAULT 0,
  verified_by VARCHAR(64) NULL,
  verified_at VARCHAR(40) NULL,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_rest_loc_outlet (outlet_id),
  KEY idx_rest_loc_coords (lat, lng),
  KEY idx_rest_loc_tenant (tenant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS delivery_zones_geo (
  id VARCHAR(64) PRIMARY KEY,
  city VARCHAR(120) NOT NULL,
  name VARCHAR(160) NOT NULL,
  zone_type ENUM('RADIUS', 'POLYGON', 'CITY_BOUNDARY') NOT NULL DEFAULT 'RADIUS',
  center_lat DOUBLE NOT NULL,
  center_lng DOUBLE NOT NULL,
  radius_km DOUBLE NOT NULL DEFAULT 10.0,
  polygon_json LONGTEXT NULL,
  active TINYINT(1) NOT NULL DEFAULT 1,
  base_fee_minor INT NOT NULL DEFAULT 2500,
  per_km_fee_minor INT NOT NULL DEFAULT 700,
  min_fee_minor INT NOT NULL DEFAULT 2000,
  free_delivery_threshold_minor INT NOT NULL DEFAULT 49900,
  surge_multiplier DOUBLE NOT NULL DEFAULT 1.0,
  restrictions_json TEXT NULL,
  updated_at VARCHAR(40) NOT NULL,
  KEY idx_dz_city_active (city, active),
  KEY idx_dz_center (center_lat, center_lng)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS delivery_fee_rules (
  id VARCHAR(64) PRIMARY KEY,
  scope_type ENUM('GLOBAL', 'ZONE', 'RESTAURANT') NOT NULL DEFAULT 'GLOBAL',
  scope_id VARCHAR(64) NOT NULL DEFAULT 'default',
  base_fee_minor INT NOT NULL DEFAULT 2500,
  per_km_fee_minor INT NOT NULL DEFAULT 700,
  min_fee_minor INT NOT NULL DEFAULT 2000,
  free_delivery_threshold_minor INT NOT NULL DEFAULT 49900,
  packaging_fee_minor INT NOT NULL DEFAULT 1500,
  scheduled_delivery_surcharge_minor INT NOT NULL DEFAULT 1000,
  promo_delivery_discount_minor INT NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_fee_rule_scope (scope_type, scope_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS delivery_quotes_geo (
  quote_id VARCHAR(64) PRIMARY KEY,
  customer_id VARCHAR(64) NOT NULL,
  outlet_id VARCHAR(64) NOT NULL,
  address_id VARCHAR(64) NULL,
  fulfillment_mode VARCHAR(40) NOT NULL,
  road_distance_meters INT NOT NULL,
  travel_duration_sec INT NOT NULL,
  prep_minutes INT NOT NULL,
  eta_min_minutes INT NOT NULL,
  eta_max_minutes INT NOT NULL,
  food_subtotal_minor INT NOT NULL,
  packaging_fee_minor INT NOT NULL,
  delivery_fee_minor INT NOT NULL,
  tax_minor INT NOT NULL,
  discount_minor INT NOT NULL,
  total_minor INT NOT NULL,
  provider_used VARCHAR(40) NOT NULL,
  fingerprint VARCHAR(128) NOT NULL,
  expires_at VARCHAR(40) NOT NULL,
  created_at VARCHAR(40) NOT NULL,
  KEY idx_dq_customer (customer_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS delivery_records (
  id VARCHAR(64) PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  tenant_id VARCHAR(64) NOT NULL,
  outlet_id VARCHAR(64) NOT NULL,
  customer_id VARCHAR(64) NOT NULL,
  fulfillment_mode VARCHAR(40) NOT NULL DEFAULT 'RASVIYO_FLEET',
  status ENUM(
    'UNASSIGNED',
    'ASSIGNING',
    'ASSIGNED',
    'ACCEPTED_BY_RIDER',
    'RIDER_EN_ROUTE_TO_PICKUP',
    'ARRIVED_AT_RESTAURANT',
    'WAITING_FOR_ORDER',
    'PICKUP_VERIFIED',
    'ORDER_PICKED_UP',
    'OUT_FOR_DELIVERY',
    'ARRIVED_AT_CUSTOMER',
    'DELIVERY_VERIFIED',
    'DELIVERED',
    'DELIVERY_FAILED',
    'RETURN_REQUIRED',
    'CANCELLED'
  ) NOT NULL DEFAULT 'UNASSIGNED',
  rider_id VARCHAR(64) NULL,
  pickup_lat DOUBLE NOT NULL,
  pickup_lng DOUBLE NOT NULL,
  dropoff_lat DOUBLE NOT NULL,
  dropoff_lng DOUBLE NOT NULL,
  active_phase ENUM('TO_PICKUP', 'TO_DROPOFF', 'COMPLETED') NOT NULL DEFAULT 'TO_PICKUP',
  remaining_distance_meters INT NOT NULL DEFAULT 0,
  eta_min_minutes INT NOT NULL DEFAULT 25,
  eta_max_minutes INT NOT NULL DEFAULT 35,
  delay_reason VARCHAR(255) NULL,
  pickup_verified_at VARCHAR(40) NULL,
  pickup_verification_method VARCHAR(40) NULL,
  delivery_verified_at VARCHAR(40) NULL,
  delivery_verification_method VARCHAR(40) NULL,
  tracking_active TINYINT(1) NOT NULL DEFAULT 1,
  version INT NOT NULL DEFAULT 1,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_delivery_order (order_id),
  KEY idx_delivery_rider_status (rider_id, status),
  KEY idx_delivery_tenant_status (tenant_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS delivery_status_history (
  id VARCHAR(64) PRIMARY KEY,
  event_id VARCHAR(96) NOT NULL,
  delivery_id VARCHAR(64) NOT NULL,
  order_id VARCHAR(64) NOT NULL,
  sequence_num INT NOT NULL,
  from_status VARCHAR(40) NULL,
  to_status VARCHAR(40) NOT NULL,
  actor_id VARCHAR(64) NOT NULL,
  actor_role VARCHAR(40) NOT NULL,
  note VARCHAR(512) NULL,
  created_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_dsh_event (event_id),
  KEY idx_dsh_delivery_seq (delivery_id, sequence_num)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rider_current_locations (
  rider_id VARCHAR(64) PRIMARY KEY,
  lat DOUBLE NOT NULL,
  lng DOUBLE NOT NULL,
  accuracy_meters DOUBLE NOT NULL DEFAULT 10,
  speed_mps DOUBLE NOT NULL DEFAULT 0,
  bearing_deg DOUBLE NOT NULL DEFAULT 0,
  battery_pct INT NULL,
  network_quality VARCHAR(24) NULL,
  is_stale TINYINT(1) NOT NULL DEFAULT 0,
  recorded_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  KEY idx_rcl_coords (lat, lng),
  KEY idx_rcl_updated (updated_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rider_location_history (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  rider_id VARCHAR(64) NOT NULL,
  delivery_id VARCHAR(64) NULL,
  lat DOUBLE NOT NULL,
  lng DOUBLE NOT NULL,
  accuracy_meters DOUBLE NOT NULL DEFAULT 10,
  speed_mps DOUBLE NOT NULL DEFAULT 0,
  bearing_deg DOUBLE NOT NULL DEFAULT 0,
  recorded_at VARCHAR(40) NOT NULL,
  expires_at VARCHAR(40) NOT NULL,
  KEY idx_rlh_rider_time (rider_id, recorded_at),
  KEY idx_rlh_delivery (delivery_id, recorded_at),
  KEY idx_rlh_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS delivery_routes (
  id VARCHAR(64) PRIMARY KEY,
  delivery_id VARCHAR(64) NOT NULL,
  phase ENUM('TO_PICKUP', 'TO_DROPOFF') NOT NULL,
  provider_used VARCHAR(40) NOT NULL,
  distance_meters INT NOT NULL,
  duration_sec INT NOT NULL,
  traffic_factor DOUBLE NOT NULL DEFAULT 1.0,
  polyline_json LONGTEXT NOT NULL,
  instructions_json LONGTEXT NOT NULL,
  recalculation_count INT NOT NULL DEFAULT 0,
  updated_at VARCHAR(40) NOT NULL,
  UNIQUE KEY uq_route_delivery_phase (delivery_id, phase)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS location_consents (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NOT NULL,
  role VARCHAR(40) NOT NULL,
  purpose VARCHAR(64) NOT NULL,
  precision_level ENUM('PRECISE', 'APPROXIMATE', 'DENIED') NOT NULL DEFAULT 'PRECISE',
  background_enabled TINYINT(1) NOT NULL DEFAULT 0,
  granted TINYINT(1) NOT NULL DEFAULT 1,
  granted_at VARCHAR(40) NOT NULL,
  revoked_at VARCHAR(40) NULL,
  KEY idx_lc_user (user_id, purpose)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS delivery_exceptions (
  id VARCHAR(64) PRIMARY KEY,
  delivery_id VARCHAR(64) NOT NULL,
  order_id VARCHAR(64) NOT NULL,
  exception_type ENUM(
    'DELAYED_PREP',
    'DELAYED_DISPATCH',
    'RIDER_NO_RESPONSE',
    'GPS_ANOMALY',
    'VERIFICATION_FALLBACK',
    'CUSTOMER_UNREACHABLE',
    'DELIVERY_FAILED',
    'RETURN_REQUIRED'
  ) NOT NULL,
  severity ENUM('LOW', 'MEDIUM', 'HIGH', 'CRITICAL') NOT NULL DEFAULT 'MEDIUM',
  status ENUM('OPEN', 'INVESTIGATING', 'RESOLVED') NOT NULL DEFAULT 'OPEN',
  description VARCHAR(512) NOT NULL,
  resolution_note VARCHAR(512) NULL,
  resolved_by VARCHAR(64) NULL,
  created_at VARCHAR(40) NOT NULL,
  updated_at VARCHAR(40) NOT NULL,
  KEY idx_de_status (status, severity),
  KEY idx_de_delivery (delivery_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tracking_subscriptions (
  token VARCHAR(96) PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  delivery_id VARCHAR(64) NOT NULL,
  subscriber_user_id VARCHAR(64) NOT NULL,
  subscriber_role VARCHAR(40) NOT NULL,
  expires_at VARCHAR(40) NOT NULL,
  revoked_at VARCHAR(40) NULL,
  created_at VARCHAR(40) NOT NULL,
  KEY idx_ts_order_user (order_id, subscriber_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
