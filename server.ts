import 'dotenv/config';
import express from 'express';
import type {Request, Response, NextFunction} from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {createServer as createViteServer} from 'vite';
import {
  ALL_USER_MODULES,
  db,
  getSettingsMap,
  hashPassword,
  initializeDatabase,
  setSetting,
  UPLOAD_BRANDING_DIR,
  verifyPassword,
  type AppModule,
  type UserRecord,
} from './server/db.ts';
import {
  createSession,
  detectValidatedImageType,
  getClientIp,
  recordAuditLog,
  recordLoginAttempt,
  requireAuth,
  requireModulePermission,
  requirePasswordChanged,
  requireSuperAdmin,
  sanitizeText,
  validatePasswordAgainstPolicy,
  type AuthedRequest,
} from './server/security.ts';

initializeDatabase();

const app = express();
const PORT = 3000;

app.set('trust proxy', true);
app.use(express.json({limit: '2mb'}));

// Security response headers
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

const uploadLogoMulter = multer({
  storage: multer.memoryStorage(),
  limits: {fileSize: 2 * 1024 * 1024}, // 2MB max for logos
});

const uploadPhotoMulter = multer({
  storage: multer.memoryStorage(),
  limits: {fileSize: 5 * 1024 * 1024}, // 5MB max for homepage photos
});

function saveValidatedImageFile(buffer: Buffer, prefix: string): {filePath: string; mimeType: string} {
  const detected = detectValidatedImageType(buffer);
  if (!detected) {
    throw new Error('INVALID_IMAGE_FORMAT');
  }
  const safeName = `${prefix}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${detected.ext}`;
  const targetPath = path.resolve(UPLOAD_BRANDING_DIR, safeName);
  if (!targetPath.startsWith(UPLOAD_BRANDING_DIR + path.sep)) {
    throw new Error('PATH_TRAVERSAL_BLOCKED');
  }
  fs.writeFileSync(targetPath, buffer);
  return {filePath: `/uploads/branding/${safeName}`, mimeType: detected.mime};
}

function safeRemoveUploadedFile(filePath: string): void {
  if (!filePath.startsWith('/uploads/branding/')) return;
  const baseName = path.basename(filePath);
  if (!/^[a-zA-Z0-9_-]+\.(png|jpg|webp)$/.test(baseName)) return;
  const resolved = path.resolve(UPLOAD_BRANDING_DIR, baseName);
  if (!resolved.startsWith(UPLOAD_BRANDING_DIR + path.sep)) return;
  if (fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }
}

// Serve uploaded branding media safely
app.get('/uploads/branding/:filename', (req: Request, res: Response) => {
  const filename = sanitizeText(req.params.filename, 120);
  if (!/^[a-zA-Z0-9_-]+\.(png|jpg|webp)$/.test(filename)) {
    res.status(404).end();
    return;
  }
  const resolved = path.resolve(UPLOAD_BRANDING_DIR, filename);
  if (!resolved.startsWith(UPLOAD_BRANDING_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).end();
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(resolved);
});

// ============================================================================
// PUBLIC BRANDING ENDPOINT (non-confidential settings & imagery only)
// ============================================================================
app.get('/api/public/branding', (_req: Request, res: Response) => {
  const settings = getSettingsMap();
  const logos = db.prepare('SELECT id, name, file_path, mime_type, is_builtin, created_at FROM logos ORDER BY created_at ASC').all() as Array<{
    id: string;
    name: string;
    file_path: string;
    mime_type: string;
    is_builtin: number;
    created_at: string;
  }>;

  const activeLogo = logos.find((l) => l.id === settings.active_logo_id) || logos[0] || null;

  const images = db
    .prepare(
      'SELECT id, title, caption, file_path, display_order, in_slideshow, is_main, is_builtin, created_at FROM homepage_images ORDER BY display_order ASC, created_at ASC'
    )
    .all() as Array<{
    id: string;
    title: string;
    caption: string;
    file_path: string;
    display_order: number;
    in_slideshow: number;
    is_main: number;
    is_builtin: number;
    created_at: string;
  }>;

  const mainImage =
    images.find((img) => img.id === settings.main_bg_image_id) ||
    images.find((img) => img.is_main === 1) ||
    images[0] ||
    null;

  const slideshowImages = images.filter((img) => img.in_slideshow === 1);

  res.json({
    systemName: settings.system_name || 'Puntland Police Criminal Management System',
    systemShortName: settings.system_short_name || 'PPCMS',
    organizationName: settings.organization_name || 'Ciidanka Booliska Dowladda Puntland',
    contactPhone: settings.contact_phone || '+252 90 779 0000',
    contactEmail: settings.contact_email || 'info@police.pl.so',
    contactAddress: settings.contact_address || 'Taliska Guud ee Booliska, Garoowe, Puntland',
    defaultLanguage: settings.default_language === 'en' ? 'en' : 'so',
    activeLogo,
    mainImage,
    slideshowEnabled: settings.slideshow_enabled === '1',
    slideshowIntervalMs: parseInt(settings.slideshow_interval_ms || '6000', 10) || 6000,
    slideshowImages,
    allHomepageImages: images,
  });
});

// ============================================================================
// AUTHENTICATION ENDPOINTS
// ============================================================================
app.post('/api/auth/login', (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const userAgent = sanitizeText(req.headers['user-agent'] || '', 250);
  const username = sanitizeText(req.body?.username, 80);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!username || !password) {
    res.status(400).json({error: 'Fadlan geli magaca isticmaalaha iyo ereyga sirta ah.'});
    return;
  }

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as UserRecord | undefined;

  if (!user) {
    recordLoginAttempt({username, success: false, reason: 'Akoonka ma jiro', ipAddress: ip});
    res.status(401).json({error: 'Magaca isticmaalaha ama ereyga sirta ahi waa khalad.'});
    return;
  }

  if (user.is_active !== 1) {
    recordLoginAttempt({username, success: false, reason: 'Akoonku waa xiran yahay (Inactive)', ipAddress: ip});
    res.status(403).json({error: 'Akoonkan waa la joojiyay. Fadlan la xiriir Maamulaha Sare.'});
    return;
  }

  if (user.locked_until && new Date(user.locked_until).getTime() > Date.now()) {
    recordLoginAttempt({username, success: false, reason: 'Akoonku si ku meel gaar ah ayuu u xiran yahay', ipAddress: ip});
    res.status(423).json({
      error: 'Isku dayo badan oo khaldan awgood, akoonkan si ku meel gaar ah ayaa loo xiray. Sug 15 daqiiqo.',
    });
    return;
  }

  const valid = verifyPassword(password, user.password_hash);
  if (!valid) {
    const settings = getSettingsMap();
    const maxAttempts = Math.max(3, parseInt(settings.max_login_attempts || '5', 10) || 5);
    const nextFailed = user.failed_attempts + 1;
    let lockedUntil: string | null = null;
    if (nextFailed >= maxAttempts) {
      lockedUntil = new Date(Date.now() + 15 * 60 * 1000).toISOString();
    }
    db.prepare('UPDATE users SET failed_attempts = ?, locked_until = ?, updated_at = ? WHERE id = ?').run(
      nextFailed,
      lockedUntil,
      new Date().toISOString(),
      user.id
    );
    recordLoginAttempt({username, success: false, reason: 'Ereyga sirta ah oo khaldan', ipAddress: ip});
    res.status(401).json({error: 'Magaca isticmaalaha ama ereyga sirta ahi waa khalad.'});
    return;
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE users SET failed_attempts = 0, locked_until = NULL, last_login_at = ?, updated_at = ? WHERE id = ?').run(
    now,
    now,
    user.id
  );

  const session = createSession(user.id, ip, userAgent);
  recordLoginAttempt({username: user.username, success: true, reason: 'Guul', ipAddress: ip});
  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'LOGIN',
    module: 'auth',
    targetId: user.id,
    details: 'Isticmaaluhu wuxuu si guul leh u galay nidaamka PPCMS.',
    ipAddress: ip,
  });

  let parsedPermissions: AppModule[] = [];
  try {
    parsedPermissions = JSON.parse(user.permissions);
  } catch {
    parsedPermissions = [];
  }

  res.json({
    token: session.token,
    expiresAt: session.expiresAt,
    user: {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
      station: user.station,
      department: user.department,
      badge_number: user.badge_number,
      must_change_password: user.must_change_password === 1,
      permissions: user.role === 'SUPER_ADMIN' ? [...ALL_USER_MODULES] : parsedPermissions,
      can_delete_records: user.role === 'SUPER_ADMIN' || user.can_delete_records === 1,
    },
  });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  db.prepare('UPDATE sessions SET revoked = 1 WHERE id = ?').run(user.session_id);
  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'LOGOUT',
    module: 'auth',
    targetId: user.id,
    details: 'Isticmaaluhu wuu ka baxay nidaamka.',
    ipAddress: getClientIp(req),
  });
  res.json({ok: true});
});

