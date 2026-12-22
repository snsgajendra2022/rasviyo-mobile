import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { db, ensureSuperAdminAccount } from '../store/db.js';
import { platformDb } from '../store/platformDb.js';
import type { User } from '../types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash?: string): boolean {
  if (!storedHash || !storedHash.startsWith('scrypt:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3) return false;
  const [, salt, originalHex] = parts;
  const derivedHex = crypto.scryptSync(password, salt, 64).toString('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(originalHex, 'hex'), Buffer.from(derivedHex, 'hex'));
  } catch {
    return false;
  }
}

let pool: mysql.Pool | null = null;
let mysqlReady = false;

export function isMysqlEnabled(): boolean {
  return process.env.NODE_ENV !== 'test' && mysqlReady && pool !== null;
}

export async function initMysqlAndHydrate(): Promise<boolean> {
  if (process.env.NODE_ENV === 'test') return false;

  const host = process.env.MYSQL_HOST ?? '127.0.0.1';
  const port = Number(process.env.MYSQL_PORT ?? 3306);
  const user = process.env.MYSQL_USER ?? 'root';
  const password = process.env.MYSQL_PASSWORD ?? '';
  const database = process.env.MYSQL_DATABASE ?? 'rasviyo';

  try {
    // Ensure database exists
    const bootstrapConn = await mysql.createConnection({ host, port, user, password });
    await bootstrapConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await bootstrapConn.end();

    pool = mysql.createPool({
      host,
      port,
      user,
      password,
      database,
      waitForConnections: true,
      connectionLimit: 10,
      multipleStatements: true,
    });

    // Apply schema.sql + universal platform integration migration 002
    const schemaPath = path.join(__dirname, '../../sql/schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await pool.query(schemaSql);
    const mig002Path = path.join(__dirname, '../../sql/migrations/002_universal_platform_integrations.sql');
    if (fs.existsSync(mig002Path)) {
      await pool.query(fs.readFileSync(mig002Path, 'utf8'));
    }
    const mig003Path = path.join(__dirname, '../../sql/migrations/003_rasviyo_connect.sql');
    if (fs.existsSync(mig003Path)) {
      await pool.query(fs.readFileSync(mig003Path, 'utf8'));
    }
    const mig004Path = path.join(__dirname, '../../sql/migrations/004_connect_credentials.sql');
    if (fs.existsSync(mig004Path)) {
      await pool.query(fs.readFileSync(mig004Path, 'utf8'));
    }
    const mig005Path = path.join(__dirname, '../../sql/migrations/005_rasviyo_ai_connect_enterprise.sql');
    if (fs.existsSync(mig005Path)) {
      await pool.query(fs.readFileSync(mig005Path, 'utf8'));
    }
    const mig006Path = path.join(__dirname, '../../sql/migrations/006_autonomous_ai_connect.sql');
    if (fs.existsSync(mig006Path)) {
      await pool.query(fs.readFileSync(mig006Path, 'utf8'));
    }
    const mig007Path = path.join(__dirname, '../../sql/migrations/007_universal_order_sync.sql');
    if (fs.existsSync(mig007Path)) {
      await pool.query(fs.readFileSync(mig007Path, 'utf8'));
    }
    const mig008Path = path.join(__dirname, '../../sql/migrations/008_live_maps_delivery_engine.sql');
    if (fs.existsSync(mig008Path)) {
      await pool.query(fs.readFileSync(mig008Path, 'utf8'));
    }
    // Databases created before MFA existed: CREATE TABLE IF NOT EXISTS will not add new columns.
    await ensureUserMfaColumns(pool, database);

    // Check if users table has data; if empty, seed MySQL from db.ts; otherwise hydrate from MySQL
    const [userRows] = await pool.query<mysql.RowDataPacket[]>('SELECT COUNT(*) AS cnt FROM users');
    const existingCount = Number(userRows[0]?.cnt ?? 0);

    if (existingCount === 0) {
      await persistAllToMysql();
      console.log(`MySQL (${database}) initialized and seeded with Rasviyo data.`);
    } else {
      await hydrateAllFromMysql();
      console.log(`MySQL (${database}) connected and hydrated (${existingCount} users).`);
      // Existing installs created before SUPER_ADMIN existed get the account added once.
      if (ensureSuperAdminAccount()) {
        await persistAllToMysql();
        console.log('Super admin account created or synced with env (gajendra.rawat@snssystem.com).');
      }
    }

    mysqlReady = true;
    return true;
  } catch (err) {
    console.warn('MySQL connection skipped/failed, falling back to in-memory store:', (err as Error).message);
    mysqlReady = false;
    return false;
  }
}

async function ensureUserMfaColumns(p: mysql.Pool, database: string) {
  const [rows] = await p.query<mysql.RowDataPacket[]>(
    'SELECT COLUMN_NAME AS name FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?',
    [database, 'users']
  );
  const existing = new Set(rows.map((r: mysql.RowDataPacket) => String(r.name)));
  if (!existing.has('mfa_enabled')) {
    await p.query('ALTER TABLE users ADD COLUMN mfa_enabled TINYINT(1) NOT NULL DEFAULT 0');
  }
  if (!existing.has('mfa_secret')) {
    await p.query('ALTER TABLE users ADD COLUMN mfa_secret VARCHAR(64) NULL');
  }
}

async function hydrateAllFromMysql() {
  if (!pool) return;

  const [users] = await pool.query<mysql.RowDataPacket[]>('SELECT * FROM users');
  if (users.length > 0) {
    db.users.clear();
    for (const r of users) {
      const u: User = {
        id: r.id,
        phoneE164: r.phone_e164,
        email: r.email ?? undefined,
        name: r.name,
        passwordHash: r.password_hash ?? undefined,
        roles: typeof r.roles_json === 'string' ? JSON.parse(r.roles_json) : r.roles_json,
        outletIds: typeof r.outlet_ids_json === 'string' ? JSON.parse(r.outlet_ids_json) : r.outlet_ids_json,
        locale: r.locale,
        marketingOptIn: Boolean(r.marketing_opt_in),
        status: r.status,
        mfaEnabled: Boolean(r.mfa_enabled),
        mfaSecret: r.mfa_secret ?? undefined,
        createdAt: r.created_at,
      };
      db.users.set(u.id, u);
    }
  }

  const [sessions] = await pool.query<mysql.RowDataPacket[]>('SELECT * FROM sessions');
  db.sessions.clear();
  for (const r of sessions) {
    db.sessions.set(r.token, {
      token: r.token,
      refreshToken: r.refresh_token,
      userId: r.user_id,
      expiresAt: r.expires_at,
      revokedAt: r.revoked_at ?? undefined,
    });
  }

  const [addresses] = await pool.query<mysql.RowDataPacket[]>('SELECT * FROM addresses');
  if (addresses.length > 0) {
    db.addresses.clear();
    for (const r of addresses) {
      db.addresses.set(r.id, {
        id: r.id,
        customerId: r.customer_id,
        label: r.label,
        line1: r.line1,
        landmark: r.landmark ?? undefined,
        apartmentGate: r.apartment_gate ?? undefined,
        city: r.city,
        zoneId: r.zone_id,
        lat: Number(r.lat),
        lng: Number(r.lng),
        instructions: r.instructions ?? undefined,
        serviceable: Boolean(r.serviceable),
        version: Number(r.version),
      });
    }
  }

  const parseJson = (v: unknown) => (typeof v === 'string' ? JSON.parse(v) : v);

  const [outlets] = await pool.query<mysql.RowDataPacket[]>('SELECT payload_json FROM outlets');
  if (outlets.length > 0) {
    db.outlets.clear();
    for (const r of outlets) {
      const o = parseJson(r.payload_json);
      db.outlets.set(o.id, o);
    }
  }

  const [items] = await pool.query<mysql.RowDataPacket[]>('SELECT payload_json FROM menu_items');
  if (items.length > 0) {
    db.menuItems.clear();
    for (const r of items) {
      const m = parseJson(r.payload_json);
      db.menuItems.set(m.id, m);
    }
  }

  const [orders] = await pool.query<mysql.RowDataPacket[]>('SELECT payload_json FROM orders');
  db.orders.clear();
  for (const r of orders) {
    const o = parseJson(r.payload_json);
    db.orders.set(o.id, o);
  }

  const [reservations] = await pool.query<mysql.RowDataPacket[]>('SELECT payload_json FROM reservations');
  db.reservations.clear();
  for (const r of reservations) {
    const res = parseJson(r.payload_json);
    db.reservations.set(res.id, res);
  }

  const [conns] = await pool.query<mysql.RowDataPacket[]>('SELECT payload_json FROM connector_connections');
  if (conns.length > 0) {
    db.connections.clear();
    for (const r of conns) {
      const c = parseJson(r.payload_json);
      db.connections.set(c.id, c);
    }
  }

  const [confs] = await pool.query<mysql.RowDataPacket[]>('SELECT payload_json FROM integration_conflicts');
  if (confs.length > 0) {
    db.integrationConflicts.clear();
    for (const r of confs) {
      const c = parseJson(r.payload_json);
      db.integrationConflicts.set(c.id, c);
    }
  }

  const [journals] = await pool.query<mysql.RowDataPacket[]>('SELECT payload_json FROM ledger_journals ORDER BY posted_at DESC');
  db.ledgerJournals = journals.map((r: mysql.RowDataPacket) => parseJson(r.payload_json));

  const [tickets] = await pool.query<mysql.RowDataPacket[]>('SELECT payload_json FROM support_tickets');
  db.tickets.clear();
  for (const r of tickets) {
    const t = parseJson(r.payload_json);
    db.tickets.set(t.id, t);
  }

  const [audits] = await pool.query<mysql.RowDataPacket[]>('SELECT payload_json FROM audit_logs ORDER BY created_at DESC LIMIT 200');
  db.auditLogs = audits.map((r: mysql.RowDataPacket) => parseJson(r.payload_json));

  // Hydrate Universal Platform Integration state if previously saved
  try {
    const [snapRows] = await pool.query<mysql.RowDataPacket[]>(
      'SELECT payload_json FROM platform_state_snapshots WHERE snapshot_key = ?',
      ['universal_v1']
    );
    if (snapRows.length > 0 && snapRows[0].payload_json) {
      const snap = parseJson(snapRows[0].payload_json);
      const loadMap = <T>(target: Map<string, T>, entries?: [string, T][]) => {
        if (!Array.isArray(entries) || entries.length === 0) return;
        target.clear();
        for (const [k, v] of entries) target.set(k, v);
      };
      loadMap(platformDb.countries, snap.countries);
      loadMap(platformDb.states, snap.states);
      loadMap(platformDb.districts, snap.districts);
      loadMap(platformDb.cities, snap.cities);
      loadMap(platformDb.localities, snap.localities);
      loadMap(platformDb.postalCodes, snap.postalCodes);
      loadMap(platformDb.deliveryZones, snap.deliveryZones);
      loadMap(platformDb.platforms, snap.platforms);
      loadMap(platformDb.credentials, snap.credentials);
      loadMap(platformDb.apiConfigs, snap.apiConfigs);
      loadMap(platformDb.webhooks, snap.webhooks);
      loadMap(platformDb.rateLimits, snap.rateLimits);
      loadMap(platformDb.locationMappings, snap.locationMappings);
      loadMap(platformDb.fieldMappings, snap.fieldMappings);
      loadMap(platformDb.restaurantMasters, snap.restaurantMasters);
      loadMap(platformDb.restaurantBranches, snap.restaurantBranches);
      loadMap(platformDb.restaurantMappings, snap.restaurantMappings);
      loadMap(platformDb.menuCategories, snap.menuCategories);
      loadMap(platformDb.categoryMappings, snap.categoryMappings);
      loadMap(platformDb.foodItems, snap.foodItems);
      loadMap(platformDb.foodOffers, snap.foodOffers);
      loadMap(platformDb.syncJobs, snap.syncJobs);
      loadMap(platformDb.errors, snap.errors);
      loadMap(platformDb.universalOrders, snap.universalOrders);
      loadMap(platformDb.referralTransactions, snap.referralTransactions);
      loadMap(platformDb.commissionRules, snap.commissionRules);
      loadMap(platformDb.settlements, snap.settlements);
      loadMap(platformDb.permissionMatrix, snap.permissionMatrix);
      if (Array.isArray(snap.priceHistory)) platformDb.priceHistory = snap.priceHistory;
      if (Array.isArray(snap.syncLogs)) platformDb.syncLogs = snap.syncLogs;
      if (Array.isArray(snap.healthChecks)) platformDb.healthChecks = snap.healthChecks;
      if (Array.isArray(snap.auditLogs)) platformDb.auditLogs = snap.auditLogs;
    }
  } catch (err) {
    console.warn('Platform state hydration skipped:', (err as Error).message);
  }
}

export async function persistAllToMysql(): Promise<void> {
  if (!pool) return;

  for (const u of db.users.values()) {
    await pool.query(
      `INSERT INTO users (id, phone_e164, email, name, password_hash, roles_json, outlet_ids_json, locale, marketing_opt_in, status, mfa_enabled, mfa_secret, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE email=VALUES(email), name=VALUES(name), password_hash=VALUES(password_hash),
         roles_json=VALUES(roles_json), outlet_ids_json=VALUES(outlet_ids_json), locale=VALUES(locale), status=VALUES(status),
         mfa_enabled=VALUES(mfa_enabled), mfa_secret=VALUES(mfa_secret)`,
      [
        u.id,
        u.phoneE164,
        u.email ?? null,
        u.name,
        u.passwordHash ?? null,
        JSON.stringify(u.roles),
        JSON.stringify(u.outletIds),
        u.locale,
        u.marketingOptIn ? 1 : 0,
        u.status,
        u.mfaEnabled ? 1 : 0,
        u.mfaSecret ?? null,
        u.createdAt,
      ]
    );
  }

  for (const s of db.sessions.values()) {
    await pool.query(
      `INSERT INTO sessions (token, refresh_token, user_id, expires_at, revoked_at)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE revoked_at=VALUES(revoked_at)`,
      [s.token, s.refreshToken, s.userId, s.expiresAt, s.revokedAt ?? null]
    );
  }

  for (const z of db.zones.values()) {
    await pool.query(
      `INSERT INTO zones (id, city, name, active, base_delivery_fee_minor, cod_enabled, max_cod_minor)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE active=VALUES(active)`,
      [z.id, z.city, z.name, z.active ? 1 : 0, z.baseDeliveryFeeMinor, z.codEnabled ? 1 : 0, z.maxCodMinor]
    );
  }

  for (const a of db.addresses.values()) {
    await pool.query(
      `INSERT INTO addresses (id, customer_id, label, line1, landmark, apartment_gate, city, zone_id, lat, lng, instructions, serviceable, version)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE line1=VALUES(line1), landmark=VALUES(landmark), serviceable=VALUES(serviceable), version=VALUES(version)`,
      [
        a.id,
        a.customerId,
        a.label,
        a.line1,
        a.landmark ?? null,
        a.apartmentGate ?? null,
        a.city,
        a.zoneId,
        a.lat,
        a.lng,
        a.instructions ?? null,
        a.serviceable ? 1 : 0,
        a.version,
      ]
    );
  }

  for (const o of db.outlets.values()) {
    await pool.query(
      `INSERT INTO outlets (id, restaurant_id, name, city, zone_id, fssai_license, is_open, pure_veg, source_class, dine_in_enabled, payload_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE is_open=VALUES(is_open), payload_json=VALUES(payload_json)`,
      [
        o.id,
        o.restaurantId,
        o.name,
        o.city,
        o.zoneId,
        o.fssaiLicense,
        o.isOpen ? 1 : 0,
        o.pureVeg ? 1 : 0,
        o.sourceClass,
        o.dineInEnabled ? 1 : 0,
        JSON.stringify(o),
      ]
    );
  }

  for (const m of db.menuItems.values()) {
    await pool.query(
      `INSERT INTO menu_items (id, outlet_id, category_name, name, diet_label, price_minor, available, payload_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE price_minor=VALUES(price_minor), available=VALUES(available), payload_json=VALUES(payload_json)`,
      [m.id, m.outletId, m.categoryName, m.name, m.dietLabel, m.priceMinor, m.available ? 1 : 0, JSON.stringify(m)]
    );
  }

  for (const c of db.coupons.values()) {
    await pool.query(
      `INSERT INTO coupons (code, funding_party, min_spend_minor, used_count, max_uses, active, payload_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE used_count=VALUES(used_count), active=VALUES(active), payload_json=VALUES(payload_json)`,
      [c.code, c.fundingParty, c.minSpendMinor, c.usedCount, c.maxUses, c.active ? 1 : 0, JSON.stringify(c)]
    );
  }

  for (const o of db.orders.values()) {
    await pool.query(
      `INSERT INTO orders (id, public_ref, customer_id, outlet_id, order_state, payment_state, delivery_state, payment_method, total_minor, created_at, updated_at, payload_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE order_state=VALUES(order_state), payment_state=VALUES(payment_state), delivery_state=VALUES(delivery_state), updated_at=VALUES(updated_at), payload_json=VALUES(payload_json)`,
      [
        o.id,
        o.publicRef,
        o.customerId,
        o.outletId,
        o.orderState,
        o.paymentState,
        o.deliveryState,
        o.paymentMethod,
        o.totalMinor,
        o.createdAt,
        o.updatedAt,
        JSON.stringify(o),
      ]
    );
  }

  for (const r of db.reservations.values()) {
    await pool.query(
      `INSERT INTO reservations (id, public_ref, customer_id, outlet_id, booking_date, slot_label, party_size, status, created_at, payload_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE status=VALUES(status), booking_date=VALUES(booking_date), slot_label=VALUES(slot_label), party_size=VALUES(party_size), payload_json=VALUES(payload_json)`,
      [r.id, r.publicRef, r.customerId, r.outletId, r.date, r.slotLabel, r.partySize, r.status, r.createdAt, JSON.stringify(r)]
    );
  }

  for (const c of db.connections.values()) {
    await pool.query(
      `INSERT INTO connector_connections (id, provider_key, provider_name, connector_class, outlet_id, endpoint_host, status, payload_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE status=VALUES(status), payload_json=VALUES(payload_json)`,
      [c.id, c.providerKey, c.providerName, c.connectorClass, c.outletId, c.endpointHost, c.status, JSON.stringify(c)]
    );
  }

  for (const cf of db.integrationConflicts.values()) {
    await pool.query(
      `INSERT INTO integration_conflicts (id, connection_id, outlet_id, type, status, payload_json)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE status=VALUES(status), payload_json=VALUES(payload_json)`,
      [cf.id, cf.connectionId, cf.outletId, cf.type, cf.status, JSON.stringify(cf)]
    );
  }

  for (const j of db.ledgerJournals) {
    await pool.query(
      `INSERT IGNORE INTO ledger_journals (id, source_type, source_id, event_id, posted_at, payload_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [j.id, j.sourceType, j.sourceId, j.eventId, j.postedAt, JSON.stringify(j)]
    );
  }

  for (const t of db.tickets.values()) {
    await pool.query(
      `INSERT INTO support_tickets (id, customer_id, category, status, created_at, payload_json)
       VALUES (?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE status=VALUES(status), payload_json=VALUES(payload_json)`,
      [t.id, t.customerId, t.category, t.status, t.createdAt, JSON.stringify(t)]
    );
  }

  for (const a of db.auditLogs.slice(0, 100)) {
    await pool.query(
      `INSERT IGNORE INTO audit_logs (id, actor_id, actor_role, action, object_id, created_at, payload_json)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [a.id, a.actorId, a.actorRole, a.action, a.objectId, a.createdAt, JSON.stringify(a)]
    );
  }

  for (const r of db.riders.values()) {
    await pool.query(
      `INSERT INTO riders (id, user_id, name, online, payload_json)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE online=VALUES(online), payload_json=VALUES(payload_json)`,
      [r.id, r.userId, r.name, r.online ? 1 : 0, JSON.stringify(r)]
    );
  }

  // Persist normalized key platform integration tables + atomic snapshot
  for (const c of platformDb.countries.values()) {
    await pool.query(
      `INSERT INTO countries (id, tenant_id, name, code, currency, currency_symbol, calling_code, default_language, timezone, tax_rate_bps, active, payload_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE active=VALUES(active), payload_json=VALUES(payload_json), updated_at=VALUES(updated_at)`,
      [c.id, c.tenantId, c.name, c.code, c.currency, c.currencySymbol, c.callingCode, c.defaultLanguage, c.timezone, c.taxRateBps, c.active ? 1 : 0, JSON.stringify(c), c.createdAt, c.updatedAt]
    );
  }
  for (const p of platformDb.platforms.values()) {
    await pool.query(
      `INSERT INTO platform_integrations (id, tenant_id, code, name, category, adapter_key, is_sandbox, authorization_status, status, enabled, maintenance_mode, payload_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name=VALUES(name), status=VALUES(status), enabled=VALUES(enabled), maintenance_mode=VALUES(maintenance_mode), payload_json=VALUES(payload_json), updated_at=VALUES(updated_at)`,
      [p.id, p.tenantId, p.code, p.name, p.category, p.adapterKey, p.isSandbox ? 1 : 0, p.authorizationStatus, p.status, p.enabled ? 1 : 0, p.maintenanceMode ? 1 : 0, JSON.stringify(p), p.createdAt, p.updatedAt]
    );
  }
  for (const o of platformDb.universalOrders.values()) {
    await pool.query(
      `INSERT INTO external_orders (id, public_ref, platform_id, external_order_id, normalized_status, external_status, total_minor, created_at, payload_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE normalized_status=VALUES(normalized_status), external_status=VALUES(external_status), payload_json=VALUES(payload_json)`,
      [o.id, o.publicRef, o.platformId, o.externalOrderId, o.status, o.externalStatus, o.totalMinor, o.createdAt, JSON.stringify(o)]
    );
  }

  const snapshot = {
    countries: Array.from(platformDb.countries.entries()),
    states: Array.from(platformDb.states.entries()),
    districts: Array.from(platformDb.districts.entries()),
    cities: Array.from(platformDb.cities.entries()),
    localities: Array.from(platformDb.localities.entries()),
    postalCodes: Array.from(platformDb.postalCodes.entries()),
    deliveryZones: Array.from(platformDb.deliveryZones.entries()),
    platforms: Array.from(platformDb.platforms.entries()),
    credentials: Array.from(platformDb.credentials.entries()),
    apiConfigs: Array.from(platformDb.apiConfigs.entries()),
    webhooks: Array.from(platformDb.webhooks.entries()),
    rateLimits: Array.from(platformDb.rateLimits.entries()),
    locationMappings: Array.from(platformDb.locationMappings.entries()),
    fieldMappings: Array.from(platformDb.fieldMappings.entries()),
    restaurantMasters: Array.from(platformDb.restaurantMasters.entries()),
    restaurantBranches: Array.from(platformDb.restaurantBranches.entries()),
    restaurantMappings: Array.from(platformDb.restaurantMappings.entries()),
    menuCategories: Array.from(platformDb.menuCategories.entries()),
    categoryMappings: Array.from(platformDb.categoryMappings.entries()),
    foodItems: Array.from(platformDb.foodItems.entries()),
    foodOffers: Array.from(platformDb.foodOffers.entries()),
    priceHistory: platformDb.priceHistory.slice(0, 200),
    syncJobs: Array.from(platformDb.syncJobs.entries()),
    syncLogs: platformDb.syncLogs.slice(0, 300),
    errors: Array.from(platformDb.errors.entries()),
    healthChecks: platformDb.healthChecks.slice(0, 200),
    universalOrders: Array.from(platformDb.universalOrders.entries()),
    referralTransactions: Array.from(platformDb.referralTransactions.entries()),
    commissionRules: Array.from(platformDb.commissionRules.entries()),
    settlements: Array.from(platformDb.settlements.entries()),
    permissionMatrix: Array.from(platformDb.permissionMatrix.entries()),
    auditLogs: platformDb.auditLogs.slice(0, 300),
  };
  await pool.query(
    `INSERT INTO platform_state_snapshots (snapshot_key, updated_at, payload_json)
     VALUES (?, ?, ?)
     ON DUPLICATE KEY UPDATE updated_at=VALUES(updated_at), payload_json=VALUES(payload_json)`,
    ['universal_v1', new Date().toISOString(), JSON.stringify(snapshot)]
  );
}
