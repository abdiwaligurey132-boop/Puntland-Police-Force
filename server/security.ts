import crypto from 'node:crypto';
import type {NextFunction, Request, Response} from 'express';
import {db, getSettingsMap, type AppModule, type UserRecord, type UserRole} from './db.ts';

export interface AuthenticatedUser {
  id: string;
  username: string;
  full_name: string;
  role: UserRole;
  station: string;
  department: string;
  badge_number: string;
  must_change_password: boolean;
  permissions: AppModule[];
  can_delete_records: boolean;
  session_id: string;
}

export interface AuthedRequest extends Request {
  user?: AuthenticatedUser;
}

export function sanitizeText(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || '127.0.0.1';
}

export function recordAuditLog(params: {
  userId?: string | null;
  username: string;
  userRole?: string | null;
  action: string;
  module: string;
  targetId?: string | null;
  details: string;
  ipAddress?: string;
}): void {
  db.prepare(
    `INSERT INTO audit_logs (id, user_id, username, user_role, action, module, target_id, details, ip_address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    params.userId ?? null,
    params.username,
    params.userRole ?? null,
    params.action,
    params.module,
    params.targetId ?? null,
    params.details,
    params.ipAddress ?? '127.0.0.1',
    new Date().toISOString()
  );
}

export function recordLoginAttempt(params: {
  username: string;
  success: boolean;
  reason?: string;
  ipAddress: string;
}): void {
  db.prepare(
    `INSERT INTO login_attempts (id, username, success, reason, ip_address, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    crypto.randomUUID(),
    params.username,
    params.success ? 1 : 0,
    params.reason ?? null,
    params.ipAddress,
    new Date().toISOString()
  );
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function createSession(userId: string, ipAddress: string, userAgent: string): {token: string; sessionId: string; expiresAt: string} {
  const settings = getSettingsMap();
  const timeoutMinutes = Math.max(15, Math.min(1440, parseInt(settings.session_timeout_minutes || '120', 10) || 120));
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashToken(token);
  const sessionId = crypto.randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + timeoutMinutes * 60 * 1000).toISOString();

  db.prepare(
    `INSERT INTO sessions (id, user_id, token_hash, ip_address, user_agent, expires_at, created_at, revoked)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
  ).run(sessionId, userId, tokenHash, ipAddress, userAgent.slice(0, 250), expiresAt, now.toISOString());

  return {token, sessionId, expiresAt};
}

export function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || typeof authHeader !== 'string') return null;
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  return token.length >= 32 ? token : null;
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({error: 'Fadlan gal nidaamka si aad u sii waddo.'});
    return;
  }

  const tokenHash = hashToken(token);
  const session = db
    .prepare('SELECT id, user_id, expires_at, revoked FROM sessions WHERE token_hash = ?')
    .get(tokenHash) as {id: string; user_id: string; expires_at: string; revoked: number} | undefined;

  if (!session || session.revoked === 1 || new Date(session.expires_at).getTime() <= Date.now()) {
    res.status(401).json({error: 'Fadhigaagu wuu dhacay ama waa la joojiyay. Fadlan mar kale gal.'});
    return;
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(session.user_id) as UserRecord | undefined;
  if (!user || user.is_active !== 1) {
    res.status(403).json({error: 'Akoonkaagu ma shaqaynayo. La xiriir Maamulaha Sare.'});
    return;
  }

  let parsedPermissions: AppModule[] = [];
  try {
    const raw = JSON.parse(user.permissions);
    if (Array.isArray(raw)) {
      parsedPermissions = raw;
    }
  } catch {
    parsedPermissions = [];
  }

  req.user = {
    id: user.id,
    username: user.username,
    full_name: user.full_name,
    role: user.role,
    station: user.station,
    department: user.department,
    badge_number: user.badge_number,
    must_change_password: user.must_change_password === 1,
    permissions: user.role === 'SUPER_ADMIN'
      ? ['dashboard', 'criminals', 'cases', 'evidence', 'officers', 'stations', 'reports']
      : parsedPermissions,
    can_delete_records: user.role === 'SUPER_ADMIN' || user.can_delete_records === 1,
    session_id: session.id,
  };

  next();
}

export function requirePasswordChanged(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({error: 'Oggolaansho la’aan.'});
    return;
  }
  if (req.user.must_change_password) {
    res.status(428).json({
      error: 'Waa inaad beddeshaa ereyga sirta ah ee ku meel gaarka ah ka hor intaadan isticmaalin nidaamka.',
      mustChangePassword: true,
    });
    return;
  }
  next();
}

export function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({error: 'Oggolaansho la’aan.'});
    return;
  }
  if (req.user.must_change_password) {
    res.status(428).json({
      error: 'Beddel ereyga sirta ah ee ku meel gaarka ah marka hore.',
      mustChangePassword: true,
    });
    return;
  }
  if (req.user.role !== 'SUPER_ADMIN') {
    res.status(403).json({error: 'Ma lihid awoodda Maamulaha Sare (Super Admin) si aad hawshan u qabato.'});
    return;
  }
  next();
}

export function requireModulePermission(module: AppModule, requireDelete = false) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({error: 'Oggolaansho la’aan.'});
      return;
    }
    if (req.user.must_change_password) {
      res.status(428).json({
        error: 'Beddel ereyga sirta ah ee ku meel gaarka ah marka hore.',
        mustChangePassword: true,
      });
      return;
    }
    if (req.user.role === 'SUPER_ADMIN') {
      next();
      return;
    }
    if (!req.user.permissions.includes(module)) {
      res.status(403).json({error: `Ma lihid oggolaansho aad ku gasho qaybta ${module}.`});
      return;
    }
    if (requireDelete && !req.user.can_delete_records) {
      res.status(403).json({error: 'Ma lihid awood aad ku tirtirto diiwaannada rasmiga ah.'});
      return;
    }
    next();
  };
}

/**
 * Validates image buffer using magic bytes (blocks SVG, HTML, polyglots, or spoofed MIME types).
 */
export function detectValidatedImageType(buffer: Buffer): {ext: 'png' | 'jpg' | 'webp'; mime: string} | null {
  if (!buffer || buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return {ext: 'png', mime: 'image/png'};
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return {ext: 'jpg', mime: 'image/jpeg'};
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return {ext: 'webp', mime: 'image/webp'};
  }

  return null;
}

export function validatePasswordAgainstPolicy(password: string): string | null {
  const settings = getSettingsMap();
  const minLen = Math.max(6, parseInt(settings.min_password_length || '8', 10) || 8);
  const requireStrong = settings.require_strong_password === '1';

  if (password.length < minLen) {
    return `Ereyga sirta ahi waa inuu ka koobnaadaa ugu yaraan ${minLen} xaraf.`;
  }
  if (requireStrong) {
    if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
      return 'Ereyga sirta ahi waa inuu lahaadaa xaraf weyn, xaraf yar, iyo tiro.';
    }
  }
  return null;
}