app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
  res.json({user: req.user});
});

app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res: Response) => {
  const authUser = req.user!;
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!currentPassword || !newPassword) {
    res.status(400).json({error: 'Fadlan buuxi ereyga sirta ah ee hadda iyo kan cusub.'});
    return;
  }

  const dbUser = db.prepare('SELECT * FROM users WHERE id = ?').get(authUser.id) as UserRecord | undefined;
  if (!dbUser || !verifyPassword(currentPassword, dbUser.password_hash)) {
    res.status(401).json({error: 'Ereyga sirta ah ee hadda jira ma saxna.'});
    return;
  }

  if (currentPassword === newPassword) {
    res.status(400).json({error: 'Ereyga sirta ah ee cusub kama mid noqon karo kii hore.'});
    return;
  }

  const policyError = validatePasswordAgainstPolicy(newPassword);
  if (policyError) {
    res.status(400).json({error: policyError});
    return;
  }

  const newHash = hashPassword(newPassword);
  db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?').run(
    newHash,
    new Date().toISOString(),
    authUser.id
  );

  recordAuditLog({
    userId: authUser.id,
    username: authUser.username,
    userRole: authUser.role,
    action: 'CHANGE_PASSWORD',
    module: 'auth',
    targetId: authUser.id,
    details: 'Ereyga sirta ah ayaa la beddelay.',
    ipAddress: getClientIp(req),
  });

  res.json({ok: true, mustChangePassword: false});
});

// ============================================================================
// OPERATIONAL DASHBOARD & MODULES (RBAC PROTECTED)
// ============================================================================
app.get('/api/dashboard/summary', requireAuth, requirePasswordChanged, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const perms = new Set(user.permissions);

  const criminalsCount = perms.has('criminals')
    ? (db.prepare('SELECT COUNT(*) as count FROM criminals').get() as {count: number}).count
    : null;
  const wantedCount = perms.has('criminals')
    ? (db.prepare("SELECT COUNT(*) as count FROM criminals WHERE status = 'Wanted'").get() as {count: number}).count
    : null;
  const openCasesCount = perms.has('cases')
    ? (db.prepare("SELECT COUNT(*) as count FROM cases WHERE status IN ('Open', 'Under Review', 'In Court')").get() as {count: number}).count
    : null;
  const totalCasesCount = perms.has('cases')
    ? (db.prepare('SELECT COUNT(*) as count FROM cases').get() as {count: number}).count
    : null;
  const evidenceCount = perms.has('evidence')
    ? (db.prepare('SELECT COUNT(*) as count FROM evidence').get() as {count: number}).count
    : null;
  const officersCount = perms.has('officers')
    ? (db.prepare('SELECT COUNT(*) as count FROM officers').get() as {count: number}).count
    : null;
  const stationsCount = perms.has('stations')
    ? (db.prepare('SELECT COUNT(*) as count FROM stations').get() as {count: number}).count
    : null;

  const recentCases = perms.has('cases')
    ? db.prepare('SELECT * FROM cases ORDER BY updated_at DESC LIMIT 5').all()
    : [];
  const recentCriminals = perms.has('criminals')
    ? db.prepare('SELECT * FROM criminals ORDER BY updated_at DESC LIMIT 5').all()
    : [];
  const stations = perms.has('stations')
    ? db.prepare('SELECT * FROM stations ORDER BY officer_count DESC').all()
    : [];

  res.json({
    counts: {
      criminals: criminalsCount,
      wanted: wantedCount,
      openCases: openCasesCount,
      totalCases: totalCasesCount,
      evidence: evidenceCount,
      officers: officersCount,
      stations: stationsCount,
    },
    recentCases,
    recentCriminals,
    stations,
  });
});

// CRIMINALS MODULE
app.get('/api/criminals', requireAuth, requireModulePermission('criminals'), (_req: AuthedRequest, res: Response) => {
  const rows = db.prepare('SELECT * FROM criminals ORDER BY updated_at DESC').all();
  res.json({items: rows});
});

