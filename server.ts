import 'dotenv/config';
import express from 'express';
import type {Request, Response, NextFunction} from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {createServer as createViteServer} from 'vite';
import {
  ALL_ACTION_PERMISSIONS,
  ALL_USER_MODULES,
  db,
  fullActionPermissions,
  getSettingsMap,
  hashPassword,
  initializeDatabase,
  parseActionPermissions,
  setSetting,
  UPLOAD_BRANDING_DIR,
  UPLOAD_RECORDS_DIR,
  verifyPassword,
  type ActionPermission,
  type AppModule,
  type UserRecord,
} from './server/db.ts';
import {
  createNotification,
  createSession,
  detectValidatedImageType,
  getClientIp,
  recordAuditLog,
  recordLoginAttempt,
  requireAuth,
  requireModulePermission,
  requireSuperAdmin,
  sanitizeText,
  validatePasswordAgainstPolicy,
  type AuthedRequest,
} from './server/security.ts';
import {startBackupScheduler} from './server/backup.ts';
import {registerExtendedRoutes} from './server/routes_extensions.ts';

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
  limits: {fileSize: 2 * 1024 * 1024},
});

const uploadPhotoMulter = multer({
  storage: multer.memoryStorage(),
  limits: {fileSize: 5 * 1024 * 1024},
});

