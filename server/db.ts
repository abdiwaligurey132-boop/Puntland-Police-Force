import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type UserRole = 'SUPER_ADMIN' | 'USER';

export const ALL_ACTION_PERMISSIONS = [
  'view',
  'create',
  'edit',
  'delete',
  'approve',
  'export_pdf',
  'download',
  'manage',
] as const;

export type ActionPermission = (typeof ALL_ACTION_PERMISSIONS)[number];
export type ActionPermissionsMap = Record<ActionPermission, boolean>;

export const ALL_USER_MODULES = [
  'dashboard',
  'criminals',
  'cases',
  'evidence',
  'officers',
  'stations',
  'communications',
  'reports',
  'audit_logs',
] as const;

export type AppModule = (typeof ALL_USER_MODULES)[number];

export interface UserRecord {
  id: string;
  username: string;
  password_hash: string;
  full_name: string;
  role: UserRole;
  role_title: string;
  status: string;
  station: string;
  department: string;
  badge_number: string;
  is_active: number;
  must_change_password: number;
  permissions: string;
  action_permissions: string;
  can_delete_records: number;
  failed_attempts: number;
  locked_until: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOAD_BRANDING_DIR = path.resolve(DATA_DIR, 'uploads', 'branding');
export const UPLOAD_RECORDS_DIR = path.resolve(DATA_DIR, 'uploads', 'records');
export const UPLOAD_DOCS_DIR = path.resolve(DATA_DIR, 'uploads', 'documents');
export const BACKUPS_DIR = path.resolve(DATA_DIR, 'backups');
export const DB_PATH = path.resolve(DATA_DIR, 'ppcms.db');

fs.mkdirSync(DATA_DIR, {recursive: true});
fs.mkdirSync(UPLOAD_BRANDING_DIR, {recursive: true});
fs.mkdirSync(UPLOAD_RECORDS_DIR, {recursive: true});
fs.mkdirSync(UPLOAD_DOCS_DIR, {recursive: true});
fs.mkdirSync(BACKUPS_DIR, {recursive: true});

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, hexHash] = parts;
  const expected = Buffer.from(hexHash, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) {
    return false;
  }
  return crypto.timingSafeEqual(expected, actual);
}

export function defaultActionPermissions(canDelete = false): ActionPermissionsMap {
  return {
    view: true,
    create: true,
    edit: true,
    delete: canDelete,
    approve: false,
    export_pdf: true,
    download: true,
    manage: false,
  };
}

export function fullActionPermissions(): ActionPermissionsMap {
  return {
    view: true,
    create: true,
    edit: true,
    delete: true,
    approve: true,
    export_pdf: true,
    download: true,
    manage: true,
  };
}