app.post('/api/criminals', requireAuth, requireModulePermission('criminals'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const fullName = sanitizeText(req.body?.full_name, 140);
  const offenseCategory = sanitizeText(req.body?.offense_category, 140);
  const stationName = sanitizeText(req.body?.station_name, 140);
  if (!fullName || !offenseCategory || !stationName) {
    res.status(400).json({error: 'Magaca buuxa, nooca dembiga, iyo saldhigga waa lagama maarmaan.'});
    return;
  }

  const id = `crm-${crypto.randomUUID().slice(0, 8)}`;
  const recordNumber =
    sanitizeText(req.body?.record_number, 40) ||
    `PPCMS-CR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO criminals (
      id, record_number, full_name, alias, national_id, gender, dob, address,
      offense_category, risk_level, status, station_name, notes, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    recordNumber,
    fullName,
    sanitizeText(req.body?.alias, 80) || '—',
    sanitizeText(req.body?.national_id, 60) || '—',
    sanitizeText(req.body?.gender, 30) || 'Lab',
    sanitizeText(req.body?.dob, 30) || '',
    sanitizeText(req.body?.address, 200) || '',
    offenseCategory,
    sanitizeText(req.body?.risk_level, 30) || 'Medium',
    sanitizeText(req.body?.status, 40) || 'Under Investigation',
    stationName,
    sanitizeText(req.body?.notes, 800) || '',
    user.username,
    now,
    now
  );

  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'CREATE_CRIMINAL_RECORD',
    module: 'criminals',
    targetId: id,
    details: `Waxaa la diiwaangeliyay eedaysane cusub: ${fullName} (${recordNumber}).`,
    ipAddress: getClientIp(req),
  });

  const created = db.prepare('SELECT * FROM criminals WHERE id = ?').get(id);
  res.status(201).json({item: created});
});

app.put('/api/criminals/:id', requireAuth, requireModulePermission('criminals'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const existing = db.prepare('SELECT * FROM criminals WHERE id = ?').get(id) as Record<string, string> | undefined;
  if (!existing) {
    res.status(404).json({error: 'Diiwaanka lama helin.'});
    return;
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE criminals SET
      full_name = ?, alias = ?, national_id = ?, gender = ?, dob = ?, address = ?,
      offense_category = ?, risk_level = ?, status = ?, station_name = ?, notes = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    sanitizeText(req.body?.full_name, 140) || existing.full_name,
    sanitizeText(req.body?.alias, 80) || existing.alias,
    sanitizeText(req.body?.national_id, 60) || existing.national_id,
    sanitizeText(req.body?.gender, 30) || existing.gender,
    sanitizeText(req.body?.dob, 30) ?? existing.dob,
    sanitizeText(req.body?.address, 200) ?? existing.address,
    sanitizeText(req.body?.offense_category, 140) || existing.offense_category,
    sanitizeText(req.body?.risk_level, 30) || existing.risk_level,
    sanitizeText(req.body?.status, 40) || existing.status,
    sanitizeText(req.body?.station_name, 140) || existing.station_name,
    sanitizeText(req.body?.notes, 800) ?? existing.notes,
    now,
    id
  );

  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'UPDATE_CRIMINAL_RECORD',
    module: 'criminals',
    targetId: id,
    details: `Waxaa la cusboonaysiiyay diiwaanka ${existing.record_number}.`,
    ipAddress: getClientIp(req),
  });

  res.json({item: db.prepare('SELECT * FROM criminals WHERE id = ?').get(id)});
});

app.delete('/api/criminals/:id', requireAuth, requireModulePermission('criminals', true), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const existing = db.prepare('SELECT * FROM criminals WHERE id = ?').get(id) as Record<string, string> | undefined;
  if (!existing) {
    res.status(404).json({error: 'Diiwaanka lama helin.'});
    return;
  }
  db.prepare('DELETE FROM criminals WHERE id = ?').run(id);
  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'DELETE_CRIMINAL_RECORD',
    module: 'criminals',
    targetId: id,
    details: `Waxaa la tirtiray diiwaanka dambiilaha ${existing.full_name} (${existing.record_number}).`,
    ipAddress: getClientIp(req),
  });
  res.json({ok: true});
});

// CASES MODULE
app.get('/api/cases', requireAuth, requireModulePermission('cases'), (_req: AuthedRequest, res: Response) => {
  const rows = db.prepare('SELECT * FROM cases ORDER BY updated_at DESC').all();
  res.json({items: rows});
});

app.post('/api/cases', requireAuth, requireModulePermission('cases'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const title = sanitizeText(req.body?.title, 180);
  const crimeType = sanitizeText(req.body?.crime_type, 100);
  const stationName = sanitizeText(req.body?.station_name, 140);
  const leadOfficer = sanitizeText(req.body?.lead_officer, 140);
  const summary = sanitizeText(req.body?.summary, 1000);
  if (!title || !crimeType || !stationName || !leadOfficer) {
    res.status(400).json({error: 'Cinwaanka kiiska, nooca dembiga, saldhigga, iyo sarkaalka hoggaaminaya waa waajib.'});
    return;
  }

  const id = `case-${crypto.randomUUID().slice(0, 8)}`;
  const caseNumber =
    sanitizeText(req.body?.case_number, 40) ||
    `PL-CID-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO cases (
      id, case_number, title, crime_type, priority, status, station_name, lead_officer,
      suspect_name, incident_date, summary, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    caseNumber,
    title,
    crimeType,
    sanitizeText(req.body?.priority, 30) || 'Medium',
    sanitizeText(req.body?.status, 40) || 'Open',
    stationName,
    leadOfficer,
    sanitizeText(req.body?.suspect_name, 140) || 'La baarayo',
    sanitizeText(req.body?.incident_date, 30) || now.slice(0, 10),
    summary || 'Baaritaan bilow ah ayaa socda.',
    user.username,
    now,
    now
  );

  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'CREATE_CASE',
    module: 'cases',
    targetId: id,
    details: `Kiis cusub ayaa la furay: ${caseNumber} — ${title}.`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({item: db.prepare('SELECT * FROM cases WHERE id = ?').get(id)});
});

app.put('/api/cases/:id', requireAuth, requireModulePermission('cases'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const existing = db.prepare('SELECT * FROM cases WHERE id = ?').get(id) as Record<string, string> | undefined;
  if (!existing) {
    res.status(404).json({error: 'Kiiska lama helin.'});
    return;
  }
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE cases SET
      title = ?, crime_type = ?, priority = ?, status = ?, station_name = ?,
      lead_officer = ?, suspect_name = ?, incident_date = ?, summary = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    sanitizeText(req.body?.title, 180) || existing.title,
    sanitizeText(req.body?.crime_type, 100) || existing.crime_type,
    sanitizeText(req.body?.priority, 30) || existing.priority,
    sanitizeText(req.body?.status, 40) || existing.status,
    sanitizeText(req.body?.station_name, 140) || existing.station_name,
    sanitizeText(req.body?.lead_officer, 140) || existing.lead_officer,
    sanitizeText(req.body?.suspect_name, 140) ?? existing.suspect_name,
    sanitizeText(req.body?.incident_date, 30) || existing.incident_date,
    sanitizeText(req.body?.summary, 1000) ?? existing.summary,
    now,
    id
  );

  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'UPDATE_CASE',
    module: 'cases',
    targetId: id,
    details: `Kiiska ${existing.case_number} waa la cusboonaysiiyay.`,
    ipAddress: getClientIp(req),
  });

  res.json({item: db.prepare('SELECT * FROM cases WHERE id = ?').get(id)});
});

app.delete('/api/cases/:id', requireAuth, requireModulePermission('cases', true), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const existing = db.prepare('SELECT * FROM cases WHERE id = ?').get(id) as Record<string, string> | undefined;
  if (!existing) {
    res.status(404).json({error: 'Kiiska lama helin.'});
    return;
  }
  db.prepare('DELETE FROM cases WHERE id = ?').run(id);
  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'DELETE_CASE',
    module: 'cases',
    targetId: id,
    details: `Kiiska ${existing.case_number} waa la tirtiray.`,
    ipAddress: getClientIp(req),
  });
  res.json({ok: true});
});

// EVIDENCE MODULE
app.get('/api/evidence', requireAuth, requireModulePermission('evidence'), (_req: AuthedRequest, res: Response) => {
  const rows = db.prepare('SELECT * FROM evidence ORDER BY created_at DESC').all();
  res.json({items: rows});
});