const uploadRecordPhotoMulter = multer({
  storage: multer.memoryStorage(),
  limits: {fileSize: 5 * 1024 * 1024},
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

function saveValidatedRecordPhoto(buffer: Buffer, prefix: string): {filePath: string; mimeType: string} {
  const detected = detectValidatedImageType(buffer);
  if (!detected) {
    throw new Error('INVALID_IMAGE_FORMAT');
  }
  const safeName = `${prefix}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${detected.ext}`;
  const targetPath = path.resolve(UPLOAD_RECORDS_DIR, safeName);
  if (!targetPath.startsWith(UPLOAD_RECORDS_DIR + path.sep)) {
    throw new Error('PATH_TRAVERSAL_BLOCKED');
  }
  fs.writeFileSync(targetPath, buffer);
  return {filePath: `/api/media/records/${safeName}`, mimeType: detected.mime};
}

function safeRemoveRecordPhoto(filePath: string | null | undefined): void {
  if (!filePath || !filePath.startsWith('/api/media/records/')) return;
  const baseName = path.basename(filePath);
  if (!/^[a-zA-Z0-9_-]+\.(png|jpg|webp)$/.test(baseName)) return;
  const resolved = path.resolve(UPLOAD_RECORDS_DIR, baseName);
  if (!resolved.startsWith(UPLOAD_RECORDS_DIR + path.sep)) return;
  if (fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }
}

function resolveRegionForStation(stationName: string): string {
  const row = db.prepare('SELECT region FROM stations WHERE name = ? LIMIT 1').get(stationName) as
    | {region: string}
    | undefined;
  return row?.region || '';
}

// Serve uploaded branding media safely (public homepage & login branding)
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

// Serve protected criminal, officer, commander & station photographs ONLY to authenticated users
app.get('/api/media/records/:filename', requireAuth, (req: AuthedRequest, res: Response) => {
  const filename = sanitizeText(req.params.filename, 120);
  if (!/^[a-zA-Z0-9_-]+\.(png|jpg|webp)$/.test(filename)) {
    res.status(404).end();
    return;
  }
  const resolved = path.resolve(UPLOAD_RECORDS_DIR, filename);
  if (!resolved.startsWith(UPLOAD_RECORDS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).end();
    return;
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(resolved);
});

// ============================================================================
// PUBLIC BRANDING ENDPOINT (non-confidential settings & imagery only)
// ============================================================================
app.get('/api/public/branding', (_req: Request, res: Response) => {
  const settings = getSettingsMap();
  const logos = db
    .prepare('SELECT id, name, file_path, mime_type, is_builtin, created_at FROM logos ORDER BY created_at ASC')
    .all() as Array<{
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
    primaryColor: settings.primary_color || '#0b1f3a',
    accentColor: settings.accent_color || '#c59b27',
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

  if (user.is_active !== 1 || (user.status && user.status !== 'Active')) {
    recordLoginAttempt({
      username,
      success: false,
      reason: `Akoonku ma shaqaynayo (${user.status || 'Inactive'})`,
      ipAddress: ip,
    });
    res.status(403).json({
      error:
        user.status === 'Suspended'
          ? 'Akoonkan si ku meel gaar ah ayaa loo hakiyay (Suspended). La xiriir Maamulaha Sare.'
          : 'Akoonkan waa la joojiyay (Inactive). Fadlan la xiriir Maamulaha Sare.',
    });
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
    station: user.station,
    details: 'Isticmaaluhu wuxuu si guul leh u galay nidaamka PPCMS.',
    ipAddress: ip,
  });

  let parsedPermissions: AppModule[] = [];
  try {
    const raw = JSON.parse(user.permissions);
    if (Array.isArray(raw)) {
      parsedPermissions = raw.filter((m): m is AppModule =>
        typeof m === 'string' && (ALL_USER_MODULES as readonly string[]).includes(m)
      );
    }
  } catch {
    parsedPermissions = [];
  }

  const isSuperAdmin = user.role === 'SUPER_ADMIN';
  const actionPerms = parseActionPermissions(user.action_permissions, user.can_delete_records === 1, isSuperAdmin);

  res.json({
    token: session.token,
    expiresAt: session.expiresAt,
    user: {
      id: user.id,
      username: user.username,
      full_name: user.full_name,
      role: user.role,
      role_title: isSuperAdmin ? 'Super Admin' : user.role_title || 'Police Officer',
      status: user.status || 'Active',
      station: user.station,
      department: user.department,
      badge_number: user.badge_number,
      must_change_password: false,
      permissions: isSuperAdmin ? [...ALL_USER_MODULES] : parsedPermissions,
      action_permissions: actionPerms,
      can_delete_records: isSuperAdmin || actionPerms.delete,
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
    station: user.station,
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
  const rawNewUsername = typeof req.body?.newUsername === 'string' ? sanitizeText(req.body.newUsername, 60) : '';

  if (!currentPassword || !newPassword) {
    res.status(400).json({error: 'Fadlan buuxi ereyga sirta ah ee hadda iyo kan cusub.'});
    return;
  }

  const dbUser = db.prepare('SELECT * FROM users WHERE id = ?').get(authUser.id) as UserRecord | undefined;
  if (!dbUser || !verifyPassword(currentPassword, dbUser.password_hash)) {
    res.status(401).json({error: 'Ereyga sirta ah ee hadda jira ma saxna.'});
    return;
  }

  let nextUsername = dbUser.username;
  if (rawNewUsername && rawNewUsername !== dbUser.username) {
    if (dbUser.role !== 'SUPER_ADMIN') {
      res.status(403).json({error: 'Kaliya Maamulaha Sare ayaa beddeli kara magaca isticmaalaha.'});
      return;
    }
    if (!/^[a-zA-Z0-9_.-]{3,40}$/.test(rawNewUsername)) {
      res.status(400).json({
        error: 'Magaca isticmaalaha waa inuu ka koobnaadaa 3 ilaa 40 xaraf (xarfo, tirooyin, ., _, -).',
      });
      return;
    }
    const existingOther = db
      .prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?) AND id != ?')
      .get(rawNewUsername, dbUser.id) as {id: string} | undefined;
    if (existingOther) {
      res.status(409).json({error: 'Magacan isticmaalaha horay ayuu u jiray. Dooro mid kale.'});
      return;
    }
    nextUsername = rawNewUsername;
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
  const now = new Date().toISOString();
  db.prepare(
    'UPDATE users SET username = ?, password_hash = ?, must_change_password = 0, updated_at = ? WHERE id = ?'
  ).run(nextUsername, newHash, now, authUser.id);

  recordAuditLog({
    userId: authUser.id,
    username: nextUsername,
    userRole: authUser.role,
    action: nextUsername !== dbUser.username ? 'UPDATE_CREDENTIALS' : 'CHANGE_PASSWORD',
    module: 'auth',
    targetId: authUser.id,
    station: authUser.station,
    details:
      nextUsername !== dbUser.username
        ? `Magaca isticmaalaha iyo ereyga sirta ah si joogto ah ayaa loo cusboonaysiiyay (${nextUsername}).`
        : 'Ereyga sirta ah si joogto ah ayaa loo beddelay.',
    ipAddress: getClientIp(req),
  });

  let parsedPermissions: AppModule[] = [];
  try {
    parsedPermissions = JSON.parse(dbUser.permissions);
  } catch {
    parsedPermissions = [];
  }
  const isSuperAdmin = dbUser.role === 'SUPER_ADMIN';
  const actionPerms = parseActionPermissions(dbUser.action_permissions, dbUser.can_delete_records === 1, isSuperAdmin);

  res.json({
    ok: true,
    mustChangePassword: false,
    user: {
      id: dbUser.id,
      username: nextUsername,
      full_name: dbUser.full_name,
      role: dbUser.role,
      role_title: isSuperAdmin ? 'Super Admin' : dbUser.role_title || 'Police Officer',
      status: dbUser.status || 'Active',
      station: dbUser.station,
      department: dbUser.department,
      badge_number: dbUser.badge_number,
      must_change_password: false,
      permissions: isSuperAdmin ? [...ALL_USER_MODULES] : parsedPermissions,
      action_permissions: actionPerms,
      can_delete_records: isSuperAdmin || actionPerms.delete,
    },
  });
});

// ============================================================================
// OPERATIONAL DASHBOARD & ANALYTICS (RBAC + STATION SCOPED)
// ============================================================================
app.get('/api/dashboard/summary', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const isSuper = user.role === 'SUPER_ADMIN';
  const isGlobal = isSuper || user.action_permissions.manage;
  const perms = new Set(user.permissions);

  const canCriminals = isSuper || perms.has('criminals');
  const canCases = isSuper || perms.has('cases');
  const canEvidence = isSuper || perms.has('evidence');
  const canOfficers = isSuper || perms.has('officers');
  const canStations = isSuper || perms.has('stations');
  const canComms = isSuper || perms.has('communications');

  const allCases = canCases
    ? (db.prepare('SELECT * FROM cases ORDER BY updated_at DESC').all() as Array<Record<string, unknown>>).filter(
        (c) => Number(c.is_confidential) !== 1 || isGlobal || c.station_name === user.station
      )
    : [];
  const visibleCases = isGlobal ? allCases : allCases.filter((c) => c.station_name === user.station);

  const allCriminals = canCriminals
    ? (db.prepare('SELECT * FROM criminals ORDER BY updated_at DESC').all() as Array<Record<string, unknown>>).filter(
        (r) => Number(r.is_confidential) !== 1 || isGlobal || r.station_name === user.station
      )
    : [];
  const visibleCriminals = isGlobal ? allCriminals : allCriminals.filter((c) => c.station_name === user.station);

  const allOfficers = canOfficers
    ? (db.prepare('SELECT * FROM officers ORDER BY created_at DESC').all() as Array<Record<string, unknown>>)
    : [];
  const visibleOfficers = isGlobal ? allOfficers : allOfficers.filter((o) => o.station_name === user.station);

  const allStations = canStations
    ? (db.prepare('SELECT * FROM stations ORDER BY officer_count DESC').all() as Array<Record<string, unknown>>)
    : [];

  const allComms = canComms
    ? (db.prepare('SELECT * FROM inter_station_requests ORDER BY updated_at DESC').all() as Array<Record<string, unknown>>)
    : [];
  const visibleComms = isGlobal
    ? allComms
    : allComms.filter((r) => r.sending_station === user.station || r.receiving_station === user.station);

  const evidenceCount = canEvidence
    ? (db.prepare('SELECT COUNT(*) as count FROM evidence').get() as {count: number}).count
    : null;

  const activeStatuses = new Set(['Open', 'New', 'Under Investigation', 'Under Review', 'In Court', 'Transferred']);
  const closedStatuses = new Set(['Closed', 'Archived']);
  const pendingStatuses = new Set(['Pending']);

  const totalUsers = isSuper
    ? (db.prepare('SELECT COUNT(*) as count FROM users').get() as {count: number}).count
    : null;
  const activeUsers = isSuper
    ? (db.prepare("SELECT COUNT(*) as count FROM users WHERE is_active = 1 AND status = 'Active'").get() as {count: number}).count
    : null;

  const pendingComms = canComms
    ? visibleComms.filter((r) => r.status === 'Pending' || r.status === 'Received' || r.status === 'Under Review').length
    : null;

  // Chart datasets
  const casesByRegionMap = new Map<string, number>();
  for (const c of visibleCases) {
    const reg = String(c.region || 'Puntland');
    casesByRegionMap.set(reg, (casesByRegionMap.get(reg) || 0) + 1);
  }
  const casesByRegion = Array.from(casesByRegionMap.entries()).map(([label, value]) => ({label, value}));

  const casesByMonthMap = new Map<string, number>();
  for (const c of visibleCases) {
    const month = String(c.incident_date || c.created_at || '').slice(0, 7) || '2026-12';
    casesByMonthMap.set(month, (casesByMonthMap.get(month) || 0) + 1);
  }
  const casesByMonth = Array.from(casesByMonthMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-6)
    .map(([label, value]) => ({label, value}));

  const criminalRegMap = new Map<string, number>();
  for (const cr of visibleCriminals) {
    const cat = String(cr.offense_category || 'Other').slice(0, 26);
    criminalRegMap.set(cat, (criminalRegMap.get(cat) || 0) + 1);
  }
  const criminalsByCategory = Array.from(criminalRegMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([label, value]) => ({label, value}));

  const officerStationMap = new Map<string, number>();
  if (canStations && allStations.length > 0) {
    for (const s of allStations) {
      officerStationMap.set(String(s.district || s.region || s.name), Number(s.officer_count || 0));
    }
  } else {
    for (const o of visibleOfficers) {
      const st = String(o.station_name || 'Station');
      officerStationMap.set(st, (officerStationMap.get(st) || 0) + 1);
    }
  }
  const officersByStation = Array.from(officerStationMap.entries()).map(([label, value]) => ({label, value}));

  const commStatusMap = new Map<string, number>();
  for (const cm of visibleComms) {
    const st = String(cm.status || 'Pending');
    commStatusMap.set(st, (commStatusMap.get(st) || 0) + 1);
  }
  const communicationStats = Array.from(commStatusMap.entries()).map(([label, value]) => ({label, value}));

  const recentActivities = isSuper
    ? db.prepare('SELECT id, username, action, module, station, details, created_at FROM audit_logs ORDER BY created_at DESC LIMIT 8').all()
    : db
        .prepare(
          'SELECT id, username, action, module, station, details, created_at FROM audit_logs WHERE user_id = ? OR station = ? ORDER BY created_at DESC LIMIT 8'
        )
        .all(user.id, user.station);

  res.json({
    counts: {
      criminals: canCriminals ? visibleCriminals.length : null,
      wanted: canCriminals ? visibleCriminals.filter((c) => c.status === 'Wanted').length : null,
      openCases: canCases ? visibleCases.filter((c) => activeStatuses.has(String(c.status))).length : null,
      closedCases: canCases ? visibleCases.filter((c) => closedStatuses.has(String(c.status))).length : null,
      pendingCases: canCases ? visibleCases.filter((c) => pendingStatuses.has(String(c.status))).length : null,
      totalCases: canCases ? visibleCases.length : null,
      evidence: evidenceCount,
      officers: canOfficers ? visibleOfficers.length : null,
      stations: canStations ? allStations.length : null,
      totalUsers,
      activeUsers,
      pendingComms,
      totalComms: canComms ? visibleComms.length : null,
    },
    charts: {
      casesByRegion,
      casesByMonth,
      criminalsByCategory,
      officersByStation,
      communicationStats,
    },
    recentCases: visibleCases.slice(0, 5),
    recentCriminals: visibleCriminals.slice(0, 5),
    stations: allStations,
    recentActivities,
  });
});

// ============================================================================
// CRIMINALS MODULE
// ============================================================================
app.get('/api/criminals', requireAuth, requireModulePermission('criminals', 'view'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const isGlobal = user.role === 'SUPER_ADMIN' || user.action_permissions.manage;
  const rows = db.prepare('SELECT * FROM criminals ORDER BY updated_at DESC').all() as Array<Record<string, unknown>>;
  const visible = rows.filter(
    (r) => Number(r.is_confidential) !== 1 || isGlobal || r.station_name === user.station
  );
  res.json({items: visible});
});

app.post(
  '/api/criminals',
  requireAuth,
  requireModulePermission('criminals', 'create'),
  uploadRecordPhotoMulter.single('photo'),
  (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const fullName = sanitizeText(req.body?.full_name, 140);
    const offenseCategory = sanitizeText(req.body?.offense_category, 140);
    const stationName = sanitizeText(req.body?.station_name, 140) || user.station || 'Saldhigga Dhexe ee Garoowe';
    if (!fullName || !offenseCategory) {
      res.status(400).json({error: 'Magaca buuxa iyo nooca dembiga waa lagama maarmaan.'});
      return;
    }

    let photoPath = '';
    if (req.file) {
      try {
        photoPath = saveValidatedRecordPhoto(req.file.buffer, 'criminal').filePath;
      } catch {
        res.status(400).json({error: 'Sawirku ma aha nooc la oggol yahay (JPG, JPEG, PNG, WEBP oo keliya, ugu badnaan 5MB).'});
        return;
      }
    }

    const parsedAge =
      req.body?.age !== undefined && req.body?.age !== '' && req.body?.age !== null
        ? Math.max(0, Math.min(120, parseInt(String(req.body.age), 10)))
        : null;
    const age = parsedAge !== null && Number.isFinite(parsedAge) ? parsedAge : null;

    const id = `crm-${crypto.randomUUID().slice(0, 8)}`;
    const recordNumber =
      sanitizeText(req.body?.record_number, 40) ||
      `PPCMS-CR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const now = new Date().toISOString();
    const registrationDate = sanitizeText(req.body?.registration_date, 30) || now.slice(0, 10);
    const region = sanitizeText(req.body?.region, 80) || resolveRegionForStation(stationName);
    const isConfidential = req.body?.is_confidential === 'true' || req.body?.is_confidential === '1' || req.body?.is_confidential === true ? 1 : 0;

    db.prepare(
      `INSERT INTO criminals (
        id, record_number, full_name, alias, national_id, gender, age, dob, address,
        offense_category, case_number, registration_date, photo_path,
        risk_level, status, station_name, region, is_confidential, notes, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      recordNumber,
      fullName,
      sanitizeText(req.body?.alias, 80) || '—',
      sanitizeText(req.body?.national_id, 60) || '—',
      sanitizeText(req.body?.gender, 30) || 'Lab',
      age,
      sanitizeText(req.body?.dob, 30) || '',
      sanitizeText(req.body?.address, 200) || '',
      offenseCategory,
      sanitizeText(req.body?.case_number, 60) || '',
      registrationDate,
      photoPath,
      sanitizeText(req.body?.risk_level, 30) || 'Medium',
      sanitizeText(req.body?.status, 40) || 'Under Investigation',
      stationName,
      region,
      isConfidential,
      sanitizeText(req.body?.notes, 1000) || '',
      user.full_name,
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
      station: stationName,
      details: `Waxaa la diiwaangeliyay eedaysane cusub: ${fullName} (${recordNumber}).`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({item: db.prepare('SELECT * FROM criminals WHERE id = ?').get(id)});
  }
);

app.put(
  '/api/criminals/:id',
  requireAuth,
  requireModulePermission('criminals', 'edit'),
  uploadRecordPhotoMulter.single('photo'),
  (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const id = sanitizeText(req.params.id, 60);
    const existing = db.prepare('SELECT * FROM criminals WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({error: 'Diiwaanka lama helin.'});
      return;
    }

    let nextPhotoPath = typeof existing.photo_path === 'string' ? existing.photo_path : '';
    if (req.file) {
      try {
        const saved = saveValidatedRecordPhoto(req.file.buffer, 'criminal');
        safeRemoveRecordPhoto(nextPhotoPath);
        nextPhotoPath = saved.filePath;
      } catch {
        res.status(400).json({error: 'Sawirku ma aha nooc la oggol yahay (JPG, JPEG, PNG, WEBP oo keliya, ugu badnaan 5MB).'});
        return;
      }
    }

    let nextAge: number | null = typeof existing.age === 'number' ? existing.age : null;
    if (req.body?.age !== undefined) {
      if (req.body.age === '' || req.body.age === null) {
        nextAge = null;
      } else {
        const parsed = parseInt(String(req.body.age), 10);
        if (Number.isFinite(parsed)) {
          nextAge = Math.max(0, Math.min(120, parsed));
        }
      }
    }

    const nextStation = sanitizeText(req.body?.station_name, 140) || String(existing.station_name);
    const nextRegion =
      req.body?.region !== undefined
        ? sanitizeText(req.body.region, 80) || resolveRegionForStation(nextStation)
        : String(existing.region || resolveRegionForStation(nextStation));
    const nextConf =
      req.body?.is_confidential !== undefined
        ? req.body.is_confidential === 'true' || req.body.is_confidential === '1' || req.body.is_confidential === true
          ? 1
          : 0
        : Number(existing.is_confidential || 0);

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE criminals SET
        full_name = ?, alias = ?, national_id = ?, gender = ?, age = ?, dob = ?, address = ?,
        offense_category = ?, case_number = ?, registration_date = ?, photo_path = ?,
        risk_level = ?, status = ?, station_name = ?, region = ?, is_confidential = ?, notes = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      sanitizeText(req.body?.full_name, 140) || String(existing.full_name),
      req.body?.alias !== undefined ? sanitizeText(req.body.alias, 80) : String(existing.alias || ''),
      req.body?.national_id !== undefined ? sanitizeText(req.body.national_id, 60) : String(existing.national_id || ''),
      sanitizeText(req.body?.gender, 30) || String(existing.gender),
      nextAge,
      req.body?.dob !== undefined ? sanitizeText(req.body.dob, 30) : String(existing.dob || ''),
      req.body?.address !== undefined ? sanitizeText(req.body.address, 200) : String(existing.address || ''),
      sanitizeText(req.body?.offense_category, 140) || String(existing.offense_category),
      req.body?.case_number !== undefined ? sanitizeText(req.body.case_number, 60) : String(existing.case_number || ''),
      req.body?.registration_date !== undefined
        ? sanitizeText(req.body.registration_date, 30) || String(existing.registration_date || now.slice(0, 10))
        : String(existing.registration_date || now.slice(0, 10)),
      nextPhotoPath,
      sanitizeText(req.body?.risk_level, 30) || String(existing.risk_level),
      sanitizeText(req.body?.status, 40) || String(existing.status),
      nextStation,
      nextRegion,
      nextConf,
      req.body?.notes !== undefined ? sanitizeText(req.body.notes, 1000) : String(existing.notes || ''),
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
      station: nextStation,
      details: `Waxaa la cusboonaysiiyay diiwaanka ${String(existing.record_number)}.`,
      ipAddress: getClientIp(req),
    });

    res.json({item: db.prepare('SELECT * FROM criminals WHERE id = ?').get(id)});
  }
);

app.post(
  '/api/criminals/:id/photo',
  requireAuth,
  requireModulePermission('criminals', 'edit'),
  uploadRecordPhotoMulter.single('photo'),
  (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const id = sanitizeText(req.params.id, 60);
    const existing = db.prepare('SELECT * FROM criminals WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({error: 'Diiwaanka lama helin.'});
      return;
    }
    if (!req.file) {
      res.status(400).json({error: 'Fadlan soo xul sawirka (JPG, JPEG, PNG, ama WEBP).'});
      return;
    }

    try {
      const saved = saveValidatedRecordPhoto(req.file.buffer, 'criminal');
      safeRemoveRecordPhoto(typeof existing.photo_path === 'string' ? existing.photo_path : '');
      const now = new Date().toISOString();
      db.prepare('UPDATE criminals SET photo_path = ?, updated_at = ? WHERE id = ?').run(saved.filePath, now, id);

      recordAuditLog({
        userId: user.id,
        username: user.username,
        userRole: user.role,
        action: 'UPDATE_CRIMINAL_PHOTO',
        module: 'criminals',
        targetId: id,
        station: String(existing.station_name || user.station),
        details: `Sawirka eedaysanaha ${String(existing.full_name)} (${String(existing.record_number)}) waa la cusboonaysiiyay.`,
        ipAddress: getClientIp(req),
      });

      res.json({item: db.prepare('SELECT * FROM criminals WHERE id = ?').get(id)});
    } catch {
      res.status(400).json({error: 'Sawirku ma aha nooc la oggol yahay (JPG, JPEG, PNG, WEBP oo keliya, ugu badnaan 5MB).'});
    }
  }
);

app.delete('/api/criminals/:id', requireAuth, requireModulePermission('criminals', 'delete'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const existing = db.prepare('SELECT * FROM criminals WHERE id = ?').get(id) as Record<string, string> | undefined;
  if (!existing) {
    res.status(404).json({error: 'Diiwaanka lama helin.'});
    return;
  }
  safeRemoveRecordPhoto(existing.photo_path);
  db.prepare('DELETE FROM criminals WHERE id = ?').run(id);
  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'DELETE_CRIMINAL_RECORD',
    module: 'criminals',
    targetId: id,
    station: existing.station_name,
    details: `Waxaa la tirtiray diiwaanka dambiilaha ${existing.full_name} (${existing.record_number}).`,
    ipAddress: getClientIp(req),
  });
  res.json({ok: true});
});

// ============================================================================
// CASES MODULE
// ============================================================================
app.get('/api/cases', requireAuth, requireModulePermission('cases', 'view'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const isGlobal = user.role === 'SUPER_ADMIN' || user.action_permissions.manage;
  const rows = db.prepare('SELECT * FROM cases ORDER BY updated_at DESC').all() as Array<Record<string, unknown>>;
  const visible = rows.filter(
    (c) => Number(c.is_confidential) !== 1 || isGlobal || c.station_name === user.station
  );
  res.json({items: visible});
});

app.post('/api/cases', requireAuth, requireModulePermission('cases', 'create'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const title = sanitizeText(req.body?.title, 180);
  const crimeType = sanitizeText(req.body?.crime_type, 100);
  const stationName = sanitizeText(req.body?.station_name, 140) || user.station;
  const leadOfficer = sanitizeText(req.body?.lead_officer, 140) || user.full_name;
  const summary = sanitizeText(req.body?.summary, 1500);
  if (!title || !crimeType || !stationName || !leadOfficer) {
    res.status(400).json({error: 'Cinwaanka kiiska, nooca dembiga, saldhigga, iyo sarkaalka hoggaaminaya waa waajib.'});
    return;
  }

  const id = `case-${crypto.randomUUID().slice(0, 8)}`;
  const caseNumber =
    sanitizeText(req.body?.case_number, 40) ||
    `PL-CID-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
  const status = sanitizeText(req.body?.status, 40) || 'New';
  const region = sanitizeText(req.body?.region, 80) || resolveRegionForStation(stationName);
  const authorizedNotes = sanitizeText(req.body?.authorized_notes, 1500);
  const isConfidential = req.body?.is_confidential === true || req.body?.is_confidential === 1 ? 1 : 0;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO cases (
      id, case_number, title, crime_type, priority, status, station_name, region, lead_officer,
      suspect_name, incident_date, summary, authorized_notes, is_confidential, created_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    caseNumber,
    title,
    crimeType,
    sanitizeText(req.body?.priority, 30) || 'Medium',
    status,
    stationName,
    region,
    leadOfficer,
    sanitizeText(req.body?.suspect_name, 140) || 'La baarayo',
    sanitizeText(req.body?.incident_date, 30) || now.slice(0, 10),
    summary || 'Baaritaan bilow ah ayaa socda.',
    authorizedNotes,
    isConfidential,
    user.full_name,
    now,
    now
  );

  db.prepare(
    `INSERT INTO case_history (id, case_id, action, old_status, new_status, note, actor_id, actor_name, station_name, created_at)
     VALUES (?, ?, 'CASE_CREATED', '', ?, ?, ?, ?, ?, ?)`
  ).run(
    `ch-${crypto.randomUUID().slice(0, 8)}`,
    id,
    status,
    `Kiis cusub ayaa la furay: ${title}`,
    user.id,
    user.full_name,
    stationName,
    now
  );

  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'CREATE_CASE',
    module: 'cases',
    targetId: id,
    station: stationName,
    details: `Kiis cusub ayaa la furay: ${caseNumber} — ${title}.`,
    ipAddress: getClientIp(req),
  });

  createNotification({
    targetStation: stationName,
    type: 'NEW_CASE',
    title: `Kiis Cusub: ${caseNumber}`,
    message: `${title} (${stationName})`,
    relatedId: id,
    relatedModule: 'cases',
    createdBy: user.full_name,
  });

  createNotification({
    targetRole: 'SUPER_ADMIN',
    type: 'NEW_CASE',
    title: `Kiis Cusub: ${caseNumber}`,
    message: `${title} — ${stationName}`,
    relatedId: id,
    relatedModule: 'cases',
    createdBy: user.full_name,
  });

  res.status(201).json({item: db.prepare('SELECT * FROM cases WHERE id = ?').get(id)});
});

app.put('/api/cases/:id', requireAuth, requireModulePermission('cases', 'edit'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const existing = db.prepare('SELECT * FROM cases WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({error: 'Kiiska lama helin.'});
    return;
  }

  const nextStatus = sanitizeText(req.body?.status, 40) || String(existing.status);
  const nextStation = sanitizeText(req.body?.station_name, 140) || String(existing.station_name);
  const nextRegion =
    req.body?.region !== undefined
      ? sanitizeText(req.body.region, 80) || resolveRegionForStation(nextStation)
      : String(existing.region || resolveRegionForStation(nextStation));
  const nextConf =
    req.body?.is_confidential !== undefined
      ? req.body.is_confidential === true || req.body.is_confidential === 1
        ? 1
        : 0
      : Number(existing.is_confidential || 0);

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE cases SET
      title = ?, crime_type = ?, priority = ?, status = ?, station_name = ?, region = ?,
      lead_officer = ?, suspect_name = ?, incident_date = ?, summary = ?, authorized_notes = ?, is_confidential = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    sanitizeText(req.body?.title, 180) || String(existing.title),
    sanitizeText(req.body?.crime_type, 100) || String(existing.crime_type),
    sanitizeText(req.body?.priority, 30) || String(existing.priority),
    nextStatus,
    nextStation,
    nextRegion,
    sanitizeText(req.body?.lead_officer, 140) || String(existing.lead_officer),
    req.body?.suspect_name !== undefined ? sanitizeText(req.body.suspect_name, 140) : String(existing.suspect_name || ''),
    sanitizeText(req.body?.incident_date, 30) || String(existing.incident_date),
    req.body?.summary !== undefined ? sanitizeText(req.body.summary, 1500) : String(existing.summary || ''),
    req.body?.authorized_notes !== undefined
      ? sanitizeText(req.body.authorized_notes, 1500)
      : String(existing.authorized_notes || ''),
    nextConf,
    now,
    id
  );

  const statusChanged = nextStatus !== String(existing.status);
  db.prepare(
    `INSERT INTO case_history (id, case_id, action, old_status, new_status, note, actor_id, actor_name, station_name, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    `ch-${crypto.randomUUID().slice(0, 8)}`,
    id,
    statusChanged ? 'STATUS_CHANGED' : 'CASE_UPDATED',
    String(existing.status),
    nextStatus,
    statusChanged
      ? `Xaaladda kiiska waxaa loo beddelay ${nextStatus} (hore: ${String(existing.status)}).`
      : 'Macluumaadka kiiska waa la cusboonaysiiyay.',
    user.id,
    user.full_name,
    nextStation,
    now
  );

  if (statusChanged) {
    createNotification({
      targetStation: nextStation,
      type: 'CASE_STATUS',
      title: `Isbeddel Xaalad Kiis: ${String(existing.case_number)}`,
      message: `Xaaladda kiiska waxaa loo beddelay: ${nextStatus}.`,
      relatedId: id,
      relatedModule: 'cases',
      createdBy: user.full_name,
    });
  }

  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'UPDATE_CASE',
    module: 'cases',
    targetId: id,
    station: nextStation,
    details: `Kiiska ${String(existing.case_number)} waa la cusboonaysiiyay (${nextStatus}).`,
    ipAddress: getClientIp(req),
  });

  res.json({item: db.prepare('SELECT * FROM cases WHERE id = ?').get(id)});
});

