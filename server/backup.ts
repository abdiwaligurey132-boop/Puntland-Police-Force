import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {BACKUPS_DIR, db, getSettingsMap} from './db.ts';
import {createNotification, recordAuditLog} from './security.ts';

const BACKUP_TABLES = [
  'system_settings',
  'logos',
  'homepage_images',
  'users',
  'stations',
  'officers',
  'officer_history',
  'criminals',
  'cases',
  'case_attachments',
  'case_history',
  'evidence',
  'inter_station_requests',
  'inter_station_responses',
  'inter_station_attachments',
  'notifications',
  'notification_reads',
  'audit_logs',
] as const;

export interface BackupRecord {
  id: string;
  filename: string;
  backup_type: string;
  file_size: number;
  status: string;
  created_by: string;
  created_at: string;
}

export async function createDatabaseBackup(
  backupType: 'manual' | 'auto',
  createdBy: string
): Promise<BackupRecord> {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const id = `bkp-${crypto.randomUUID().slice(0, 8)}`;
  const filename = `ppcms-${backupType}-${stamp}.db`;
  const targetPath = path.resolve(BACKUPS_DIR, filename);

  if (!targetPath.startsWith(BACKUPS_DIR + path.sep)) {
    throw new Error('Invalid backup path');
  }

  await db.backup(targetPath);
  const stats = fs.statSync(targetPath);
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO backups (id, filename, backup_type, file_size, status, created_by, created_at)
     VALUES (?, ?, ?, ?, 'Completed', ?, ?)`
  ).run(id, filename, backupType, stats.size, createdBy, now);

  // Retain at most 30 automatic backups to preserve storage cleanly
  if (backupType === 'auto') {
    const oldAuto = db
      .prepare("SELECT id, filename FROM backups WHERE backup_type = 'auto' ORDER BY created_at DESC LIMIT -1 OFFSET 30")
      .all() as Array<{id: string; filename: string}>;
    for (const row of oldAuto) {
      const p = path.resolve(BACKUPS_DIR, row.filename);
      if (p.startsWith(BACKUPS_DIR + path.sep) && fs.existsSync(p)) {
        fs.unlinkSync(p);
      }
      db.prepare('DELETE FROM backups WHERE id = ?').run(row.id);
    }
  }

  return {
    id,
    filename,
    backup_type: backupType,
    file_size: stats.size,
    status: 'Completed',
    created_by: createdBy,
    created_at: now,
  };
}

export async function restoreDatabaseFromFile(backupPath: string, actorUsername: string): Promise<void> {
  if (!fs.existsSync(backupPath)) {
    throw new Error('Faylka kaydka (backup) lama helin.');
  }

  // Verify SQLite magic header
  const fd = fs.openSync(backupPath, 'r');
  const headerBuf = Buffer.alloc(16);
  fs.readSync(fd, headerBuf, 0, 16, 0);
  fs.closeSync(fd);
  if (headerBuf.subarray(0, 15).toString('ascii') !== 'SQLite format 3') {
    throw new Error('Faylku ma aha kayd SQLite oo sax ah (.db).');
  }

  // Validate backup integrity & confirm SUPER_ADMIN exists before touching live data
  const checkDb = new Database(backupPath, {readonly: true});
  try {
    const tables = checkDb
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as Array<{name: string}>;
    const tableSet = new Set(tables.map((t) => t.name));
    if (!tableSet.has('users') || !tableSet.has('stations') || !tableSet.has('criminals') || !tableSet.has('cases')) {
      throw new Error('Kaydkan kama muuqdaan miisaska aasaasiga ah ee nidaamka PPCMS.');
    }
    const adminCheck = checkDb
      .prepare("SELECT COUNT(*) as count FROM users WHERE role = 'SUPER_ADMIN'")
      .get() as {count: number};
    if (adminCheck.count !== 1) {
      throw new Error('Kaydku waa inuu lahaadaa hal akoon oo SUPER_ADMIN ah.');
    }
  } finally {
    checkDb.close();
  }

  // Take a pre-restore safety snapshot first
  await createDatabaseBackup('manual', `${actorUsername} (Pre-Restore Safety)`);

  // Attach and atomically restore all application tables
  db.pragma('foreign_keys = OFF');
  try {
    const escapedPath = backupPath.replace(/'/g, "''");
    db.exec(`ATTACH DATABASE '${escapedPath}' AS restore_src`);
    try {
      const existingSrcTables = new Set(
        (
          db
            .prepare("SELECT name FROM restore_src.sqlite_master WHERE type='table'")
            .all() as Array<{name: string}>
        ).map((r) => r.name)
      );

      db.exec('BEGIN IMMEDIATE');
      try {
        for (const table of BACKUP_TABLES) {
          if (!existingSrcTables.has(table)) continue;

          if (table === 'users') {
            // Read source users and handle SUPER_ADMIN safely with trigger protection
            const srcCols = (
              db.prepare(`PRAGMA restore_src.table_info(${table})`).all() as Array<{name: string}>
            ).map((c) => c.name);
            const dstCols = (
              db.prepare(`PRAGMA main.table_info(${table})`).all() as Array<{name: string}>
            ).map((c) => c.name);
            const commonCols = dstCols.filter((c) => srcCols.includes(c));
            const colList = commonCols.join(', ');
            db.exec(`DELETE FROM main.users WHERE role != 'SUPER_ADMIN'`);
            db.exec(`INSERT INTO main.users (${colList}) SELECT ${colList} FROM restore_src.users WHERE role != 'SUPER_ADMIN'`);
            // Update SUPER_ADMIN metadata safely
            const srcAdmin = db.prepare("SELECT * FROM restore_src.users WHERE role = 'SUPER_ADMIN' LIMIT 1").get() as Record<string, unknown> | undefined;
            if (srcAdmin) {
              db.prepare(
                `UPDATE main.users SET username = ?, password_hash = ?, full_name = ?, station = ?, department = ?, badge_number = ?, updated_at = ? WHERE role = 'SUPER_ADMIN'`
              ).run(
                srcAdmin.username,
                srcAdmin.password_hash,
                srcAdmin.full_name,
                srcAdmin.station,
                srcAdmin.department,
                srcAdmin.badge_number,
                new Date().toISOString()
              );
            }
            continue;
          }

          const srcCols = (
            db.prepare(`PRAGMA restore_src.table_info(${table})`).all() as Array<{name: string}>
          ).map((c) => c.name);
          const dstCols = (
            db.prepare(`PRAGMA main.table_info(${table})`).all() as Array<{name: string}>
          ).map((c) => c.name);
          const commonCols = dstCols.filter((c) => srcCols.includes(c));
          if (commonCols.length === 0) continue;

          const colList = commonCols.join(', ');
          db.exec(`DELETE FROM main.${table}`);
          db.exec(`INSERT INTO main.${table} (${colList}) SELECT ${colList} FROM restore_src.${table}`);
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    } finally {
      db.exec('DETACH DATABASE restore_src');
    }
  } finally {
    db.pragma('foreign_keys = ON');
  }

  recordAuditLog({
    username: actorUsername,
    userRole: 'SUPER_ADMIN',
    action: 'RESTORE_BACKUP',
    module: 'backup',
    details: `Xogta nidaamka waxaa dib loogu soo celiyay kaydka: ${path.basename(backupPath)}.`,
  });

  createNotification({
    targetRole: 'SUPER_ADMIN',
    type: 'SYSTEM_RESTORE',
    title: 'Xogta Nidaamka Waa La Soo Celiyay',
    message: `Maamulaha Sare (${actorUsername}) wuxuu soo celiyay kaydka xogta rasmiga ah.`,
    relatedModule: 'admin_settings',
    createdBy: actorUsername,
  });
}

let backupSchedulerTimer: ReturnType<typeof setInterval> | null = null;

export function startBackupScheduler(): void {
  if (backupSchedulerTimer) {
    clearInterval(backupSchedulerTimer);
  }

  const checkAndRun = async () => {
    try {
      const settings = getSettingsMap();
      if (settings.auto_backup_enabled !== '1') return;
      const intervalHours = Math.max(1, Math.min(168, parseInt(settings.auto_backup_interval_hours || '24', 10) || 24));
      const latest = db
        .prepare("SELECT created_at FROM backups WHERE backup_type = 'auto' ORDER BY created_at DESC LIMIT 1")
        .get() as {created_at: string} | undefined;

      const due =
        !latest ||
        Date.now() - new Date(latest.created_at).getTime() >= intervalHours * 60 * 60 * 1000;
      if (due) {
        await createDatabaseBackup('auto', 'System Auto-Scheduler');
      }
    } catch (err) {
      console.error('Auto backup error:', err);
    }
  };

  // Run initial check 10s after boot, then check every 15 minutes
  setTimeout(() => {
    void checkAndRun();
  }, 10_000);

  backupSchedulerTimer = setInterval(() => {
    void checkAndRun();
  }, 15 * 60 * 1000);
}