app.post('/api/evidence', requireAuth, requireModulePermission('evidence'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const caseNumber = sanitizeText(req.body?.case_number, 60);
  const itemName = sanitizeText(req.body?.item_name, 160);
  const custodyLocation = sanitizeText(req.body?.custody_location, 160);
  if (!caseNumber || !itemName || !custodyLocation) {
    res.status(400).json({error: 'Lambarka kiiska, magaca caddaynta, iyo goobta kaydka waa waajib.'});
    return;
  }
  const id = `ev-${crypto.randomUUID().slice(0, 8)}`;
  const evidenceCode =
    sanitizeText(req.body?.evidence_code, 40) ||
    `EVD-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO evidence (
      id, evidence_code, case_number, item_name, category, custody_location,
      collected_by, collected_at, chain_status, description, created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    evidenceCode,
    caseNumber,
    itemName,
    sanitizeText(req.body?.category, 80) || 'Physical Item',
    custodyLocation,
    sanitizeText(req.body?.collected_by, 120) || user.full_name,
    sanitizeText(req.body?.collected_at, 30) || now.slice(0, 10),
    sanitizeText(req.body?.chain_status, 60) || 'Secured',
    sanitizeText(req.body?.description, 600) || '',
    user.username,
    now
  );

  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'CREATE_EVIDENCE',
    module: 'evidence',
    targetId: id,
    details: `Caddayn cusub ayaa la diiwaangeliyay: ${evidenceCode} (${itemName}).`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({item: db.prepare('SELECT * FROM evidence WHERE id = ?').get(id)});
});

app.put('/api/evidence/:id', requireAuth, requireModulePermission('evidence'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const existing = db.prepare('SELECT * FROM evidence WHERE id = ?').get(id) as Record<string, string> | undefined;
  if (!existing) {
    res.status(404).json({error: 'Caddaynta lama helin.'});
    return;
  }

  db.prepare(
    `UPDATE evidence SET
      case_number = ?, item_name = ?, category = ?, custody_location = ?,
      collected_by = ?, chain_status = ?, description = ?
     WHERE id = ?`
  ).run(
    sanitizeText(req.body?.case_number, 60) || existing.case_number,
    sanitizeText(req.body?.item_name, 160) || existing.item_name,
    sanitizeText(req.body?.category, 80) || existing.category,
    sanitizeText(req.body?.custody_location, 160) || existing.custody_location,
    sanitizeText(req.body?.collected_by, 120) || existing.collected_by,
    sanitizeText(req.body?.chain_status, 60) || existing.chain_status,
    sanitizeText(req.body?.description, 600) ?? existing.description,
    id
  );

  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'UPDATE_EVIDENCE',
    module: 'evidence',
    targetId: id,
    details: `Xogta caddaynta ${existing.evidence_code} waa la cusboonaysiiyay.`,
    ipAddress: getClientIp(req),
  });

  res.json({item: db.prepare('SELECT * FROM evidence WHERE id = ?').get(id)});
});

app.delete('/api/evidence/:id', requireAuth, requireModulePermission('evidence', true), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const existing = db.prepare('SELECT * FROM evidence WHERE id = ?').get(id) as Record<string, string> | undefined;
  if (!existing) {
    res.status(404).json({error: 'Caddaynta lama helin.'});
    return;
  }
  db.prepare('DELETE FROM evidence WHERE id = ?').run(id);
  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'DELETE_EVIDENCE',
    module: 'evidence',
    targetId: id,
    details: `Caddaynta ${existing.evidence_code} waa la tirtiray.`,
    ipAddress: getClientIp(req),
  });
  res.json({ok: true});
});

// OFFICERS MODULE
app.get('/api/officers', requireAuth, requireModulePermission('officers'), (_req: AuthedRequest, res: Response) => {
  const rows = db.prepare('SELECT * FROM officers ORDER BY created_at DESC').all();
  res.json({items: rows});
});

app.post('/api/officers', requireAuth, requireModulePermission('officers'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const fullName = sanitizeText(req.body?.full_name, 140);
  const badgeNumber = sanitizeText(req.body?.badge_number, 40);
  const rank = sanitizeText(req.body?.rank, 80);
  const stationName = sanitizeText(req.body?.station_name, 140);
  if (!fullName || !badgeNumber || !rank || !stationName) {
    res.status(400).json({error: 'Magaca sarkaalka, lambarka aqoonsiga, darajada, iyo saldhigga waa waajib.'});
    return;
  }
  const id = `off-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();
  try {
    db.prepare(
      `INSERT INTO officers (id, badge_number, full_name, rank, station_name, department, phone, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      badgeNumber,
      fullName,
      rank,
      stationName,
      sanitizeText(req.body?.department, 120) || 'Roondada & Amniga',
      sanitizeText(req.body?.phone, 40) || '+252 90',
      sanitizeText(req.body?.status, 40) || 'On Duty',
      now
    );
  } catch {
    res.status(409).json({error: 'Lambarkan aqoonsiga sarkaalka horay ayuu u diiwaangashan yahay.'});
    return;
  }

  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'CREATE_OFFICER',
    module: 'officers',
    targetId: id,
    details: `Sarkaal cusub ayaa la diiwaangeliyay: ${fullName} (${badgeNumber}).`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({item: db.prepare('SELECT * FROM officers WHERE id = ?').get(id)});
});

app.put('/api/officers/:id', requireAuth, requireModulePermission('officers'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const existing = db.prepare('SELECT * FROM officers WHERE id = ?').get(id) as Record<string, string> | undefined;
  if (!existing) {
    res.status(404).json({error: 'Sarkaalka lama helin.'});
    return;
  }
  db.prepare(
    `UPDATE officers SET full_name = ?, rank = ?, station_name = ?, department = ?, phone = ?, status = ? WHERE id = ?`
  ).run(
    sanitizeText(req.body?.full_name, 140) || existing.full_name,
    sanitizeText(req.body?.rank, 80) || existing.rank,
    sanitizeText(req.body?.station_name, 140) || existing.station_name,
    sanitizeText(req.body?.department, 120) || existing.department,
    sanitizeText(req.body?.phone, 40) || existing.phone,
    sanitizeText(req.body?.status, 40) || existing.status,
    id
  );
  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'UPDATE_OFFICER',
    module: 'officers',
    targetId: id,
    details: `Xogta sarkaalka ${existing.badge_number} waa la cusboonaysiiyay.`,
    ipAddress: getClientIp(req),
  });
  res.json({item: db.prepare('SELECT * FROM officers WHERE id = ?').get(id)});
});

app.delete('/api/officers/:id', requireAuth, requireModulePermission('officers', true), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const existing = db.prepare('SELECT * FROM officers WHERE id = ?').get(id) as Record<string, string> | undefined;
  if (!existing) {
    res.status(404).json({error: 'Sarkaalka lama helin.'});
    return;
  }
  db.prepare('DELETE FROM officers WHERE id = ?').run(id);
  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'DELETE_OFFICER',
    module: 'officers',
    targetId: id,
    details: `Sarkaalka ${existing.full_name} (${existing.badge_number}) waa la tirtiray.`,
    ipAddress: getClientIp(req),
  });
  res.json({ok: true});
});

// STATIONS MODULE
app.get('/api/stations', requireAuth, requireModulePermission('stations'), (_req: AuthedRequest, res: Response) => {
  const rows = db.prepare('SELECT * FROM stations ORDER BY name ASC').all();
  res.json({items: rows});
});

app.post('/api/stations', requireAuth, requireModulePermission('stations'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const name = sanitizeText(req.body?.name, 140);
  const region = sanitizeText(req.body?.region, 80);
  const commander = sanitizeText(req.body?.commander, 140);
  if (!name || !region || !commander) {
    res.status(400).json({error: 'Magaca saldhigga, gobolka, iyo taliyaha waa waajib.'});
    return;
  }
  const id = `st-${crypto.randomUUID().slice(0, 8)}`;
  const code = sanitizeText(req.body?.code, 30) || `PL-${region.slice(0, 3).toUpperCase()}-${Math.floor(10 + Math.random() * 89)}`;
  const officerCount = Math.max(0, parseInt(String(req.body?.officer_count ?? 25), 10) || 0);
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO stations (id, code, name, region, commander, phone, officer_count, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    code,
    name,
    region,
    commander,
    sanitizeText(req.body?.phone, 40) || '+252 90',
    officerCount,
    sanitizeText(req.body?.status, 30) || 'Active',
    now
  );

  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'CREATE_STATION',
    module: 'stations',
    targetId: id,
    details: `Saldhig cusub ayaa la diiwaangeliyay: ${name} (${region}).`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({item: db.prepare('SELECT * FROM stations WHERE id = ?').get(id)});
});

app.put('/api/stations/:id', requireAuth, requireModulePermission('stations'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const existing = db.prepare('SELECT * FROM stations WHERE id = ?').get(id) as Record<string, string | number> | undefined;
  if (!existing) {
    res.status(404).json({error: 'Saldhigga lama helin.'});
    return;
  }
  db.prepare(
    `UPDATE stations SET name = ?, region = ?, commander = ?, phone = ?, officer_count = ?, status = ? WHERE id = ?`
  ).run(
    sanitizeText(req.body?.name, 140) || String(existing.name),
    sanitizeText(req.body?.region, 80) || String(existing.region),
    sanitizeText(req.body?.commander, 140) || String(existing.commander),
    sanitizeText(req.body?.phone, 40) || String(existing.phone),
    req.body?.officer_count !== undefined ? Math.max(0, parseInt(String(req.body.officer_count), 10) || 0) : existing.officer_count,
    sanitizeText(req.body?.status, 30) || String(existing.status),
    id
  );
  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'UPDATE_STATION',
    module: 'stations',
    targetId: id,
    details: `Saldhigga ${existing.name} waa la cusboonaysiiyay.`,
    ipAddress: getClientIp(req),
  });
  res.json({item: db.prepare('SELECT * FROM stations WHERE id = ?').get(id)});
});

// REPORTS MODULE
app.get('/api/reports/summary', requireAuth, requireModulePermission('reports'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const perms = new Set(user.permissions);
  res.json({
    generatedAt: new Date().toISOString(),
    generatedBy: user.full_name,
    criminals: perms.has('criminals') || user.role === 'SUPER_ADMIN'
      ? db.prepare('SELECT * FROM criminals ORDER BY updated_at DESC').all()
      : [],
    cases: perms.has('cases') || user.role === 'SUPER_ADMIN'
      ? db.prepare('SELECT * FROM cases ORDER BY updated_at DESC').all()
      : [],
    evidence: perms.has('evidence') || user.role === 'SUPER_ADMIN'
      ? db.prepare('SELECT * FROM evidence ORDER BY created_at DESC').all()
      : [],
    stations: perms.has('stations') || user.role === 'SUPER_ADMIN'
      ? db.prepare('SELECT * FROM stations ORDER BY name ASC').all()
      : [],
  });
});

// ============================================================================
// SUPER ADMIN ONLY ENDPOINTS (/api/admin/*)
// ============================================================================
app.get('/api/admin/settings', requireAuth, requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
  res.json({settings: getSettingsMap()});
});

app.put('/api/admin/settings', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const allowedKeys = [
    'system_name',
    'system_short_name',
    'organization_name',
    'contact_phone',
    'contact_email',
    'contact_address',
    'default_language',
    'min_password_length',
    'require_strong_password',
    'max_login_attempts',
    'session_timeout_minutes',
  ];

  const updates = req.body?.settings;
  if (!updates || typeof updates !== 'object') {
    res.status(400).json({error: 'Xogta dejinta ma saxna.'});
    return;
  }

  for (const key of allowedKeys) {
    if (updates[key] !== undefined) {
      let val = sanitizeText(String(updates[key]), 240);
      if (key === 'default_language') {
        val = val === 'en' ? 'en' : 'so';
      }
      if (key === 'min_password_length') {
        val = String(Math.max(6, Math.min(32, parseInt(val, 10) || 8)));
      }
      if (key === 'max_login_attempts') {
        val = String(Math.max(3, Math.min(20, parseInt(val, 10) || 5)));
      }
      if (key === 'session_timeout_minutes') {
        val = String(Math.max(15, Math.min(1440, parseInt(val, 10) || 120)));
      }
      if (key === 'require_strong_password') {
        val = val === '1' || val === 'true' ? '1' : '0';
      }
      setSetting(key, val);
    }
  }

  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'UPDATE_SYSTEM_SETTINGS',
    module: 'admin_settings',
    details: 'Dejinta guud ama amniga nidaamka waa la cusboonaysiiyay.',
    ipAddress: getClientIp(req),
  });

  res.json({settings: getSettingsMap()});
});

// LOGO MANAGEMENT (SUPER ADMIN ONLY)
app.get('/api/admin/logos', requireAuth, requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
  const settings = getSettingsMap();
  const logos = db.prepare('SELECT * FROM logos ORDER BY created_at ASC').all();
  res.json({logos, activeLogoId: settings.active_logo_id});
});

app.post('/api/admin/logos', requireAuth, requireSuperAdmin, uploadLogoMulter.single('file'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const file = req.file;
  const name = sanitizeText(req.body?.name, 120) || 'Astaanta Cusub ee Booliska';
  const activate = req.body?.activate === 'true' || req.body?.activate === '1';

  if (!file) {
    res.status(400).json({error: 'Fadlan soo xul faylka sawirka astaanta (PNG, JPG, ama WEBP).'});
    return;
  }

  try {
    const saved = saveValidatedImageFile(file.buffer, 'logo');
    const id = `logo-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare('INSERT INTO logos (id, name, file_path, mime_type, is_builtin, created_at) VALUES (?, ?, ?, ?, 0, ?)').run(
      id,
      name,
      saved.filePath,
      saved.mimeType,
      now
    );

    if (activate) {
      setSetting('active_logo_id', id);
    }

    recordAuditLog({
      userId: user.id,
      username: user.username,
      userRole: user.role,
      action: 'UPLOAD_LOGO',
      module: 'branding',
      targetId: id,
      details: `Astaan cusub ayaa la soo geliyay: ${name}.`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({logo: db.prepare('SELECT * FROM logos WHERE id = ?').get(id)});
  } catch {
    res.status(400).json({error: 'Faylku ma aha sawir ansax ah (PNG, JPG, WEBP kaliya ayaa la oggol yahay, ugu badnaan 2MB).'});
  }
});

app.put('/api/admin/logos/:id/replace', requireAuth, requireSuperAdmin, uploadLogoMulter.single('file'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const file = req.file;
  const existing = db.prepare('SELECT * FROM logos WHERE id = ?').get(id) as {id: string; name: string; file_path: string} | undefined;
  if (!existing) {
    res.status(404).json({error: 'Astaanta lama helin.'});
    return;
  }
  if (!file) {
    res.status(400).json({error: 'Fadlan soo xul sawirka beddelaya.'});
    return;
  }

  try {
    const saved = saveValidatedImageFile(file.buffer, 'logo');
    const newName = sanitizeText(req.body?.name, 120) || existing.name;
    safeRemoveUploadedFile(existing.file_path);

    db.prepare('UPDATE logos SET name = ?, file_path = ?, mime_type = ?, is_builtin = 0 WHERE id = ?').run(
      newName,
      saved.filePath,
      saved.mimeType,
      id
    );

    recordAuditLog({
      userId: user.id,
      username: user.username,
      userRole: user.role,
      action: 'REPLACE_LOGO',
      module: 'branding',
      targetId: id,
      details: `Sawirka astaanta (${newName}) waa la beddelay.`,
      ipAddress: getClientIp(req),
    });

    res.json({logo: db.prepare('SELECT * FROM logos WHERE id = ?').get(id)});
  } catch {
    res.status(400).json({error: 'Faylku ma aha sawir ansax ah (PNG, JPG, WEBP).'});
  }
});

app.put('/api/admin/logos/:id/activate', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const existing = db.prepare('SELECT * FROM logos WHERE id = ?').get(id) as {id: string; name: string} | undefined;
  if (!existing) {
    res.status(404).json({error: 'Astaanta lama helin.'});
    return;
  }
  setSetting('active_logo_id', id);
  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'ACTIVATE_LOGO',
    module: 'branding',
    targetId: id,
    details: `Astaanta shaqaynaysa waxaa loo doortay: ${existing.name}.`,
    ipAddress: getClientIp(req),
  });
  res.json({activeLogoId: id});
});