app.delete('/api/cases/:id', requireAuth, requireModulePermission('cases', 'delete'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const existing = db.prepare('SELECT * FROM cases WHERE id = ?').get(id) as Record<string, string> | undefined;
  if (!existing) {
    res.status(404).json({error: 'Kiiska lama helin.'});
    return;
  }
  db.prepare('DELETE FROM case_attachments WHERE case_id = ?').run(id);
  db.prepare('DELETE FROM case_history WHERE case_id = ?').run(id);
  db.prepare('DELETE FROM cases WHERE id = ?').run(id);
  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'DELETE_CASE',
    module: 'cases',
    targetId: id,
    station: existing.station_name,
    details: `Kiiska ${existing.case_number} waa la tirtiray.`,
    ipAddress: getClientIp(req),
  });
  res.json({ok: true});
});

// ============================================================================
// EVIDENCE MODULE
// ============================================================================
app.get('/api/evidence', requireAuth, requireModulePermission('evidence', 'view'), (_req: AuthedRequest, res: Response) => {
  const rows = db.prepare('SELECT * FROM evidence ORDER BY created_at DESC').all();
  res.json({items: rows});
});

app.post('/api/evidence', requireAuth, requireModulePermission('evidence', 'create'), (req: AuthedRequest, res: Response) => {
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
    station: user.station,
    details: `Caddayn cusub ayaa la diiwaangeliyay: ${evidenceCode} (${itemName}).`,
    ipAddress: getClientIp(req),
  });

  res.status(201).json({item: db.prepare('SELECT * FROM evidence WHERE id = ?').get(id)});
});