export function parseActionPermissions(raw: string | null | undefined, canDeleteFallback: boolean, isSuperAdmin: boolean): ActionPermissionsMap {
  if (isSuperAdmin) return fullActionPermissions();
  const base = defaultActionPermissions(canDeleteFallback);
  if (!raw || raw === '{}') return base;
  try {
    const parsed = JSON.parse(raw) as Partial<Record<ActionPermission, unknown>>;
    for (const key of ALL_ACTION_PERMISSIONS) {
      if (typeof parsed[key] === 'boolean') {
        base[key] = parsed[key] as boolean;
      }
    }
    if (canDeleteFallback) {
      base.delete = true;
    }
    return base;
  } catch {
    return base;
  }
}

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS logos (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      is_builtin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS homepage_images (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      caption TEXT NOT NULL,
      file_path TEXT NOT NULL,
      display_order INTEGER NOT NULL,
      in_slideshow INTEGER NOT NULL DEFAULT 1,
      is_main INTEGER NOT NULL DEFAULT 0,
      is_builtin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('SUPER_ADMIN', 'USER')),
      role_title TEXT DEFAULT 'Police Officer',
      status TEXT DEFAULT 'Active',
      station TEXT NOT NULL,
      department TEXT NOT NULL,
      badge_number TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      must_change_password INTEGER NOT NULL DEFAULT 0,
      permissions TEXT NOT NULL DEFAULT '[]',
      action_permissions TEXT NOT NULL DEFAULT '{}',
      can_delete_records INTEGER NOT NULL DEFAULT 0,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      last_login_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT UNIQUE NOT NULL,
      ip_address TEXT,
      user_agent TEXT,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      revoked INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS stations (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      region TEXT NOT NULL,
      district TEXT DEFAULT '',
      commander TEXT NOT NULL,
      commander_photo_path TEXT DEFAULT '',
      phone TEXT NOT NULL,
      email TEXT DEFAULT '',
      address TEXT DEFAULT '',
      logo_path TEXT DEFAULT '',
      officer_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS officers (
      id TEXT PRIMARY KEY,
      badge_number TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      gender TEXT DEFAULT 'Lab',
      rank TEXT NOT NULL,
      station_name TEXT NOT NULL,
      region TEXT DEFAULT '',
      district TEXT DEFAULT '',
      department TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT DEFAULT '',
      registration_date TEXT DEFAULT '',
      photo_path TEXT DEFAULT '',
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS officer_history (
      id TEXT PRIMARY KEY,
      officer_id TEXT NOT NULL,
      action TEXT NOT NULL,
      details TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS criminals (
      id TEXT PRIMARY KEY,
      record_number TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      alias TEXT,
      national_id TEXT,
      gender TEXT NOT NULL,
      age INTEGER,
      dob TEXT,
      address TEXT,
      offense_category TEXT NOT NULL,
      case_number TEXT DEFAULT '',
      registration_date TEXT DEFAULT '',
      photo_path TEXT DEFAULT '',
      risk_level TEXT NOT NULL,
      status TEXT NOT NULL,
      station_name TEXT NOT NULL,
      region TEXT DEFAULT '',
      is_confidential INTEGER NOT NULL DEFAULT 0,
      notes TEXT,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS cases (
      id TEXT PRIMARY KEY,
      case_number TEXT UNIQUE NOT NULL,
      title TEXT NOT NULL,
      crime_type TEXT NOT NULL,
      priority TEXT NOT NULL,
      status TEXT NOT NULL,
      station_name TEXT NOT NULL,
      region TEXT DEFAULT '',
      lead_officer TEXT NOT NULL,
      suspect_name TEXT,
      incident_date TEXT NOT NULL,
      summary TEXT NOT NULL,
      authorized_notes TEXT DEFAULT '',
      is_confidential INTEGER NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS case_attachments (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      uploaded_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS case_history (
      id TEXT PRIMARY KEY,
      case_id TEXT NOT NULL,
      action TEXT NOT NULL,
      old_status TEXT DEFAULT '',
      new_status TEXT DEFAULT '',
      note TEXT NOT NULL,
      actor_id TEXT,
      actor_name TEXT NOT NULL,
      station_name TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS evidence (
      id TEXT PRIMARY KEY,
      evidence_code TEXT UNIQUE NOT NULL,
      case_number TEXT NOT NULL,
      item_name TEXT NOT NULL,
      category TEXT NOT NULL,
      custody_location TEXT NOT NULL,
      collected_by TEXT NOT NULL,
      collected_at TEXT NOT NULL,
      chain_status TEXT NOT NULL,
      description TEXT,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inter_station_requests (
      id TEXT PRIMARY KEY,
      reference_number TEXT UNIQUE NOT NULL,
      sending_station TEXT NOT NULL,
      receiving_station TEXT NOT NULL,
      requesting_officer_id TEXT,
      requesting_officer_name TEXT NOT NULL,
      related_case_number TEXT DEFAULT '',
      request_date TEXT NOT NULL,
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'Normal',
      status TEXT NOT NULL DEFAULT 'Pending',
      approved_for_sharing INTEGER NOT NULL DEFAULT 0,
      approved_by TEXT DEFAULT '',
      approved_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inter_station_responses (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      reference_number TEXT NOT NULL,
      related_case_number TEXT DEFAULT '',
      responding_station TEXT NOT NULL,
      responding_officer_id TEXT,
      responding_officer_name TEXT NOT NULL,
      response_date TEXT NOT NULL,
      message TEXT NOT NULL,
      case_status TEXT DEFAULT '',
      authorized_signature TEXT NOT NULL,
      station_logo_path TEXT DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inter_station_attachments (
      id TEXT PRIMARY KEY,
      request_id TEXT NOT NULL,
      response_id TEXT,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      mime_type TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      uploaded_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      target_role TEXT DEFAULT 'ALL',
      target_station TEXT DEFAULT '',
      target_user_id TEXT DEFAULT '',
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      related_id TEXT DEFAULT '',
      related_module TEXT DEFAULT 'dashboard',
      created_by TEXT DEFAULT 'System',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notification_reads (
      notification_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      read_at TEXT NOT NULL,
      PRIMARY KEY (notification_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS backups (
      id TEXT PRIMARY KEY,
      filename TEXT NOT NULL,
      backup_type TEXT NOT NULL,
      file_size INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Completed',
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      username TEXT NOT NULL,
      user_role TEXT,
      action TEXT NOT NULL,
      module TEXT NOT NULL,
      target_id TEXT,
      station TEXT DEFAULT '',
      details TEXT NOT NULL,
      ip_address TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS login_attempts (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      success INTEGER NOT NULL,
      reason TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL
    );
  `);

  // Non-destructive column migrations for existing databases
  const ensureColumn = (table: string, column: string, definition: string) => {
    const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{name: string}>;
    if (!cols.some((c) => c.name === column)) {
      db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
  };

  ensureColumn('users', 'role_title', "TEXT DEFAULT 'Police Officer'");
  ensureColumn('users', 'status', "TEXT DEFAULT 'Active'");
  ensureColumn('users', 'action_permissions', "TEXT DEFAULT '{}'");

  ensureColumn('stations', 'district', "TEXT DEFAULT ''");
  ensureColumn('stations', 'commander_photo_path', "TEXT DEFAULT ''");
  ensureColumn('stations', 'email', "TEXT DEFAULT ''");
  ensureColumn('stations', 'address', "TEXT DEFAULT ''");
  ensureColumn('stations', 'logo_path', "TEXT DEFAULT ''");

  ensureColumn('officers', 'gender', "TEXT DEFAULT 'Lab'");
  ensureColumn('officers', 'region', "TEXT DEFAULT ''");
  ensureColumn('officers', 'district', "TEXT DEFAULT ''");
  ensureColumn('officers', 'address', "TEXT DEFAULT ''");
  ensureColumn('officers', 'registration_date', "TEXT DEFAULT ''");
  ensureColumn('officers', 'photo_path', "TEXT DEFAULT ''");

  ensureColumn('criminals', 'age', 'INTEGER');
  ensureColumn('criminals', 'case_number', "TEXT DEFAULT ''");
  ensureColumn('criminals', 'registration_date', "TEXT DEFAULT ''");
  ensureColumn('criminals', 'photo_path', "TEXT DEFAULT ''");
  ensureColumn('criminals', 'region', "TEXT DEFAULT ''");
  ensureColumn('criminals', 'is_confidential', 'INTEGER NOT NULL DEFAULT 0');

  ensureColumn('cases', 'region', "TEXT DEFAULT ''");
  ensureColumn('cases', 'authorized_notes', "TEXT DEFAULT ''");
  ensureColumn('cases', 'is_confidential', 'INTEGER NOT NULL DEFAULT 0');

  ensureColumn('audit_logs', 'station', "TEXT DEFAULT ''");

  // Database-level triggers protecting the single SUPER_ADMIN account unconditionally
  db.exec(`
    CREATE TRIGGER IF NOT EXISTS prevent_multiple_super_admins_insert
    BEFORE INSERT ON users
    WHEN NEW.role = 'SUPER_ADMIN'
    BEGIN
      SELECT CASE
        WHEN (SELECT COUNT(*) FROM users WHERE role = 'SUPER_ADMIN') >= 1
        THEN RAISE(ABORT, 'Only one Super Admin account is permitted in PPCMS')
      END;
    END;

    CREATE TRIGGER IF NOT EXISTS prevent_multiple_super_admins_update
    BEFORE UPDATE OF role ON users
    WHEN NEW.role = 'SUPER_ADMIN' AND OLD.role != 'SUPER_ADMIN'
    BEGIN
      SELECT CASE
        WHEN (SELECT COUNT(*) FROM users WHERE role = 'SUPER_ADMIN') >= 1
        THEN RAISE(ABORT, 'Cannot promote user: only one Super Admin account is permitted')
      END;
    END;

    CREATE TRIGGER IF NOT EXISTS prevent_super_admin_delete
    BEFORE DELETE ON users
    WHEN OLD.role = 'SUPER_ADMIN'
    BEGIN
      SELECT RAISE(ABORT, 'Super Admin account cannot be deleted');
    END;

    CREATE TRIGGER IF NOT EXISTS prevent_super_admin_demote
    BEFORE UPDATE OF role, is_active, status ON users
    WHEN OLD.role = 'SUPER_ADMIN' AND (NEW.role != 'SUPER_ADMIN' OR NEW.is_active != 1 OR NEW.status != 'Active')
    BEGIN
      SELECT RAISE(ABORT, 'Super Admin account role and active status cannot be revoked');
    END;
  `);

  // Performance & search indexes
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_criminals_record_number ON criminals(record_number);
    CREATE INDEX IF NOT EXISTS idx_criminals_case_number ON criminals(case_number);
    CREATE INDEX IF NOT EXISTS idx_criminals_station_name ON criminals(station_name);
    CREATE INDEX IF NOT EXISTS idx_criminals_region ON criminals(region);
    CREATE INDEX IF NOT EXISTS idx_criminals_status ON criminals(status);
    CREATE INDEX IF NOT EXISTS idx_criminals_reg_date ON criminals(registration_date);

    CREATE INDEX IF NOT EXISTS idx_officers_badge ON officers(badge_number);
    CREATE INDEX IF NOT EXISTS idx_officers_station ON officers(station_name);
    CREATE INDEX IF NOT EXISTS idx_officers_region ON officers(region);
    CREATE INDEX IF NOT EXISTS idx_officers_status ON officers(status);

    CREATE INDEX IF NOT EXISTS idx_cases_number ON cases(case_number);
    CREATE INDEX IF NOT EXISTS idx_cases_station ON cases(station_name);
    CREATE INDEX IF NOT EXISTS idx_cases_region ON cases(region);
    CREATE INDEX IF NOT EXISTS idx_cases_status ON cases(status);
    CREATE INDEX IF NOT EXISTS idx_cases_date ON cases(incident_date);

    CREATE INDEX IF NOT EXISTS idx_stations_region ON stations(region);
    CREATE INDEX IF NOT EXISTS idx_stations_status ON stations(status);

    CREATE INDEX IF NOT EXISTS idx_comm_ref ON inter_station_requests(reference_number);
    CREATE INDEX IF NOT EXISTS idx_comm_sending ON inter_station_requests(sending_station);
    CREATE INDEX IF NOT EXISTS idx_comm_receiving ON inter_station_requests(receiving_station);
    CREATE INDEX IF NOT EXISTS idx_comm_status ON inter_station_requests(status);
    CREATE INDEX IF NOT EXISTS idx_comm_case ON inter_station_requests(related_case_number);

    CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
    CREATE INDEX IF NOT EXISTS idx_audit_username ON audit_logs(username);
    CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at);
  `);

  // Backfill dates and existing SUPER_ADMIN state (remove forced password-change gate)
  db.exec(`
    UPDATE officers
    SET registration_date = substr(created_at, 1, 10)
    WHERE registration_date IS NULL OR registration_date = '';

    UPDATE criminals
    SET registration_date = substr(created_at, 1, 10)
    WHERE registration_date IS NULL OR registration_date = '';

    UPDATE users
    SET role_title = 'Super Admin', status = 'Active', must_change_password = 0
    WHERE role = 'SUPER_ADMIN';

    UPDATE users
    SET status = CASE WHEN is_active = 1 THEN 'Active' ELSE 'Inactive' END
    WHERE status IS NULL OR status = '';
  `);

  const now = new Date().toISOString();

  // Seed default logos if empty
  const logoCount = (db.prepare('SELECT COUNT(*) as count FROM logos').get() as {count: number}).count;
  if (logoCount === 0) {
    const insertLogo = db.prepare(
      'INSERT INTO logos (id, name, file_path, mime_type, is_builtin, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    );
    insertLogo.run(
      'logo-emblem-shield',
      'Astaanta Gaashaanka Booliska Puntland (Naqshad 1)',
      '/src/assets/images/puntland_police_emblem_1_1796535769661.jpg',
      'image/jpeg',
      1,
      now
    );
    insertLogo.run(
      'logo-emblem-seal',
      'Shaabadda Rasmiga ah ee Booliska Puntland (Naqshad 2)',
      '/src/assets/images/puntland_police_emblem_2_1796535769788.jpg',
      'image/jpeg',
      1,
      now
    );
  }

  // Seed default homepage images if empty
  const imageCount = (db.prepare('SELECT COUNT(*) as count FROM homepage_images').get() as {count: number}).count;
  if (imageCount === 0) {
    const insertImg = db.prepare(
      'INSERT INTO homepage_images (id, title, caption, file_path, display_order, in_slideshow, is_main, is_builtin, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    insertImg.run(
      'hero-hq',
      'Taliska Guud ee Booliska Puntland — Garoowe',
      'Xarunta Dhexe ee Taliska Ciidanka Booliska Dowladda Puntland oo u adeegta amniga iyo caddaaladda bulshada.',
      '/src/assets/images/hero_police_headquarters_1796535771061.jpg',
      1,
      1,
      1,
      1,
      now
    );
    insertImg.run(
      'hero-fleet',
      'Gaadiidka Roondada ee Ciidanka Booliska',
      'Gaadiidka casriga ah ee roondada iyo jawaabta degdegga ah ee gobollada Puntland.',
      '/src/assets/images/police_patrol_vehicles_1796535771261.jpg',
      2,
      1,
      0,
      1,
      now
    );
    insertImg.run(
      'hero-command',
      'Xarunta Diiwaangelinta iyo Baaritaanka Dambiyada',
      'Falanqaynta kiisaska, xogta dambiilayaasha, iyo isku-duwidda howlgallada saldhigyada.',
      '/src/assets/images/police_command_center_1796535772392.jpg',
      3,
      1,
      0,
      1,
      now
    );
    insertImg.run(
      'hero-patrol',
      'Booliska iyo Bulshada Puntland',
      'Iskaashiga booliska iyo shacabka si loo xoojiyo nabadda iyo xasilloonida magaalooyinka.',
      '/src/assets/images/police_community_patrol_1796535771799.jpg',
      4,
      1,
      0,
      1,
      now
    );
  }

  // Seed default system settings if missing
  const defaultSettings: Record<string, string> = {
    system_name: 'Puntland Police Criminal Management System',
    system_short_name: 'PPCMS',
    organization_name: 'Ciidanka Booliska Dowladda Puntland',
    contact_phone: '+252 90 779 0000',
    contact_email: 'info@police.pl.so',
    contact_address: 'Taliska Guud ee Booliska, Garoowe, Puntland',
    default_language: 'so',
    active_logo_id: 'logo-emblem-shield',
    main_bg_image_id: 'hero-hq',
    slideshow_enabled: '1',
    slideshow_interval_ms: '6000',
    min_password_length: '8',
    require_strong_password: '1',
    max_login_attempts: '5',
    session_timeout_minutes: '120',
    primary_color: '#0b1f3a',
    accent_color: '#c59b27',
    auto_backup_enabled: '1',
    auto_backup_interval_hours: '24',
  };

  const upsertSetting = db.prepare(
    'INSERT OR IGNORE INTO system_settings (key, value, updated_at) VALUES (?, ?, ?)'
  );
  for (const [key, value] of Object.entries(defaultSettings)) {
    upsertSetting.run(key, value, now);
  }

  // First-time secure server-side setup for the single SUPER_ADMIN account
  const superAdminCount = (
    db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'SUPER_ADMIN'").get() as {count: number}
  ).count;

  if (superAdminCount === 0) {
    const bootstrapUser = (process.env.PPCMS_BOOTSTRAP_ADMIN_USER || 'Puntland').trim();
    const bootstrapPass = process.env.PPCMS_BOOTSTRAP_ADMIN_PASS || 'Puntland1212';
    const passwordHash = hashPassword(bootstrapPass);

    db.prepare(
      `INSERT INTO users (
        id, username, password_hash, full_name, role, role_title, status, station, department, badge_number,
        is_active, must_change_password, permissions, action_permissions, can_delete_records, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'SUPER_ADMIN', 'Super Admin', 'Active', ?, ?, ?, 1, 0, ?, ?, 1, ?, ?)`
    ).run(
      'usr-super-admin-001',
      bootstrapUser,
      passwordHash,
      'Taliyaha Guud — Maamulaha Sare ee Nidaamka',
      'Taliska Guud — Garoowe',
      'Hoggaanka Diiwaangelinta & Tiknoolajiyadda (CID HQ)',
      'PL-HQ-0001',
      JSON.stringify(ALL_USER_MODULES),
      JSON.stringify(fullActionPermissions()),
      now,
      now
    );

    db.prepare(
      `INSERT INTO audit_logs (id, user_id, username, user_role, action, module, target_id, station, details, ip_address, created_at)
       VALUES (?, ?, ?, 'SUPER_ADMIN', 'BOOTSTRAP_SUPER_ADMIN', 'security', ?, 'Taliska Guud — Garoowe', ?, '127.0.0.1', ?)`
    ).run(
      crypto.randomUUID(),
      'usr-super-admin-001',
      bootstrapUser,
      'usr-super-admin-001',
      'Akoonka Maamulaha Sare ee koowaad ayaa lagu abuuray habka amniga ee server-ka.',
      now
    );
  }

  // Seed Puntland Police stations if empty (preserving existing data on subsequent runs)
  const stationCount = (db.prepare('SELECT COUNT(*) as count FROM stations').get() as {count: number}).count;
  if (stationCount === 0) {
    const insStation = db.prepare(
      `INSERT INTO stations (
        id, code, name, region, district, commander, commander_photo_path, phone, email, address, logo_path, officer_count, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, '', ?, ?, ?, '', ?, 'Active', ?)`
    );
    insStation.run('st-garowe', 'PL-NUG-01', 'Saldhigga Dhexe ee Garoowe', 'Nugaal', 'Garoowe', 'G/Sare Cabdiraxmaan Maxamed', '+252 90 779 1101', 'garowe@police.pl.so', 'Bartamaha Garoowe, Gobolka Nugaal', 142, now);
    insStation.run('st-bosaso', 'PL-BAR-01', 'Saldhigga Dekedda Boosaaso', 'Bari', 'Boosaaso', 'G/Dhexe Faarax Ciise Warsame', '+252 90 779 2204', 'bosaso@police.pl.so', 'Waddada Dekedda, Boosaaso, Gobolka Bari', 186, now);
    insStation.run('st-galkayo', 'PL-MUD-01', 'Saldhigga Waqooyiga Gaalkacyo', 'Mudug', 'Gaalkacyo', 'G/Sare Axmed Cali Shire', '+252 90 779 3309', 'galkacyo@police.pl.so', 'Waqooyiga Gaalkacyo, Gobolka Mudug', 158, now);
    insStation.run('st-qardho', 'PL-KAR-01', 'Saldhigga Booliska Qardho', 'Karkaar', 'Qardho', 'Dhamme Siciid Muuse Jaamac', '+252 90 779 4402', 'qardho@police.pl.so', 'Bartamaha Qardho, Gobolka Karkaar', 94, now);
    insStation.run('st-badhan', 'PL-SAN-01', 'Saldhigga Gobolka Sanaag (Badhan)', 'Sanaag', 'Badhan', 'Dhamme Maxamuud Nuur Xasan', '+252 90 779 5508', 'badhan@police.pl.so', 'Magaalada Badhan, Gobolka Sanaag', 76, now);
  } else {
    // Enrich existing seeded stations cleanly if their district/email/address are empty
    const stationBackfills: Array<[string, string, string, string]> = [
      ['st-garowe', 'Garoowe', 'garowe@police.pl.so', 'Bartamaha Garoowe, Gobolka Nugaal'],
      ['st-bosaso', 'Boosaaso', 'bosaso@police.pl.so', 'Waddada Dekedda, Boosaaso, Gobolka Bari'],
      ['st-galkayo', 'Gaalkacyo', 'galkacyo@police.pl.so', 'Waqooyiga Gaalkacyo, Gobolka Mudug'],
      ['st-qardho', 'Qardho', 'qardho@police.pl.so', 'Bartamaha Qardho, Gobolka Karkaar'],
      ['st-badhan', 'Badhan', 'badhan@police.pl.so', 'Magaalada Badhan, Gobolka Sanaag'],
    ];
    const updStation = db.prepare(
      `UPDATE stations SET
        district = CASE WHEN district = '' THEN ? ELSE district END,
        email = CASE WHEN email = '' THEN ? ELSE email END,
        address = CASE WHEN address = '' THEN ? ELSE address END
       WHERE id = ?`
    );
    for (const [id, district, email, address] of stationBackfills) {
      updStation.run(district, email, address, id);
    }
  }

  // Seed officers if empty
  const officerCount = (db.prepare('SELECT COUNT(*) as count FROM officers').get() as {count: number}).count;
  if (officerCount === 0) {
    const insOfficer = db.prepare(
      'INSERT INTO officers (id, badge_number, full_name, gender, rank, station_name, region, district, department, phone, address, registration_date, photo_path, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    const today = now.slice(0, 10);
    insOfficer.run('off-01', 'PL-1042', 'Dhamme Cabdullaahi Xasan Geelle', 'Lab', 'Dhamme (Captain)', 'Saldhigga Dhexe ee Garoowe', 'Nugaal', 'Garoowe', 'Baaritaanka Dambiyada (CID)', '+252 90 771 4201', 'Xaafadda 1-da Agoosto, Garoowe', today, '', 'On Duty', now);
    insOfficer.run('off-02', 'PL-1089', 'Laba-Xiddigle Nimco Maxamed Yuusuf', 'Dheddig', 'Laba-Xiddigle', 'Saldhigga Dekedda Boosaaso', 'Bari', 'Boosaaso', 'Diiwaangelinta & Caddaymaha', '+252 90 772 8830', 'Xaafadda Biyo Kulule, Boosaaso', today, '', 'On Duty', now);
    insOfficer.run('off-03', 'PL-1134', 'Xiddigle Liibaan Cumar Faarax', 'Lab', 'Xiddigle', 'Saldhigga Waqooyiga Gaalkacyo', 'Mudug', 'Gaalkacyo', 'Roondada & Amniga Guud', '+252 90 773 1945', 'Xaafadda Garsoor, Gaalkacyo', today, '', 'On Duty', now);
    insOfficer.run('off-04', 'PL-1207', 'Saddex-Xiddigle Hodan Cabdi Salaad', 'Dheddig', 'Saddex-Xiddigle', 'Saldhigga Booliska Qardho', 'Karkaar', 'Qardho', 'Xafiiska Dembiyada Maaliyadda', '+252 90 774 6120', 'Xaafadda Xingood, Qardho', today, '', 'Off Duty', now);
  }

  // Seed criminal records if empty
  const criminalCount = (db.prepare('SELECT COUNT(*) as count FROM criminals').get() as {count: number}).count;
  if (criminalCount === 0) {
    const insCriminal = db.prepare(
      `INSERT INTO criminals (
        id, record_number, full_name, alias, national_id, gender, age, dob, address,
        offense_category, case_number, registration_date, photo_path,
        risk_level, status, station_name, region, is_confidential, notes, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?)`
    );
    const today = now.slice(0, 10);
    insCriminal.run('crm-001', 'PPCMS-CR-2026-0141', 'Sharmaarke Cali Warsame', 'Sharmake', 'PL-ID-884120', 'Lab', 35, '1991-04-12', 'Xaafadda Hodan, Garoowe', 'Dhac & Hub Sharci-darro ah', 'PL-CID-2026-088', today, '', 'High', 'In Custody', 'Saldhigga Dhexe ee Garoowe', 'Nugaal', 'Lagu qabtay hawlgal qorshaysan oo ka dhacay kantaroolka bari ee Garoowe.', 'Puntland', now, now);
    insCriminal.run('crm-002', 'PPCMS-CR-2026-0142', 'Cabdirisaaq Muuse Faarax', 'Risaq Yare', 'PL-ID-552019', 'Lab', 38, '1988-09-23', 'Xaafadda New Bosaso, Boosaaso', 'Tahriibin & Ganacsi Sharci-darro ah', 'PL-CID-2026-089', today, '', 'High', 'Wanted', 'Saldhigga Dekedda Boosaaso', 'Bari', 'Baaritaan ayaa ku socda la xiriira doomo si sharci-darro ah dekedda uga baxay.', 'Puntland', now, now);
    insCriminal.run('crm-003', 'PPCMS-CR-2026-0143', 'Xasan Nuur Maxamuud', 'Xasan Dheere', 'PL-ID-319402', 'Lab', 31, '1995-01-17', 'Xaafadda Israac, Gaalkacyo', 'Been-abuur Dukumeenti & Musuq', 'PL-CID-2026-090', today, '', 'Medium', 'Under Investigation', 'Saldhigga Waqooyiga Gaalkacyo', 'Mudug', 'Galkiisa waxaa gacanta ku haya waaxda baaritaanka dembiyada maaliyadda.', 'Puntland', now, now);
    insCriminal.run('crm-004', 'PPCMS-CR-2026-0144', 'Fartuun Maxamed Ciise', '—', 'PL-ID-771204', 'Dheddig', 33, '1993-07-05', 'Xaafadda Qoryacad, Qardho', 'Khiyaano Ganacsi', 'PL-CID-2026-091', today, '', 'Low', 'Bailed', 'Saldhigga Booliska Qardho', 'Karkaar', 'Damaanad maxkamadeed ayaa lagu sii daayay iyadoo sugeysa dhageysiga dacwadda.', 'Puntland', now, now);
  }

  // Seed cases if empty
  const caseCount = (db.prepare('SELECT COUNT(*) as count FROM cases').get() as {count: number}).count;
  if (caseCount === 0) {
    const insCase = db.prepare(
      `INSERT INTO cases (
        id, case_number, title, crime_type, priority, status, station_name, region, lead_officer,
        suspect_name, incident_date, summary, authorized_notes, is_confidential, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`
    );
    insCase.run('case-001', 'PL-CID-2026-088', 'Baaritaanka Dhaca Gaadiidka Ganacsiga ee Waddada Garoowe-Laascaanood', 'Dhac Hubaysan', 'Critical', 'Under Investigation', 'Saldhigga Dhexe ee Garoowe', 'Nugaal', 'Dhamme Cabdullaahi Xasan Geelle', 'Sharmaarke Cali Warsame', '2026-11-18', 'Ciidanka roondada ayaa gacanta ku dhigay hal eedaysane iyo gaari nooca xamuulka ah.', 'Xogta baaritaanka bilowga ah waxaa loo diray Taliska Guud.', 'Puntland', now, now);
    insCase.run('case-002', 'PL-CID-2026-089', 'Kiiska Tahriibinta Alaabaha Kontarabanka ee Dekedda Boosaaso', 'Tahriibin & Kontarabaan', 'High', 'In Court', 'Saldhigga Dekedda Boosaaso', 'Bari', 'Laba-Xiddigle Nimco Maxamed Yuusuf', 'Cabdirisaaq Muuse Faarax', '2026-11-24', 'Gal-dacwadeedka waxaa loo gudbiyay Xeer-Ilaalinta Gobolka Bari.', 'Maxkamadda Gobolka Bari ayaa muddaysay dhageysiga koowaad.', 'Puntland', now, now);
    insCase.run('case-003', 'PL-CID-2026-090', 'Baaritaanka Dukumeentiyada Been-abuurka ah ee Gaalkacyo', 'Been-abuur & Khiyaano', 'Medium', 'Pending', 'Saldhigga Waqooyiga Gaalkacyo', 'Mudug', 'Xiddigle Liibaan Cumar Faarax', 'Xasan Nuur Maxamuud', '2026-12-01', 'Shaabado been-abuur ah iyo kombuyuutarro ayaa lagu hayaa kaydka caddaymaha.', 'Waxaa la sugayaa warbixinta shaybaarka dhijitaalka.', 'Puntland', now, now);
  }

  // Backfill region for existing criminals/officers/cases based on station match
  db.exec(`
    UPDATE criminals SET region = COALESCE((SELECT s.region FROM stations s WHERE s.name = criminals.station_name LIMIT 1), '') WHERE region IS NULL OR region = '';
    UPDATE officers SET region = COALESCE((SELECT s.region FROM stations s WHERE s.name = officers.station_name LIMIT 1), ''), district = COALESCE((SELECT s.district FROM stations s WHERE s.name = officers.station_name LIMIT 1), '') WHERE region IS NULL OR region = '';
    UPDATE cases SET region = COALESCE((SELECT s.region FROM stations s WHERE s.name = cases.station_name LIMIT 1), '') WHERE region IS NULL OR region = '';
  `);

  // Seed evidence if empty
  const evidenceCount = (db.prepare('SELECT COUNT(*) as count FROM evidence').get() as {count: number}).count;
  if (evidenceCount === 0) {
    const insEv = db.prepare(
      `INSERT INTO evidence (
        id, evidence_code, case_number, item_name, category, custody_location,
        collected_by, collected_at, chain_status, description, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insEv.run('ev-001', 'EVD-2026-301', 'PL-CID-2026-088', 'Taleefan Gacanta & Kaarka SIM (Locked)', 'Digital Device', 'Qolka Kaydka Caddaymaha — Garoowe HQ (Locker A-14)', 'Dhamme Cabdullaahi Xasan Geelle', '2026-11-18', 'Secured', 'Waxaa lagu shaabadeeyay bacda caddaynta si loogu sameeyo baaritaan dhijitaal ah.', 'Puntland', now);
    insEv.run('ev-002', 'EVD-2026-302', 'PL-CID-2026-089', 'Rasiidhada Maraakiibta & Dukumeentiyo Shixnad', 'Documents', 'Kaydka Dekedda Boosaaso (Vault B-03)', 'Laba-Xiddigle Nimco Maxamed Yuusuf', '2026-11-24', 'Submitted to Court', 'Nuqullo rasmiga ah iyo rasiidho been-abuur ah oo loo gudbiyay maxkamadda.', 'Puntland', now);
    insEv.run('ev-003', 'EVD-2026-303', 'PL-CID-2026-090', 'Shaabado & Laptop HP ProBook', 'Digital Device', 'Saldhigga Waqooyiga Gaalkacyo (Room C-02)', 'Xiddigle Liibaan Cumar Faarax', '2026-12-01', 'Lab Analysis', 'Waxaa lagu hayaa baaritaanka farsamada si loo xaqiijiyo daabacaadda been-abuurka ah.', 'Puntland', now);
  }

  // Seed an example inter-station request if empty so commanders see the workflow structure immediately
  const commCount = (db.prepare('SELECT COUNT(*) as count FROM inter_station_requests').get() as {count: number}).count;
  if (commCount === 0) {
    const reqId = 'comm-req-001';
    db.prepare(
      `INSERT INTO inter_station_requests (
        id, reference_number, sending_station, receiving_station, requesting_officer_id, requesting_officer_name,
        related_case_number, request_date, subject, message, priority, status, approved_for_sharing, approved_by, approved_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, ?, 'High', 'Replied', 1, ?, ?, ?, ?)`
    ).run(
      reqId,
      'PL-COMM-2026-0001',
      'Saldhigga Waqooyiga Gaalkacyo',
      'Saldhigga Dhexe ee Garoowe',
      'G/Sare Axmed Cali Shire',
      'PL-CID-2026-088',
      now.slice(0, 10),
      'Codsi Xog & Xaqiijin Kiiska PL-CID-2026-088',
      'Taliska Saldhigga Gaalkacyo wuxuu codsanayaa nuqulka warbixinta horudhaca ah iyo aqoonsiga eedaysanaha kiiska PL-CID-2026-088 maadaama gaari la xiriira uu maray kantaroolka Mudug.',
      'G/Sare Cabdiraxmaan Maxamed',
      now,
      now,
      now
    );

    db.prepare(
      `INSERT INTO inter_station_responses (
        id, request_id, reference_number, related_case_number, responding_station, responding_officer_id,
        responding_officer_name, response_date, message, case_status, authorized_signature, station_logo_path, created_at
      ) VALUES (?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, '', ?)`
    ).run(
      'comm-res-001',
      reqId,
      'PL-RESP-2026-0001',
      'PL-CID-2026-088',
      'Saldhigga Dhexe ee Garoowe',
      'G/Sare Cabdiraxmaan Maxamed',
      now.slice(0, 10),
      'Codsigiinna waa la helay waana la ansixiyay wadaagga xogta. Eedaysane Sharmaarke Cali Warsame wuxuu ku jiraa gacanta saldhigga Garoowe; faahfaahinta gaariga iyo caddeymaha ayaa diyaar u ah baaritaanka wadajirka ah.',
      'Under Investigation',
      'G/Sare Cabdiraxmaan Maxamed — Taliyaha Saldhigga Dhexe ee Garoowe',
      now
    );
  }
}

export function getSettingsMap(): Record<string, string> {
  const rows = db.prepare('SELECT key, value FROM system_settings').all() as Array<{key: string; value: string}>;
  const map: Record<string, string> = {};
  for (const row of rows) {
    map[row.key] = row.value;
  }
  return map;
}

export function setSetting(key: string, value: string): void {
  db.prepare(
    `INSERT INTO system_settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, value, new Date().toISOString());
}