app.delete('/api/admin/logos/:id', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const settings = getSettingsMap();
  const totalLogos = (db.prepare('SELECT COUNT(*) as count FROM logos').get() as {count: number}).count;
  if (totalLogos <= 1) {
    res.status(400).json({error: 'Ma tirtiri kartid astaanta kaliya ee nidaamka ku hartay.'});
    return;
  }
  if (settings.active_logo_id === id) {
    res.status(400).json({error: 'Dooro astaan kale oo shaqaysa ka hor intaadan tirtirin tan hadda firfircoon.'});
    return;
  }
  const existing = db.prepare('SELECT * FROM logos WHERE id = ?').get(id) as {id: string; name: string; file_path: string} | undefined;
  if (!existing) {
    res.status(404).json({error: 'Astaanta lama helin.'});
    return;
  }
  safeRemoveUploadedFile(existing.file_path);
  db.prepare('DELETE FROM logos WHERE id = ?').run(id);
  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'DELETE_LOGO',
    module: 'branding',
    targetId: id,
    details: `Astaanta duugowday waa la tirtiray: ${existing.name}.`,
    ipAddress: getClientIp(req),
  });
  res.json({ok: true});
});

// HOMEPAGE IMAGE MANAGEMENT (SUPER ADMIN ONLY)
app.get('/api/admin/homepage-images', requireAuth, requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
  const settings = getSettingsMap();
  const images = db.prepare('SELECT * FROM homepage_images ORDER BY display_order ASC, created_at ASC').all();
  res.json({
    images,
    mainBgImageId: settings.main_bg_image_id,
    slideshowEnabled: settings.slideshow_enabled === '1',
    slideshowIntervalMs: parseInt(settings.slideshow_interval_ms || '6000', 10) || 6000,
  });
});