app.put('/api/evidence/:id', requireAuth, requireModulePermission('evidence', 'edit'), (req: AuthedRequest, res: Response) => {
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
    req.body?.description !== undefined ? sanitizeText(req.body.description, 600) : existing.description,
    id
  );

  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'UPDATE_EVIDENCE',
    module: 'evidence',
    targetId: id,
    station: user.station,
    details: `Xogta caddaynta ${existing.evidence_code} waa la cusboonaysiiyay.`,
    ipAddress: getClientIp(req),
  });

  res.json({item: db.prepare('SELECT * FROM evidence WHERE id = ?').get(id)});
});

app.delete('/api/evidence/:id', requireAuth, requireModulePermission('evidence', 'delete'), (req: AuthedRequest, res: Response) => {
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
    station: user.station,
    details: `Caddaynta ${existing.evidence_code} waa la tirtiray.`,
    ipAddress: getClientIp(req),
  });
  res.json({ok: true});
});

// ============================================================================
// OFFICERS MODULE
// ============================================================================
app.get('/api/officers', requireAuth, requireModulePermission('officers', 'view'), (_req: AuthedRequest, res: Response) => {
  const rows = db.prepare('SELECT * FROM officers ORDER BY created_at DESC').all();
  res.json({items: rows});
});

app.post(
  '/api/officers',
  requireAuth,
  requireModulePermission('officers', 'create'),
  uploadRecordPhotoMulter.single('photo'),
  (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const fullName = sanitizeText(req.body?.full_name, 140);
    const badgeNumber = sanitizeText(req.body?.badge_number, 40);
    const rank = sanitizeText(req.body?.rank, 80);
    const stationName = sanitizeText(req.body?.station_name, 140) || user.station || 'Saldhigga Dhexe ee Garoowe';
    if (!fullName || !badgeNumber || !rank) {
      res.status(400).json({error: 'Magaca sarkaalka, lambarka aqoonsiga (Officer ID), iyo darajada waa waajib.'});
      return;
    }

    let photoPath = '';
    if (req.file) {
      try {
        photoPath = saveValidatedRecordPhoto(req.file.buffer, 'officer').filePath;
      } catch {
        res.status(400).json({error: 'Sawirku ma aha nooc la oggol yahay (JPG, JPEG, PNG, WEBP oo keliya, ugu badnaan 5MB).'});
        return;
      }
    }

    const id = `off-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const registrationDate = sanitizeText(req.body?.registration_date, 30) || now.slice(0, 10);
    const gender = sanitizeText(req.body?.gender, 30) || 'Lab';
    const region = sanitizeText(req.body?.region, 80) || resolveRegionForStation(stationName);
    const district = sanitizeText(req.body?.district, 80);

    try {
      db.prepare(
        `INSERT INTO officers (
          id, badge_number, full_name, gender, rank, station_name, region, district,
          department, phone, address, registration_date, photo_path, status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        badgeNumber,
        fullName,
        gender,
        rank,
        stationName,
        region,
        district,
        sanitizeText(req.body?.department, 120) || 'Roondada & Amniga',
        sanitizeText(req.body?.phone, 40) || '+252 90',
        sanitizeText(req.body?.address, 200) || '',
        registrationDate,
        photoPath,
        sanitizeText(req.body?.status, 40) || 'On Duty',
        now
      );
    } catch {
      safeRemoveRecordPhoto(photoPath);
      res.status(409).json({error: 'Lambarkan aqoonsiga sarkaalka horay ayuu u diiwaangashan yahay.'});
      return;
    }

    db.prepare(
      `INSERT INTO officer_history (id, officer_id, action, details, actor_name, created_at)
       VALUES (?, ?, 'OFFICER_REGISTERED', ?, ?, ?)`
    ).run(
      `oh-${crypto.randomUUID().slice(0, 8)}`,
      id,
      `Sarkaal cusub ayaa lagu daray saldhigga ${stationName} (Darajada: ${rank}).`,
      user.full_name,
      now
    );

    recordAuditLog({
      userId: user.id,
      username: user.username,
      userRole: user.role,
      action: 'CREATE_OFFICER',
      module: 'officers',
      targetId: id,
      station: stationName,
      details: `Sarkaal cusub ayaa la diiwaangeliyay: ${fullName} (${badgeNumber}).`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({item: db.prepare('SELECT * FROM officers WHERE id = ?').get(id)});
  }
);

app.put(
  '/api/officers/:id',
  requireAuth,
  requireModulePermission('officers', 'edit'),
  uploadRecordPhotoMulter.single('photo'),
  (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const id = sanitizeText(req.params.id, 60);
    const existing = db.prepare('SELECT * FROM officers WHERE id = ?').get(id) as Record<string, string> | undefined;
    if (!existing) {
      res.status(404).json({error: 'Sarkaalka lama helin.'});
      return;
    }

    let nextPhotoPath = existing.photo_path || '';
    if (req.file) {
      try {
        const saved = saveValidatedRecordPhoto(req.file.buffer, 'officer');
        safeRemoveRecordPhoto(nextPhotoPath);
        nextPhotoPath = saved.filePath;
      } catch {
        res.status(400).json({error: 'Sawirku ma aha nooc la oggol yahay (JPG, JPEG, PNG, WEBP oo keliya, ugu badnaan 5MB).'});
        return;
      }
    }

    const nextBadge = sanitizeText(req.body?.badge_number, 40) || existing.badge_number;
    const nextStation = sanitizeText(req.body?.station_name, 140) || existing.station_name;
    const nextRank = sanitizeText(req.body?.rank, 80) || existing.rank;
    const nextStatus = sanitizeText(req.body?.status, 40) || existing.status;
    const nextRegion =
      req.body?.region !== undefined
        ? sanitizeText(req.body.region, 80) || resolveRegionForStation(nextStation)
        : existing.region || resolveRegionForStation(nextStation);

    try {
      db.prepare(
        `UPDATE officers SET
          badge_number = ?, full_name = ?, gender = ?, rank = ?, station_name = ?, region = ?, district = ?,
          department = ?, phone = ?, address = ?, registration_date = ?, photo_path = ?, status = ?
         WHERE id = ?`
      ).run(
        nextBadge,
        sanitizeText(req.body?.full_name, 140) || existing.full_name,
        sanitizeText(req.body?.gender, 30) || existing.gender || 'Lab',
        nextRank,
        nextStation,
        nextRegion,
        req.body?.district !== undefined ? sanitizeText(req.body.district, 80) : existing.district || '',
        sanitizeText(req.body?.department, 120) || existing.department,
        sanitizeText(req.body?.phone, 40) || existing.phone,
        req.body?.address !== undefined ? sanitizeText(req.body.address, 200) : existing.address || '',
        req.body?.registration_date !== undefined
          ? sanitizeText(req.body.registration_date, 30) || existing.registration_date || existing.created_at.slice(0, 10)
          : existing.registration_date || existing.created_at.slice(0, 10),
        nextPhotoPath,
        nextStatus,
        id
      );
    } catch {
      res.status(409).json({error: 'Lambarkan aqoonsiga sarkaalka horay ayuu u diiwaangashan yahay.'});
      return;
    }

    const changes: string[] = [];
    if (nextStation !== existing.station_name) changes.push(`Saldhig: ${existing.station_name} → ${nextStation}`);
    if (nextRank !== existing.rank) changes.push(`Darajo: ${existing.rank} → ${nextRank}`);
    if (nextStatus !== existing.status) changes.push(`Xaalad: ${existing.status} → ${nextStatus}`);

    db.prepare(
      `INSERT INTO officer_history (id, officer_id, action, details, actor_name, created_at)
       VALUES (?, ?, 'OFFICER_UPDATED', ?, ?, ?)`
    ).run(
      `oh-${crypto.randomUUID().slice(0, 8)}`,
      id,
      changes.length > 0 ? changes.join(' · ') : 'Macluumaadka sarkaalka waa la cusboonaysiiyay.',
      user.full_name,
      new Date().toISOString()
    );

    recordAuditLog({
      userId: user.id,
      username: user.username,
      userRole: user.role,
      action: 'UPDATE_OFFICER',
      module: 'officers',
      targetId: id,
      station: nextStation,
      details: `Xogta sarkaalka ${nextBadge} waa la cusboonaysiiyay.`,
      ipAddress: getClientIp(req),
    });
    res.json({item: db.prepare('SELECT * FROM officers WHERE id = ?').get(id)});
  }
);

app.post(
  '/api/officers/:id/photo',
  requireAuth,
  requireModulePermission('officers', 'edit'),
  uploadRecordPhotoMulter.single('photo'),
  (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const id = sanitizeText(req.params.id, 60);
    const existing = db.prepare('SELECT * FROM officers WHERE id = ?').get(id) as Record<string, string> | undefined;
    if (!existing) {
      res.status(404).json({error: 'Sarkaalka lama helin.'});
      return;
    }
    if (!req.file) {
      res.status(400).json({error: 'Fadlan soo xul sawirka (JPG, JPEG, PNG, ama WEBP).'});
      return;
    }

    try {
      const saved = saveValidatedRecordPhoto(req.file.buffer, 'officer');
      safeRemoveRecordPhoto(existing.photo_path);
      db.prepare('UPDATE officers SET photo_path = ? WHERE id = ?').run(saved.filePath, id);

      recordAuditLog({
        userId: user.id,
        username: user.username,
        userRole: user.role,
        action: 'UPDATE_OFFICER_PHOTO',
        module: 'officers',
        targetId: id,
        station: existing.station_name,
        details: `Sawirka sarkaalka ${existing.full_name} (${existing.badge_number}) waa la cusboonaysiiyay.`,
        ipAddress: getClientIp(req),
      });

      res.json({item: db.prepare('SELECT * FROM officers WHERE id = ?').get(id)});
    } catch {
      res.status(400).json({error: 'Sawirku ma aha nooc la oggol yahay (JPG, JPEG, PNG, WEBP oo keliya, ugu badnaan 5MB).'});
    }
  }
);

app.delete('/api/officers/:id', requireAuth, requireModulePermission('officers', 'delete'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const existing = db.prepare('SELECT * FROM officers WHERE id = ?').get(id) as Record<string, string> | undefined;
  if (!existing) {
    res.status(404).json({error: 'Sarkaalka lama helin.'});
    return;
  }
  safeRemoveRecordPhoto(existing.photo_path);
  db.prepare('DELETE FROM officer_history WHERE officer_id = ?').run(id);
  db.prepare('DELETE FROM officers WHERE id = ?').run(id);
  recordAuditLog({
    userId: user.id,
    username: user.username,
    userRole: user.role,
    action: 'DELETE_OFFICER',
    module: 'officers',
    targetId: id,
    station: existing.station_name,
    details: `Sarkaalka ${existing.full_name} (${existing.badge_number}) waa la tirtiray.`,
    ipAddress: getClientIp(req),
  });
  res.json({ok: true});
});

// ============================================================================
// STATIONS MODULE (UPGRADED WITH COMMANDER PHOTO, STATION LOGO, DISTRICT, EMAIL, ADDRESS)
// ============================================================================
app.get('/api/stations', requireAuth, (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  // Allow authenticated users with stations OR communications access to list station directory
  if (
    user.role !== 'SUPER_ADMIN' &&
    !user.permissions.includes('stations') &&
    !user.permissions.includes('communications') &&
    !user.permissions.includes('criminals') &&
    !user.permissions.includes('cases') &&
    !user.permissions.includes('officers')
  ) {
    res.status(403).json({error: 'Ma lihid oggolaansho.'});
    return;
  }
  const rows = db.prepare('SELECT * FROM stations ORDER BY name ASC').all();
  res.json({items: rows});
});

app.post(
  '/api/stations',
  requireAuth,
  requireModulePermission('stations', 'create'),
  uploadRecordPhotoMulter.fields([
    {name: 'commander_photo', maxCount: 1},
    {name: 'station_logo', maxCount: 1},
  ]),
  (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const name = sanitizeText(req.body?.name, 140);
    const region = sanitizeText(req.body?.region, 80);
    const district = sanitizeText(req.body?.district, 80);
    const commander = sanitizeText(req.body?.commander, 140);
    if (!name || !region || !commander) {
      res.status(400).json({error: 'Magaca saldhigga, gobolka, iyo taliyaha waa waajib.'});
      return;
    }

    const files = (req.files || {}) as Record<string, Express.Multer.File[]>;
    let commanderPhotoPath = '';
    let stationLogoPath = '';
    try {
      if (files.commander_photo?.[0]) {
        commanderPhotoPath = saveValidatedRecordPhoto(files.commander_photo[0].buffer, 'cmd').filePath;
      }
      if (files.station_logo?.[0]) {
        stationLogoPath = saveValidatedRecordPhoto(files.station_logo[0].buffer, 'stlogo').filePath;
      }
    } catch {
      safeRemoveRecordPhoto(commanderPhotoPath);
      safeRemoveRecordPhoto(stationLogoPath);
      res.status(400).json({error: 'Sawirku ma aha nooc la oggol yahay (JPG, PNG, WEBP, ugu badnaan 5MB).'});
      return;
    }

    const id = `st-${crypto.randomUUID().slice(0, 8)}`;
    const code = sanitizeText(req.body?.code, 30) || `PL-${region.slice(0, 3).toUpperCase()}-${Math.floor(10 + Math.random() * 89)}`;
    const officerCount = Math.max(0, parseInt(String(req.body?.officer_count ?? 25), 10) || 0);
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO stations (
        id, code, name, region, district, commander, commander_photo_path,
        phone, email, address, logo_path, officer_count, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      code,
      name,
      region,
      district,
      commander,
      commanderPhotoPath,
      sanitizeText(req.body?.phone, 40) || '+252 90',
      sanitizeText(req.body?.email, 120) || '',
      sanitizeText(req.body?.address, 200) || '',
      stationLogoPath,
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
      station: name,
      details: `Saldhig cusub ayaa la diiwaangeliyay: ${name} (${region}).`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({item: db.prepare('SELECT * FROM stations WHERE id = ?').get(id)});
  }
);

app.put(
  '/api/stations/:id',
  requireAuth,
  requireModulePermission('stations', 'edit'),
  uploadRecordPhotoMulter.fields([
    {name: 'commander_photo', maxCount: 1},
    {name: 'station_logo', maxCount: 1},
  ]),
  (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const id = sanitizeText(req.params.id, 60);
    const existing = db.prepare('SELECT * FROM stations WHERE id = ?').get(id) as Record<string, string | number> | undefined;
    if (!existing) {
      res.status(404).json({error: 'Saldhigga lama helin.'});
      return;
    }

    const files = (req.files || {}) as Record<string, Express.Multer.File[]>;
    let commanderPhotoPath = String(existing.commander_photo_path || '');
    let stationLogoPath = String(existing.logo_path || '');
    try {
      if (files.commander_photo?.[0]) {
        const saved = saveValidatedRecordPhoto(files.commander_photo[0].buffer, 'cmd');
        safeRemoveRecordPhoto(commanderPhotoPath);
        commanderPhotoPath = saved.filePath;
      }
      if (files.station_logo?.[0]) {
        const saved = saveValidatedRecordPhoto(files.station_logo[0].buffer, 'stlogo');
        safeRemoveRecordPhoto(stationLogoPath);
        stationLogoPath = saved.filePath;
      }
    } catch {
      res.status(400).json({error: 'Sawirku ma aha nooc la oggol yahay (JPG, PNG, WEBP, ugu badnaan 5MB).'});
      return;
    }

    db.prepare(
      `UPDATE stations SET
        code = ?, name = ?, region = ?, district = ?, commander = ?, commander_photo_path = ?,
        phone = ?, email = ?, address = ?, logo_path = ?, officer_count = ?, status = ?
       WHERE id = ?`
    ).run(
      sanitizeText(req.body?.code, 30) || String(existing.code),
      sanitizeText(req.body?.name, 140) || String(existing.name),
      sanitizeText(req.body?.region, 80) || String(existing.region),
      req.body?.district !== undefined ? sanitizeText(req.body.district, 80) : String(existing.district || ''),
      sanitizeText(req.body?.commander, 140) || String(existing.commander),
      commanderPhotoPath,
      sanitizeText(req.body?.phone, 40) || String(existing.phone),
      req.body?.email !== undefined ? sanitizeText(req.body.email, 120) : String(existing.email || ''),
      req.body?.address !== undefined ? sanitizeText(req.body.address, 200) : String(existing.address || ''),
      stationLogoPath,
      req.body?.officer_count !== undefined
        ? Math.max(0, parseInt(String(req.body.officer_count), 10) || 0)
        : existing.officer_count,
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
      station: String(existing.name),
      details: `Saldhigga ${existing.name} waa la cusboonaysiiyay.`,
      ipAddress: getClientIp(req),
    });
    res.json({item: db.prepare('SELECT * FROM stations WHERE id = ?').get(id)});
  }
);

// ============================================================================
// REPORTS MODULE (WITH FILTERING BY PERIOD, REGION, STATION, & REPORT TYPE)
// ============================================================================
app.get('/api/reports/summary', requireAuth, requireModulePermission('reports', 'view'), (req: AuthedRequest, res: Response) => {
  const user = req.user!;
  const isSuper = user.role === 'SUPER_ADMIN';
  const isGlobal = isSuper || user.action_permissions.manage;
  const perms = new Set(user.permissions);

  const period = sanitizeText(req.query.period, 20) || 'all';
  const regionFilter = sanitizeText(req.query.region, 80).toLowerCase();
  const stationFilter = sanitizeText(req.query.station, 140).toLowerCase();
  const dateFrom = sanitizeText(req.query.dateFrom, 20);
  const dateTo = sanitizeText(req.query.dateTo, 20);

  const today = new Date();
  let effectiveFrom = dateFrom;
  if (!effectiveFrom && period === 'daily') {
    effectiveFrom = today.toISOString().slice(0, 10);
  } else if (!effectiveFrom && period === 'monthly') {
    effectiveFrom = `${today.toISOString().slice(0, 7)}-01`;
  } else if (!effectiveFrom && period === 'annual') {
    effectiveFrom = `${today.getUTCFullYear()}-01-01`;
  }

  const filterRow = (recDate: string, recRegion: string, recStation: string) => {
    if (effectiveFrom && recDate && recDate < effectiveFrom) return false;
    if (dateTo && recDate && recDate > dateTo) return false;
    if (regionFilter && recRegion.toLowerCase() !== regionFilter) return false;
    if (stationFilter && !recStation.toLowerCase().includes(stationFilter)) return false;
    return true;
  };

  const criminals =
    isSuper || perms.has('criminals')
      ? (db.prepare('SELECT * FROM criminals ORDER BY updated_at DESC').all() as Array<Record<string, unknown>>).filter(
          (r) =>
            (Number(r.is_confidential) !== 1 || isGlobal || r.station_name === user.station) &&
            filterRow(String(r.registration_date || ''), String(r.region || ''), String(r.station_name || ''))
        )
      : [];

  const cases =
    isSuper || perms.has('cases')
      ? (db.prepare('SELECT * FROM cases ORDER BY updated_at DESC').all() as Array<Record<string, unknown>>).filter(
          (c) =>
            (Number(c.is_confidential) !== 1 || isGlobal || c.station_name === user.station) &&
            filterRow(String(c.incident_date || ''), String(c.region || ''), String(c.station_name || ''))
        )
      : [];

  const evidence =
    isSuper || perms.has('evidence')
      ? (db.prepare('SELECT * FROM evidence ORDER BY created_at DESC').all() as Array<Record<string, unknown>>).filter((e) =>
          filterRow(String(e.collected_at || ''), '', '')
        )
      : [];

  const officers =
    isSuper || perms.has('officers')
      ? (db.prepare('SELECT * FROM officers ORDER BY created_at DESC').all() as Array<Record<string, unknown>>).filter((o) =>
          filterRow(String(o.registration_date || ''), String(o.region || ''), String(o.station_name || ''))
        )
      : [];

  const stations =
    isSuper || perms.has('stations')
      ? (db.prepare('SELECT * FROM stations ORDER BY name ASC').all() as Array<Record<string, unknown>>).filter((s) =>
          filterRow('', String(s.region || ''), String(s.name || ''))
        )
      : [];

  const communications =
    isSuper || perms.has('communications')
      ? (db.prepare('SELECT * FROM inter_station_requests ORDER BY updated_at DESC').all() as Array<Record<string, unknown>>).filter(
          (r) =>
            (isGlobal || r.sending_station === user.station || r.receiving_station === user.station) &&
            filterRow(
              String(r.request_date || ''),
              '',
              `${String(r.sending_station || '')} ${String(r.receiving_station || '')}`
            )
        )
      : [];

  res.json({
    generatedAt: new Date().toISOString(),
    generatedBy: user.full_name,
    criminals,
    cases,
    evidence,
    officers,
    stations,
    communications,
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
    'primary_color',
    'accent_color',
    'auto_backup_enabled',
    'auto_backup_interval_hours',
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
      if (key === 'require_strong_password' || key === 'auto_backup_enabled') {
        val = val === '1' || val === 'true' ? '1' : '0';
      }
      if (key === 'auto_backup_interval_hours') {
        val = String(Math.max(1, Math.min(168, parseInt(val, 10) || 24)));
      }
      if ((key === 'primary_color' || key === 'accent_color') && !/^#[0-9a-fA-F]{6}$/.test(val)) {
        continue;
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
    station: user.station,
    details: 'Dejinta guud, midabada, kaydinta, ama amniga nidaamka waa la cusboonaysiiyay.',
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
      station: user.station,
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
      station: user.station,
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
    station: user.station,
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
    station: user.station,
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
      station: user.station,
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
    station: user.station,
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
      station: user.station,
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
    station: user.station,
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
    station: user.station,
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
    station: user.station,
    details: `Sawirka bogga hore waa la tirtiray: ${existing.title}.`,
    ipAddress: getClientIp(req),
  });

  res.json({ok: true});
});

// ============================================================================
// USER MANAGEMENT (SUPER ADMIN ONLY — STRICTLY CREATES ORDINARY 'USER' ACCOUNTS ONLY)
// ============================================================================
app.get('/api/admin/users', requireAuth, requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
  const rows = db
    .prepare(
      `SELECT id, username, full_name, role, role_title, status, station, department, badge_number, is_active,
              must_change_password, permissions, action_permissions, can_delete_records, failed_attempts,
              locked_until, last_login_at, created_at, updated_at
       FROM users ORDER BY CASE WHEN role = 'SUPER_ADMIN' THEN 0 ELSE 1 END, created_at DESC`
    )
    .all() as Array<Omit<UserRecord, 'password_hash'>>;

  const users = rows.map((u) => {
    let perms: AppModule[] = [];
    try {
      const parsed = JSON.parse(u.permissions);
      if (Array.isArray(parsed)) {
        perms = parsed.filter((m): m is AppModule =>
          typeof m === 'string' && (ALL_USER_MODULES as readonly string[]).includes(m)
        );
      }
    } catch {
      perms = [];
    }
    const isSuper = u.role === 'SUPER_ADMIN';
    const actionPerms = parseActionPermissions(u.action_permissions, u.can_delete_records === 1, isSuper);
    return {
      ...u,
      role_title: isSuper ? 'Super Admin' : u.role_title || 'Police Officer',
      status: u.status || (u.is_active === 1 ? 'Active' : 'Inactive'),
      is_active: u.is_active === 1,
      must_change_password: false,
      can_delete_records: isSuper || actionPerms.delete,
      permissions: isSuper ? [...ALL_USER_MODULES] : perms,
      action_permissions: actionPerms,
    };
  });

  res.json({users});
});

app.post('/api/admin/users', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const admin = req.user!;
  const username = sanitizeText(req.body?.username, 60);
  const tempPassword = typeof req.body?.password === 'string' ? req.body.password : '';
  const fullName = sanitizeText(req.body?.full_name, 140);
  const roleTitle = sanitizeText(req.body?.role_title, 80) || 'Police Officer';
  const statusVal = sanitizeText(req.body?.status, 30) || 'Active';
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
  const validPerms = rawPerms.filter(
    (m: unknown): m is AppModule => typeof m === 'string' && (ALL_USER_MODULES as readonly string[]).includes(m)
  );
  if (!validPerms.includes('dashboard')) {
    validPerms.unshift('dashboard');
  }

  const incomingActions = req.body?.action_permissions && typeof req.body.action_permissions === 'object' ? req.body.action_permissions : {};
  const actionPerms = parseActionPermissions(
    JSON.stringify({
      view: incomingActions.view !== false,
      create: incomingActions.create !== false,
      edit: incomingActions.edit !== false,
      delete: Boolean(incomingActions.delete || req.body?.can_delete_records === true),
      approve: Boolean(incomingActions.approve),
      export_pdf: incomingActions.export_pdf !== false,
      download: incomingActions.download !== false,
      manage: Boolean(incomingActions.manage),
    }),
    Boolean(req.body?.can_delete_records === true),
    false
  );

  const validStatus = ['Active', 'Inactive', 'Suspended'].includes(statusVal) ? statusVal : 'Active';
  const isActiveInt = validStatus === 'Active' ? 1 : 0;
  const canDelete = actionPerms.delete ? 1 : 0;
  const id = `usr-${crypto.randomUUID().slice(0, 8)}`;
  const now = new Date().toISOString();

  try {
    db.prepare(
      `INSERT INTO users (
        id, username, password_hash, full_name, role, role_title, status, station, department, badge_number,
        is_active, must_change_password, permissions, action_permissions, can_delete_records, created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'USER', ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`
    ).run(
      id,
      username,
      hashPassword(tempPassword),
      fullName,
      roleTitle,
      validStatus,
      station,
      department,
      badgeNumber,
      isActiveInt,
      JSON.stringify(validPerms),
      JSON.stringify(actionPerms),
      canDelete,
      now,
      now
    );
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
    station,
    details: `Akoon USER cusub (${roleTitle}) ayaa loo abuuray ${fullName} (${username}) — Saldhigga: ${station}.`,
    ipAddress: getClientIp(req),
  });

  createNotification({
    targetUserId: id,
    type: 'ACCOUNT_CREATED',
    title: 'Akoonkaaga PPCMS Waa La Diyaariyay',
    message: `Ku soo dhawoow ${fullName}. Waxaa laguu qoondeeyay doorka ${roleTitle} ee ${station}.`,
    relatedModule: 'profile',
    createdBy: admin.full_name,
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
    if (req.body?.is_active === false || (req.body?.status && req.body.status !== 'Active')) {
      res.status(403).json({error: 'Lama joojin karo lamana hakin karo akoonka Maamulaha Sare.'});
      return;
    }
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
  const validPerms = rawPerms.filter(
    (m: unknown): m is AppModule => typeof m === 'string' && (ALL_USER_MODULES as readonly string[]).includes(m)
  );

  let nextStatus = target.status || (target.is_active === 1 ? 'Active' : 'Inactive');
  if (req.body?.status && ['Active', 'Inactive', 'Suspended'].includes(String(req.body.status))) {
    nextStatus = String(req.body.status);
  } else if (req.body?.is_active !== undefined) {
    nextStatus = req.body.is_active ? 'Active' : 'Inactive';
  }
  const isActive = nextStatus === 'Active' ? 1 : 0;

  let actionPerms = parseActionPermissions(target.action_permissions, target.can_delete_records === 1, false);
  if (req.body?.action_permissions && typeof req.body.action_permissions === 'object') {
    const incoming = req.body.action_permissions as Partial<Record<ActionPermission, unknown>>;
    for (const k of ALL_ACTION_PERMISSIONS) {
      if (typeof incoming[k] === 'boolean') {
        actionPerms[k] = incoming[k] as boolean;
      }
    }
  }
  if (typeof req.body?.can_delete_records === 'boolean') {
    actionPerms.delete = req.body.can_delete_records;
  }
  const canDelete = actionPerms.delete ? 1 : 0;
  const roleTitle = req.body?.role_title ? sanitizeText(req.body.role_title, 80) : target.role_title || 'Police Officer';

  db.prepare(
    `UPDATE users SET
      full_name = ?, role_title = ?, status = ?, station = ?, department = ?, badge_number = ?,
      is_active = ?, permissions = ?, action_permissions = ?, can_delete_records = ?,
      failed_attempts = CASE WHEN ? = 1 THEN 0 ELSE failed_attempts END,
      locked_until = CASE WHEN ? = 1 THEN NULL ELSE locked_until END,
      updated_at = ?
     WHERE id = ?`
  ).run(
    sanitizeText(req.body?.full_name, 140) || target.full_name,
    roleTitle,
    nextStatus,
    sanitizeText(req.body?.station, 140) || target.station,
    sanitizeText(req.body?.department, 140) || target.department,
    sanitizeText(req.body?.badge_number, 40) || target.badge_number,
    isActive,
    JSON.stringify(validPerms),
    JSON.stringify(actionPerms),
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
    station: target.station,
    details: `Xogta & oggolaanshaha isticmaalaha ${target.username} waa la cusboonaysiiyay (Status=${nextStatus}, Title=${roleTitle}).`,
    ipAddress: getClientIp(req),
  });

  createNotification({
    targetUserId: id,
    type: 'PERMISSIONS_UPDATED',
    title: 'Oggolaanshaha Akoonkaaga Waa La Cusboonaysiiyay',
    message: `Maamulaha Sare wuxuu cusboonaysiiyay doorka (${roleTitle}) iyo xaaladda (${nextStatus}) akoonkaaga.`,
    relatedModule: 'profile',
    createdBy: admin.full_name,
  });

  res.json({ok: true});
});

