import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export type UserRole = 'SUPER_ADMIN' | 'USER';

export interface UserRecord {
  id: string;
  username: string;
  password_hash: string;
  full_name: string;
  role: UserRole;
  station: string;
  department: string;
  badge_number: string;
  is_active: number;
  must_change_password: number;
  permissions: string;
  can_delete_records: number;
  failed_attempts: number;
  locked_until: string | null;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
}

export const ALL_USER_MODULES = [
  'dashboard',
  'criminals',
  'cases',
  'evidence',
  'officers',
  'stations',
  'reports',
] as const;

export type AppModule = (typeof ALL_USER_MODULES)[number];

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const UPLOAD_BRANDING_DIR = path.resolve(DATA_DIR, 'uploads', 'branding');
const DB_PATH = path.resolve(DATA_DIR, 'ppcms.db');

fs.mkdirSync(DATA_DIR, {recursive: true});
fs.mkdirSync(UPLOAD_BRANDING_DIR, {recursive: true});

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
      station TEXT NOT NULL,
      department TEXT NOT NULL,
      badge_number TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      must_change_password INTEGER NOT NULL DEFAULT 0,
      permissions TEXT NOT NULL DEFAULT '[]',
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
      commander TEXT NOT NULL,
      phone TEXT NOT NULL,
      officer_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS officers (
      id TEXT PRIMARY KEY,
      badge_number TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      rank TEXT NOT NULL,
      station_name TEXT NOT NULL,
      department TEXT NOT NULL,
      phone TEXT NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS criminals (
      id TEXT PRIMARY KEY,
      record_number TEXT UNIQUE NOT NULL,
      full_name TEXT NOT NULL,
      alias TEXT,
      national_id TEXT,
      gender TEXT NOT NULL,
      dob TEXT,
      address TEXT,
      offense_category TEXT NOT NULL,
      risk_level TEXT NOT NULL,
      status TEXT NOT NULL,
      station_name TEXT NOT NULL,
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
      lead_officer TEXT NOT NULL,
      suspect_name TEXT,
      incident_date TEXT NOT NULL,
      summary TEXT NOT NULL,
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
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

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      username TEXT NOT NULL,
      user_role TEXT,
      action TEXT NOT NULL,
      module TEXT NOT NULL,
      target_id TEXT,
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

  // Database-level triggers guaranteeing strictly ONE SUPER_ADMIN account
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
        id, username, password_hash, full_name, role, station, department, badge_number,
        is_active, must_change_password, permissions, can_delete_records, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'SUPER_ADMIN', ?, ?, ?, 1, 1, ?, 1, ?, ?)`
    ).run(
      'usr-super-admin-001',
      bootstrapUser,
      passwordHash,
      'Taliyaha Guud — Maamulaha Sare ee Nidaamka',
      'Taliska Guud — Garoowe',
      'Hoggaanka Diiwaangelinta & Tiknoolajiyadda (CID HQ)',
      'PL-HQ-0001',
      JSON.stringify(ALL_USER_MODULES),
      now,
      now
    );

    db.prepare(
      `INSERT INTO audit_logs (id, user_id, username, user_role, action, module, target_id, details, ip_address, created_at)
       VALUES (?, ?, ?, 'SUPER_ADMIN', 'BOOTSTRAP_SUPER_ADMIN', 'security', ?, ?, '127.0.0.1', ?)`
    ).run(
      crypto.randomUUID(),
      'usr-super-admin-001',
      bootstrapUser,
      'usr-super-admin-001',
      'Akoonka Maamulaha Sare ee koowaad ayaa lagu abuuray habka amniga ee server-ka.',
      now
    );
  }

  // Seed existing Puntland Police stations if empty (preserving existing data on subsequent runs)
  const stationCount = (db.prepare('SELECT COUNT(*) as count FROM stations').get() as {count: number}).count;
  if (stationCount === 0) {
    const insStation = db.prepare(
      'INSERT INTO stations (id, code, name, region, commander, phone, officer_count, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    insStation.run('st-garowe', 'PL-NUG-01', 'Saldhigga Dhexe ee Garoowe', 'Nugaal', 'G/Sare Cabdiraxmaan Maxamed', '+252 90 779 1101', 142, 'Active', now);
    insStation.run('st-bosaso', 'PL-BAR-01', 'Saldhigga Dekedda Boosaaso', 'Bari', 'G/Dhexe Faarax Ciise Warsame', '+252 90 779 2204', 186, 'Active', now);
    insStation.run('st-galkayo', 'PL-MUD-01', 'Saldhigga Waqooyiga Gaalkacyo', 'Mudug', 'G/Sare Axmed Cali Shire', '+252 90 779 3309', 158, 'Active', now);
    insStation.run('st-qardho', 'PL-KAR-01', 'Saldhigga Booliska Qardho', 'Karkaar', 'Dhamme Siciid Muuse Jaamac', '+252 90 779 4402', 94, 'Active', now);
    insStation.run('st-badhan', 'PL-SAN-01', 'Saldhigga Gobolka Sanaag (Badhan)', 'Sanaag', 'Dhamme Maxamuud Nuur Xasan', '+252 90 779 5508', 76, 'Active', now);
  }

  // Seed officers if empty
  const officerCount = (db.prepare('SELECT COUNT(*) as count FROM officers').get() as {count: number}).count;
  if (officerCount === 0) {
    const insOfficer = db.prepare(
      'INSERT INTO officers (id, badge_number, full_name, rank, station_name, department, phone, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    insOfficer.run('off-01', 'PL-1042', 'Dhamme Cabdullaahi Xasan Geelle', 'Dhamme (Captain)', 'Saldhigga Dhexe ee Garoowe', 'Baaritaanka Dambiyada (CID)', '+252 90 771 4201', 'On Duty', now);
    insOfficer.run('off-02', 'PL-1089', 'Laba-Xiddigle Nimco Maxamed Yuusuf', 'Laba-Xiddigle', 'Saldhigga Dekedda Boosaaso', 'Diiwaangelinta & Caddaymaha', '+252 90 772 8830', 'On Duty', now);
    insOfficer.run('off-03', 'PL-1134', 'Xiddigle Liibaan Cumar Faarax', 'Xiddigle', 'Saldhigga Waqooyiga Gaalkacyo', 'Roondada & Amniga Guud', '+252 90 773 1945', 'On Duty', now);
    insOfficer.run('off-04', 'PL-1207', 'Saddex-Xiddigle Hodan Cabdi Salaad', 'Saddex-Xiddigle', 'Saldhigga Booliska Qardho', 'Xafiiska Dembiyada Maaliyadda', '+252 90 774 6120', 'Off Duty', now);
  }

  // Seed criminal records if empty
  const criminalCount = (db.prepare('SELECT COUNT(*) as count FROM criminals').get() as {count: number}).count;
  if (criminalCount === 0) {
    const insCriminal = db.prepare(
      `INSERT INTO criminals (
        id, record_number, full_name, alias, national_id, gender, dob, address,
        offense_category, risk_level, status, station_name, notes, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insCriminal.run(
      'crm-001',
      'PPCMS-CR-2026-0141',
      'Sharmaarke Cali Warsame',
      'Sharmake',
      'PL-ID-884120',
      'Lab',
      '1991-04-12',
      'Xaafadda Hodan, Garoowe',
      'Dhac & Hub Sharci-darro ah',
      'High',
      'In Custody',
      'Saldhigga Dhexe ee Garoowe',
      'Lagu qabtay hawlgal qorshaysan oo ka dhacay kantaroolka bari ee Garoowe.',
      'Puntland',
      now,
      now
    );
    insCriminal.run(
      'crm-002',
      'PPCMS-CR-2026-0142',
      'Cabdirisaaq Muuse Faarax',
      'Risaq Yare',
      'PL-ID-552019',
      'Lab',
      '1988-09-23',
      'Xaafadda New Bosaso, Boosaaso',
      'Tahriibin & Ganacsi Sharci-darro ah',
      'High',
      'Wanted',
      'Saldhigga Dekedda Boosaaso',
      'Baaritaan ayaa ku socda la xiriira doomo si sharci-darro ah dekedda uga baxay.',
      'Puntland',
      now,
      now
    );
    insCriminal.run(
      'crm-003',
      'PPCMS-CR-2026-0143',
      'Xasan Nuur Maxamuud',
      'Xasan Dheere',
      'PL-ID-319402',
      'Lab',
      '1995-01-17',
      'Xaafadda Israac, Gaalkacyo',
      'Been-abuur Dukumeenti & Musuq',
      'Medium',
      'Under Investigation',
      'Saldhigga Waqooyiga Gaalkacyo',
      'Galkiisa waxaa gacanta ku haya waaxda baaritaanka dembiyada maaliyadda.',
      'Puntland',
      now,
      now
    );
    insCriminal.run(
      'crm-004',
      'PPCMS-CR-2026-0144',
      'Fartuun Maxamed Ciise',
      '—',
      'PL-ID-771204',
      'Dheddig',
      '1993-07-05',
      'Xaafadda Qoryacad, Qardho',
      'Khiyaano Ganacsi',
      'Low',
      'Bailed',
      'Saldhigga Booliska Qardho',
      'Damaanad maxkamadeed ayaa lagu sii daayay iyadoo sugeysa dhageysiga dacwadda.',
      'Puntland',
      now,
      now
    );
  }

  // Seed cases if empty
  const caseCount = (db.prepare('SELECT COUNT(*) as count FROM cases').get() as {count: number}).count;
  if (caseCount === 0) {
    const insCase = db.prepare(
      `INSERT INTO cases (
        id, case_number, title, crime_type, priority, status, station_name, lead_officer,
        suspect_name, incident_date, summary, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insCase.run(
      'case-001',
      'PL-CID-2026-088',
      'Baaritaanka Dhaca Gaadiidka Ganacsiga ee Waddada Garoowe-Laascaanood',
      'Dhac Hubaysan',
      'Critical',
      'Open',
      'Saldhigga Dhexe ee Garoowe',
      'Dhamme Cabdullaahi Xasan Geelle',
      'Sharmaarke Cali Warsame',
      '2026-11-18',
      'Ciidanka roondada ayaa gacanta ku dhigay hal eedaysane iyo gaari nooca xamuulka ah.',
      'Puntland',
      now,
      now
    );
    insCase.run(
      'case-002',
      'PL-CID-2026-089',
      'Kiiska Tahriibinta Alaabaha Kontarabanka ee Dekedda Boosaaso',
      'Tahriibin & Kontarabaan',
      'High',
      'In Court',
      'Saldhigga Dekedda Boosaaso',
      'Laba-Xiddigle Nimco Maxamed Yuusuf',
      'Cabdirisaaq Muuse Faarax',
      '2026-11-24',
      'Gal-dacwadeedka waxaa loo gudbiyay Xeer-Ilaalinta Gobolka Bari.',
      'Puntland',
      now,
      now
    );
    insCase.run(
      'case-003',
      'PL-CID-2026-090',
      'Baaritaanka Dukumeentiyada Been-abuurka ah ee Gaalkacyo',
      'Been-abuur & Khiyaano',
      'Medium',
      'Under Review',
      'Saldhigga Waqooyiga Gaalkacyo',
      'Xiddigle Liibaan Cumar Faarax',
      'Xasan Nuur Maxamuud',
      '2026-12-01',
      'Shaabado been-abuur ah iyo kombuyuutarro ayaa lagu hayaa kaydka caddaymaha.',
      'Puntland',
      now,
      now
    );
  }

  // Seed evidence if empty
  const evidenceCount = (db.prepare('SELECT COUNT(*) as count FROM evidence').get() as {count: number}).count;
  if (evidenceCount === 0) {
    const insEv = db.prepare(
      `INSERT INTO evidence (
        id, evidence_code, case_number, item_name, category, custody_location,
        collected_by, collected_at, chain_status, description, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insEv.run(
      'ev-001',
      'EVD-2026-301',
      'PL-CID-2026-088',
      'Taleefan Gacanta & Kaarka SIM (Locked)',
      'Digital Device',
      'Qolka Kaydka Caddaymaha — Garoowe HQ (Locker A-14)',
      'Dhamme Cabdullaahi Xasan Geelle',
      '2026-11-18',
      'Secured',
      'Waxaa lagu shaabadeeyay bacda caddaynta si loogu sameeyo baaritaan dhijitaal ah.',
      'Puntland',
      now
    );
    insEv.run(
      'ev-002',
      'EVD-2026-302',
      'PL-CID-2026-089',
      'Rasiidhada Maraakiibta & Dukumeentiyo Shixnad',
      'Documents',
      'Kaydka Dekedda Boosaaso (Vault B-03)',
      'Laba-Xiddigle Nimco Maxamed Yuusuf',
      '2026-11-24',
      'Submitted to Court',
      'Nuqullo rasmiga ah iyo rasiidho been-abuur ah oo loo gudbiyay maxkamadda.',
      'Puntland',
      now
    );
    insEv.run(
      'ev-003',
      'EVD-2026-303',
      'PL-CID-2026-090',
      'Shaabado & Laptop HP ProBook',
      'Digital Device',
      'Saldhigga Waqooyiga Gaalkacyo (Room C-02)',
      'Xiddigle Liibaan Cumar Faarax',
      '2026-12-01',
      'Lab Analysis',
      'Waxaa lagu hayaa baaritaanka farsamada si loo xaqiijiyo daabacaadda been-abuurka ah.',
      'Puntland',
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