app.post('/api/admin/homepage-images', requireAuth, requireSuperAdmin, uploadPhotoMulter.single('file'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const file = req.file;
  const title = sanitizeText(req.body?.title, 140) || 'Sawirka Bogga Hore ee PPCMS';
  const caption = sanitizeText(req.body?.caption, 320) || 'Sawir rasmi ah oo ka tirsan Ciidanka Booliska Puntland.';
  const inSlideshow = req.body?.in_slideshow === 'false' || req.body?.in_slideshow === '0' ? 0 : 1;
  const isMain = req.body?.is_main === 'true' || req.body?.is_main === '1' ? 1 : 0;

  if (!file) {
    res.status(400).json({error: 'Fadlan soo xul faylka sawirka (PNG, JPG, ama WEBP).'});
    return;
  }

  try {
    const saved = saveValidatedImageFile(file.buffer, 'hero');
    const maxOrderRow = db.prepare('SELECT COALESCE(MAX(display_order), 0) as max_order FROM homepage_images').get() as {max_order: number};
    const id = `hero-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();

    if (isMain === 1) {
      db.prepare('UPDATE homepage_images SET is_main = 0').run();
      setSetting('main_bg_image_id', id);
    }

    db.prepare(
      `INSERT INTO homepage_images (id, title, caption, file_path, display_order, in_slideshow, is_main, is_builtin, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(id, title, caption, saved.filePath, maxOrderRow.max_order + 1, inSlideshow, isMain, now);

    recordAuditLog({
      userId: user.id,
      username: user.username,
      userRole: user.role,
      action: 'UPLOAD_HOMEPAGE_IMAGE',
      module: 'homepage',
      targetId: id,
      details: `Sawir cusub ayaa lagu daray bogga hore: ${title}.`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({image: db.prepare('SELECT * FROM homepage_images WHERE id = ?').get(id)});
  } catch {
    res.status(400).json({error: 'Faylku ma aha sawir ansax ah (PNG, JPG, WEBP kaliya, ugu badnaan 5MB).'});
  }
});

app.put('/api/admin/homepage-images/reorder', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const orderedIds = Array.isArray(req.body?.orderedIds) ? req.body.orderedIds : [];
  if (orderedIds.length === 0) {
    res.status(400).json({error: 'Liiska kala horraynta sawirrada waa madhan yahay.'});
    return;
  }

  const updateOrder = db.prepare('UPDATE homepage_images SET display_order = ? WHERE id = ?');
  const tx = db.transaction((ids: string[]) => {
    ids.forEach((imgId, idx) => {
      updateOrder.run(idx + 1, sanitizeText(imgId, 60));
    });
  });
  tx(orderedIds);

  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'REORDER_HOMEPAGE_IMAGES',
    module: 'homepage',
    details: 'Kala horraynta sawirrada bogga hore waa la beddelay.',
    ipAddress: getClientIp(req),
  });

  res.json({images: db.prepare('SELECT * FROM homepage_images ORDER BY display_order ASC').all()});
});

app.put('/api/admin/homepage-images/:id/replace', requireAuth, requireSuperAdmin, uploadPhotoMulter.single('file'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const file = req.file;
  const existing = db.prepare('SELECT * FROM homepage_images WHERE id = ?').get(id) as {id: string; title: string; file_path: string} | undefined;
  if (!existing) {
    res.status(404).json({error: 'Sawirka lama helin.'});
    return;
  }
  if (!file) {
    res.status(400).json({error: 'Fadlan soo xul sawirka beddelaya.'});
    return;
  }

  try {
    const saved = saveValidatedImageFile(file.buffer, 'hero');
    safeRemoveUploadedFile(existing.file_path);
    db.prepare('UPDATE homepage_images SET file_path = ?, is_builtin = 0 WHERE id = ?').run(saved.filePath, id);

    recordAuditLog({
      userId: user.id,
      username: user.username,
      userRole: user.role,
      action: 'REPLACE_HOMEPAGE_IMAGE',
      module: 'homepage',
      targetId: id,
      details: `Sawirka bogga hore (${existing.title}) waa la beddelay.`,
      ipAddress: getClientIp(req),
    });

    res.json({image: db.prepare('SELECT * FROM homepage_images WHERE id = ?').get(id)});
  } catch {
    res.status(400).json({error: 'Faylku ma aha sawir ansax ah (PNG, JPG, WEBP).'});
  }
});