app.delete('/api/admin/users/:id', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const admin = req.user!;
  const id = sanitizeText(req.params.id, 60);
  const target = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as UserRecord | undefined;
  if (!target) {
    res.status(404).json({error: 'Isticmaalaha lama helin.'});
    return;
  }
  if (target.role === 'SUPER_ADMIN' || id === admin.id) {
    res.status(403).json({error: 'Akoonka Maamulaha Sare lama tirtiri karo!'});
    return;
  }

  db.prepare('UPDATE sessions SET revoked = 1 WHERE user_id = ?').run(id);
  db.prepare('DELETE FROM users WHERE id = ?').run(id);

  recordAuditLog({
    userId: admin.id,
    username: admin.username,
    userRole: admin.role,
    action: 'DELETE_USER',
    module: 'user_management',
    targetId: id,
    station: target.station,
    details: `Akoonka isticmaalaha caadiga ah ${target.full_name} (${target.username}) waa la tirtiray.`,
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
  if (target.role === 'SUPER_ADMIN') {
    res.status(403).json({error: 'Maamulaha Sare waa inuu beddelaa ereyga sirta isagoo adeegsanaya Dejinta Maamulaha Sare.'});
    return;
  }
  const policyError = validatePasswordAgainstPolicy(newPassword);
  if (policyError) {
    res.status(400).json({error: policyError});
    return;
  }

  db.prepare(
    'UPDATE users SET password_hash = ?, must_change_password = 0, failed_attempts = 0, locked_until = NULL, updated_at = ? WHERE id = ?'
  ).run(hashPassword(newPassword), new Date().toISOString(), id);

  db.prepare('UPDATE sessions SET revoked = 1 WHERE user_id = ?').run(id);

  recordAuditLog({
    userId: admin.id,
    username: admin.username,
    userRole: admin.role,
    action: 'ADMIN_RESET_PASSWORD',
    module: 'user_management',
    targetId: id,
    station: target.station,
    details: `Maamulaha Sare ayaa dib u dejiyay ereyga sirta ah ee ${target.username}.`,
    ipAddress: getClientIp(req),
  });

  res.json({ok: true});
});

app.get('/api/admin/users/:id/activity', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
  const id = sanitizeText(req.params.id, 60);
  const target = db.prepare('SELECT id, username, full_name FROM users WHERE id = ?').get(id) as
    | {id: string; username: string; full_name: string}
    | undefined;
  if (!target) {
    res.status(404).json({error: 'Isticmaalaha lama helin.'});
    return;
  }
  const logs = db
    .prepare('SELECT * FROM audit_logs WHERE user_id = ? OR username = ? ORDER BY created_at DESC LIMIT 60')
    .all(id, target.username);
  res.json({user: target, logs});
});