app.put('/api/admin/homepage-images/:id', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const existing = db.prepare('SELECT * FROM homepage_images WHERE id = ?').get(id) as {
    id: string;
    title: string;
    caption: string;
    in_slideshow: number;
    is_main: number;
  } | undefined;
  if (!existing) {
    res.status(404).json({error: 'Sawirka lama helin.'});
    return;
  }

  const title = sanitizeText(req.body?.title, 140) || existing.title;
  const caption = sanitizeText(req.body?.caption, 320) ?? existing.caption;
  const inSlideshow = req.body?.in_slideshow !== undefined ? (req.body.in_slideshow ? 1 : 0) : existing.in_slideshow;
  const isMain = req.body?.is_main !== undefined ? (req.body.is_main ? 1 : 0) : existing.is_main;

  if (isMain === 1) {
    db.prepare('UPDATE homepage_images SET is_main = 0').run();
    setSetting('main_bg_image_id', id);
  }

  db.prepare('UPDATE homepage_images SET title = ?, caption = ?, in_slideshow = ?, is_main = ? WHERE id = ?').run(
    title,
    caption,
    inSlideshow,
    isMain,
    id
  );

  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'UPDATE_HOMEPAGE_IMAGE',
    module: 'homepage',
    targetId: id,
    details: `Xogta sawirka bogga hore (${title}) waa la cusboonaysiiyay.`,
    ipAddress: getClientIp(req),
  });

  res.json({image: db.prepare('SELECT * FROM homepage_images WHERE id = ?').get(id)});
});

app.put('/api/admin/homepage-settings', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  if (req.body?.slideshowEnabled !== undefined) {
    setSetting('slideshow_enabled', req.body.slideshowEnabled ? '1' : '0');
  }
  if (req.body?.slideshowIntervalMs !== undefined) {
    const ms = Math.max(2500, Math.min(20000, parseInt(String(req.body.slideshowIntervalMs), 10) || 6000));
    setSetting('slideshow_interval_ms', String(ms));
  }
  if (req.body?.mainBgImageId) {
    const imgId = sanitizeText(req.body.mainBgImageId, 60);
    const exists = db.prepare('SELECT id FROM homepage_images WHERE id = ?').get(imgId);
    if (exists) {
      db.prepare('UPDATE homepage_images SET is_main = 0').run();
      db.prepare('UPDATE homepage_images SET is_main = 1 WHERE id = ?').run(imgId);
      setSetting('main_bg_image_id', imgId);
    }
  }

  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'UPDATE_HOMEPAGE_SETTINGS',
    module: 'homepage',
    details: 'Dejinta bandhigga sawirrada bogga hore (slideshow) waa la cusboonaysiiyay.',
    ipAddress: getClientIp(req),
  });

  res.json({ok: true});
});

app.delete('/api/admin/homepage-images/:id', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const totalImages = (db.prepare('SELECT COUNT(*) as count FROM homepage_images').get() as {count: number}).count;
  if (totalImages <= 1) {
    res.status(400).json({error: 'Ugu yaraan hal sawir waa inuu ku haraa bogga hore.'});
    return;
  }

  const existing = db.prepare('SELECT * FROM homepage_images WHERE id = ?').get(id) as {
    id: string;
    title: string;
    file_path: string;
    is_main: number;
  } | undefined;
  if (!existing) {
    res.status(404).json({error: 'Sawirka lama helin.'});
    return;
  }

  safeRemoveUploadedFile(existing.file_path);
  db.prepare('DELETE FROM homepage_images WHERE id = ?').run(id);

  if (existing.is_main === 1) {
    const nextImg = db.prepare('SELECT id FROM homepage_images ORDER BY display_order ASC LIMIT 1').get() as {id: string} | undefined;
    if (nextImg) {
      db.prepare('UPDATE homepage_images SET is_main = 1 WHERE id = ?').run(nextImg.id);
      setSetting('main_bg_image_id', nextImg.id);
    }
  }

  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'DELETE_HOMEPAGE_IMAGE',
    module: 'homepage',
    targetId: id,
    details: `Sawirka bogga hore waa la tirtiray: ${existing.title}.`,
    ipAddress: getClientIp(req),
  });

  res.json({ok: true});
});

// USER MANAGEMENT (SUPER ADMIN ONLY — STRICTLY CREATES ORDINARY 'USER' ACCOUNTS ONLY)
app.get('/api/admin/users', requireAuth, requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
  const rows = db
    .prepare(
      `SELECT id, username, full_name, role, station, department, badge_number, is_active,
              must_change_password, permissions, can_delete_records, failed_attempts,
              locked_until, last_login_at, created_at, updated_at
       FROM users ORDER BY CASE WHEN role = 'SUPER_ADMIN' THEN 0 ELSE 1 END, created_at DESC`
    )
    .all() as Array<Omit<UserRecord, 'password_hash'>>;

  const users = rows.map((u) => {
    let perms: AppModule[] = [];
    try {
      perms = JSON.parse(u.permissions);
    } catch {
      perms = [];
    }
    return {
      ...u,
      is_active: u.is_active === 1,
      must_change_password: u.must_change_password === 1,
      can_delete_records: u.can_delete_records === 1,
      permissions: u.role === 'SUPER_ADMIN' ? [...ALL_USER_MODULES] : perms,
    };
  });

  res.json({users});
});