// SECURITY LOGS, SESSIONS & JSON BACKUP (SUPER ADMIN ONLY)
app.get('/api/admin/audit-logs', requireAuth, requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
  const logs = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 300').all();
  res.json({logs});
});

app.get('/api/admin/login-attempts', requireAuth, requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
  const attempts = db.prepare('SELECT * FROM login_attempts ORDER BY created_at DESC LIMIT 120').all();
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
    station: admin.station,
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
    officerHistory: db.prepare('SELECT * FROM officer_history').all(),
    criminals: db.prepare('SELECT * FROM criminals').all(),
    cases: db.prepare('SELECT * FROM cases').all(),
    caseHistory: db.prepare('SELECT * FROM case_history').all(),
    evidence: db.prepare('SELECT * FROM evidence').all(),
    interStationRequests: db.prepare('SELECT * FROM inter_station_requests').all(),
    interStationResponses: db.prepare('SELECT * FROM inter_station_responses').all(),
    users: db
      .prepare('SELECT id, username, full_name, role, role_title, status, station, department, badge_number, is_active, permissions, action_permissions, can_delete_records, created_at FROM users')
      .all(),
  };

  recordAuditLog({
    userId: admin.id,
    username: admin.username,
    userRole: admin.role,
    action: 'EXPORT_BACKUP',
    module: 'security',
    station: admin.station,
    details: 'Kaydka xogta rasmiga ah ee nidaamka (Backup JSON) ayaa la soo dejiyay.',
    ipAddress: getClientIp(req),
  });

  res.json(backup);
});

// Register all extended routes (Inter-station comms, case attachments/history, search, notifications, SQLite backups/restore)
registerExtendedRoutes(app);

// Multer error handler
app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      res.status(400).json({error: 'Faylku aad buu u weyn yahay. Fadlan soo geli fayl ka yar xadka la oggol yahay.'});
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
    startBackupScheduler();
  });
}

startServer();