app.post('/api/admin/users', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const admin = req.user!;
  const username = sanitizeText(req.body?.username, 60);
  const tempPassword = typeof req.body?.password === 'string' ? req.body.password : '';
  const fullName = sanitizeText(req.body?.full_name, 140);
  const station = sanitizeText(req.body?.station, 140);
  const department = sanitizeText(req.body?.department, 140);
  const badgeNumber = sanitizeText(req.body?.badge_number, 40) || `PL-${Math.floor(2000 + Math.random() * 7999)}`;

  if (req.body?.role && req.body.role !== 'USER') {
    res.status(403).json({error: 'Lama abuuri karo Maamule Sare kale. Nidaamku hal Super Admin oo keliya ayuu oggol yahay.'});
    return;
  }

  if (!username || !tempPassword || !fullName || !station || !department) {
    res.status(400).json({error: 'Buuxi dhammaan meelaha muhiimka ah (username, ereyga sirta, magaca, saldhigga, waaxda).'});
    return;
  }

  if (!/^[a-zA-Z0-9_.-]{3,40}$/.test(username)) {
    res.status(400).json({error: 'Magaca isticmaalaha waa inuu ka koobnaadaa xarfo iyo tirooyin (3-40 xaraf).'});
    return;
  }

  const policyError = validatePasswordAgainstPolicy(tempPassword);
  if (policyError) {
    res.status(400).json({error: policyError});
    return;
  }

  const rawPerms = Array.isArray(req.body?.permissions) ? req.body.permissions : ['dashboard'];
  const validPerms = rawPerms.filter((m: unknown): m is AppModule =>
    typeof m === 'string' && (ALL_USER_MODULES as readonly string[]).includes(m)
  );
  if (!validPerms.includes('dashboard')) {
    validPerms.unshift('dashboard');
  }

  const canDelete = req.body?.can_delete_records === true ? 1 : 0;
  const id = `usr-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  try {
    db.prepare(
      `INSERT INTO users (
        id, username, password_hash, full_name, role, station, department, badge_number,
        is_active, must_change_password, permissions, can_delete_records, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'USER', ?, ?, ?, 1, 1, ?, ?, ?, ?)`
    ).run(id, username, hashPassword(tempPassword), fullName, station, department, badgeNumber, JSON.stringify(validPerms), canDelete, now, now);
  } catch {
    res.status(409).json({error: 'Magacan isticmaalaha horay ayuu u jiray. Fadlan dooro mid kale.'});
    return;
  }

  recordAuditLog({
    userId: admin.id,
    username: admin.username,
    userRole: admin.role,
    action: 'CREATE_USER',
    module: 'user_management',
    targetId: id,
    details: `Akoon USER cusub ayaa loo abuuray ${fullName} (${username}) — Saldhigga: ${station}.`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({ok: true, id});
});

app.put('/api/admin/users/:id', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const admin = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRecord | undefined;
  if (!target) {
    res.status(404).json({error: 'Isticmaalaha lama helin.'});
    return;
  }

  if (req.body?.role && req.body.role !== target.role) {
    res.status(403).json({error: 'Lama beddeli karo doorka Maamulaha Sare ama kor looma qaadi karo USER.'});
    return;
  }

  if (target.role === 'SUPER_ADMIN') {
    // Allow updating Super Admin profile metadata only, never deactivating or changing role
    db.prepare('UPDATE users SET full_name = ?, station = ?, department = ?, updated_at = ? WHERE id = ?').run(
      sanitizeText(req.body?.full_name, 140) || target.full_name,
      sanitizeText(req.body?.station, 140) || target.station,
      sanitizeText(req.body?.department, 140) || target.department,
      new Date().toISOString(),
      id
    );
    res.json({ok: true});
    return;
  }

  const rawPerms = Array.isArray(req.body?.permissions) ? req.body.permissions : JSON.parse(target.permissions);
  const validPerms = rawPerms.filter((m: unknown): m is AppModule =>
    typeof m === 'string' && (ALL_USER_MODULES as readonly string[]).includes(m)
  );
  const isActive = req.body?.is_active !== undefined ? (req.body.is_active ? 1 : 0) : target.is_active;
  const canDelete = req.body?.can_delete_records !== undefined ? (req.body.can_delete_records ? 1 : 0) : target.can_delete_records;

  db.prepare(
    `UPDATE users SET
      full_name = ?, station = ?, department = ?, badge_number = ?,
      is_active = ?, permissions = ?, can_delete_records = ?,
      failed_attempts = CASE WHEN ? = 1 THEN 0 ELSE failed_attempts END,
      locked_until = CASE WHEN ? = 1 THEN NULL ELSE locked_until END,
      updated_at = ?
     WHERE id = ?`
  ).run(
    sanitizeText(req.body?.full_name, 140) || target.full_name,
    sanitizeText(req.body?.station, 140) || target.station,
    sanitizeText(req.body?.department, 140) || target.department,
    sanitizeText(req.body?.badge_number, 40) || target.badge_number,
    isActive,
    JSON.stringify(validPerms),
    canDelete,
    isActive,
    isActive,
    new Date().toISOString(),
    id
  );

  if (isActive === 0) {
    db.prepare('UPDATE sessions SET revoked = 1 WHERE user_id = ?').run(id);
  }

  recordAuditLog({
    userId: admin.id,
    username: admin.username,
    userRole: admin.role,
    action: 'UPDATE_USER',
    module: 'user_management',
    targetId: id,
    details: `Xogta & oggolaanshaha isticmaalaha ${target.username} waa la cusboonaysiiyay (Active=${isActive === 1}).`,
    ipAddress: getClientIp(req),
  });

  res.json({ok: true});
});

app.post('/api/admin/users/:id/reset-password', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const admin = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRecord | undefined;
  if (!target) {
    res.status(404).json({error: 'Isticmaalaha lama helin.'});
    return;
  }
  const policyError = validatePasswordAgainstPolicy(newPassword);
  if (policyError) {
    res.status(400).json({error: policyError});
    return;
  }

  db.prepare(
    'UPDATE users SET password_hash = ?, must_change_password = 1, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?'
  ).run(hashPassword(newPassword), new Date().toISOString(), id);

  db.prepare('UPDATE sessions SET revoked = 1 WHERE user_id = ?').run(id);

  recordAuditLog({
    userId: admin.id,
    username: admin.username,
    userRole: admin.role,
    action: 'ADMIN_RESET_PASSWORD',
    module: 'user_management',
    targetId: id,
    details: `Maamulaha Sare ayaa dib u dejiyay ereyga sirta ah ee ${target.username}.`,
    ipAddress: getClientIp(req),
  });

  res.json({ok: true});
});

app.get('/api/admin/users/:id/activity', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const id = sanitizeText(req.params.id, 60);
  const target = db.prepare('SELECT id, username, full_name FROM users WHERE id = ?').get(id) as {id: string; username: string; full_name: string} | undefined;
  if (!target) {
    res.status(404).json({error: 'Isticmaalaha lama helin.'});
    return;
  }
  const logs = db
    .prepare('SELECT * FROM audit_logs WHERE user_id = ? OR username = ? ORDER BY created_at DESC LIMIT 50')
    .all(id, target.username);
  res.json({user: target, logs});
});

// SECURITY LOGS, SESSIONS & BACKUP (SUPER ADMIN ONLY)
app.get('/api/admin/audit-logs', requireAuth, requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
  const logs = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 200').all();
  res.json({logs});
});

app.get('/api/admin/login-attempts', requireAuth, requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
  const attempts = db.prepare('SELECT * FROM login_attempts ORDER BY created_at DESC LIMIT 100').all();
  res.json({attempts});
});

app.get('/api/admin/sessions', requireAuth, requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
  const sessions = db
    .prepare(
      `SELECT s.id, s.user_id, u.username, u.full_name, u.role, s.ip_address, s.user_agent, s.expires_at, s.created_at, s.revoked
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.revoked = 0 AND s.expires_at > ?
       ORDER BY s.created_at DESC`
    )
    .all(new Date().toISOString());
  res.json({sessions});
});

app.post('/api/admin/sessions/:id/revoke', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const admin = req.user!;
  const id = sanitizeText(req.params.id, 60);
  if (id === admin.session_id) {
    res.status(400).json({error: 'Ma joojin kartid fadhigaaga hadda furan; adeegso Ka Bax.'});
    return;
  }
  db.prepare('UPDATE sessions SET revoked = 1 WHERE id = ?').run(id);
  recordAuditLog({
    userId: admin.id,
    username: admin.username,
    userRole: admin.role,
    action: 'REVOKE_SESSION',
    module: 'security',
    targetId: id,
    details: 'Fadhi isticmaale oo firfircoon ayaa la joojiyay.',
    ipAddress: getClientIp(req),
  });
  res.json({ok: true});
});

app.get('/api/admin/backup', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const admin = req.user!;
  const backup = {
    exportedAt: new Date().toISOString(),
    exportedBy: admin.username,
    settings: getSettingsMap(),
    logos: db.prepare('SELECT * FROM logos').all(),
    homepageImages: db.prepare('SELECT * FROM homepage_images').all(),
    stations: db.prepare('SELECT * FROM stations').all(),
    officers: db.prepare('SELECT * FROM officers').all(),
    criminals: db.prepare('SELECT * FROM criminals').all(),
    cases: db.prepare('SELECT * FROM cases').all(),
    evidence: db.prepare('SELECT * FROM evidence').all(),
    users: db
      .prepare('SELECT id, username, full_name, role, station, department, badge_number, is_active, permissions, can_delete_records, created_at FROM users')
      .all(),
  };

  recordAuditLog({
    userId: admin.id,
    username: admin.username,
    userRole: admin.role,
    action: 'EXPORT_BACKUP',
    module: 'security',
    details: 'Kaydka xogta rasmiga ah ee nidaamka (Backup JSON) ayaa la soo dejiyay.',
    ipAddress: getClientIp(req),
  });

  res.json(backup);
});

// Multer error handler
app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({error: 'Faylku aad buu u weyn yahay. Fadlan soo geli sawir ka yar xadka la oggol yahay.'});
      return;
    }
    res.status(400).json({error: 'Cilad ayaa ka dhacday soo gelinta faylka.'});
    return;
  }
  next(err);
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PPCMS server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
