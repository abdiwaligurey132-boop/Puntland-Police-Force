import type {Express, Response} from 'express';
import multer from 'multer';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {BACKUPS_DIR, db, getSettingsMap, UPLOAD_DOCS_DIR} from './db.ts';
import {
  createNotification,
  detectValidatedDocumentType,
  getClientIp,
  recordAuditLog,
  requireAuth,
  requireModulePermission,
  requireSuperAdmin,
  sanitizeText,
  type AuthedRequest,
} from './security.ts';
import {createDatabaseBackup, restoreDatabaseFromFile} from './backup.ts';

const uploadDocMulter = multer({
  storage: multer.memoryStorage(),
  limits: {fileSize: 10 * 1024 * 1024}, // 10MB max per supporting document
});

const uploadRestoreMulter = multer({
  storage: multer.memoryStorage(),
  limits: {fileSize: 50 * 1024 * 1024}, // 50MB max SQLite restore file
});

function saveValidatedDocument(
  buffer: Buffer,
  originalName: string,
  prefix: string
): {storedName: string; mimeType: string; fileSize: number; cleanOriginalName: string} {
  const detected = detectValidatedDocumentType(buffer);
  if (!detected) {
    throw new Error('INVALID_DOC_FORMAT');
  }
  const storedName = `${prefix}_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${detected.ext}`;
  const targetPath = path.resolve(UPLOAD_DOCS_DIR, storedName);
  if (!targetPath.startsWith(UPLOAD_DOCS_DIR + path.sep)) {
    throw new Error('PATH_TRAVERSAL_BLOCKED');
  }
  fs.writeFileSync(targetPath, buffer);
  const cleanOriginalName = sanitizeText(originalName, 140) || storedName;
  return {
    storedName,
    mimeType: detected.mime,
    fileSize: buffer.length,
    cleanOriginalName,
  };
}

export function registerExtendedRoutes(app: Express): void {
  // ============================================================================
  // CASE DETAILS, ATTACHMENTS & HISTORY
  // ============================================================================
  app.get('/api/cases/:id/details', requireAuth, requireModulePermission('cases', 'view'), (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const id = sanitizeText(req.params.id, 60);
    const item = db.prepare('SELECT * FROM cases WHERE id = ?').get(id) as Record<string, unknown> | undefined;
    if (!item) {
      res.status(404).json({error: 'Kiiska lama helin.'});
      return;
    }

    const isRestricted =
      Number(item.is_confidential) === 1 &&
      user.role !== 'SUPER_ADMIN' &&
      !user.action_permissions.manage &&
      item.station_name !== user.station;

    if (isRestricted) {
      res.status(403).json({error: 'Kiiskan waa qarsoodi. Saldhiggaaga looma oggola inuu arko faahfaahinta qarsoodiga ah.'});
      return;
    }

    const attachments = db
      .prepare('SELECT id, case_id, file_name, mime_type, file_size, uploaded_by, created_at FROM case_attachments WHERE case_id = ? ORDER BY created_at DESC')
      .all(id);
    const history = db
      .prepare('SELECT * FROM case_history WHERE case_id = ? ORDER BY created_at DESC')
      .all(id);

    res.json({item, attachments, history});
  });

  app.post(
    '/api/cases/:id/attachments',
    requireAuth,
    requireModulePermission('cases', 'edit'),
    uploadDocMulter.single('file'),
    (req: AuthedRequest, res: Response) => {
      const user = req.user!;
      const id = sanitizeText(req.params.id, 60);
      const existing = db.prepare('SELECT * FROM cases WHERE id = ?').get(id) as Record<string, string> | undefined;
      if (!existing) {
        res.status(404).json({error: 'Kiiska lama helin.'});
        return;
      }
      if (!req.file) {
        res.status(400).json({error: 'Fadlan soo xul faylka (PDF, PNG, JPG, ama WEBP, ugu badnaan 10MB).'});
        return;
      }

      try {
        const saved = saveValidatedDocument(req.file.buffer, req.file.originalname, 'casedoc');
        const attId = `att-${crypto.randomUUID().slice(0, 8)}`;
        const now = new Date().toISOString();

        db.prepare(
          `INSERT INTO case_attachments (id, case_id, file_name, file_path, mime_type, file_size, uploaded_by, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(attId, id, saved.cleanOriginalName, saved.storedName, saved.mimeType, saved.fileSize, user.full_name, now);

        db.prepare(
          `INSERT INTO case_history (id, case_id, action, old_status, new_status, note, actor_id, actor_name, station_name, created_at)
           VALUES (?, ?, 'ATTACH_DOCUMENT', ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          `ch-${crypto.randomUUID().slice(0, 8)}`,
          id,
          existing.status,
          existing.status,
          `Dukumeenti taageero ah ayaa lagu daray: ${saved.cleanOriginalName}`,
          user.id,
          user.full_name,
          user.station,
          now
        );

        recordAuditLog({
          userId: user.id,
          username: user.username,
          userRole: user.role,
          action: 'UPLOAD_CASE_ATTACHMENT',
          module: 'cases',
          targetId: attId,
          station: user.station,
          details: `Dukumeenti (${saved.cleanOriginalName}) ayaa lagu daray kiiska ${existing.case_number}.`,
          ipAddress: getClientIp(req),
        });

        res.status(201).json({
          attachment: db
            .prepare('SELECT id, case_id, file_name, mime_type, file_size, uploaded_by, created_at FROM case_attachments WHERE id = ?')
            .get(attId),
        });
      } catch {
        res.status(400).json({error: 'Nooca faylka lama oggola. Soo geli PDF, PNG, JPG, ama WEBP oo keliya.'});
      }
    }
  );

  app.post('/api/cases/:id/history', requireAuth, requireModulePermission('cases', 'edit'), (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const id = sanitizeText(req.params.id, 60);
    const note = sanitizeText(req.body?.note, 800);
    if (!note) {
      res.status(400).json({error: 'Fadlan qor faahfaahinta horumarka kiiska.'});
      return;
    }
    const existing = db.prepare('SELECT * FROM cases WHERE id = ?').get(id) as Record<string, string> | undefined;
    if (!existing) {
      res.status(404).json({error: 'Kiiska lama helin.'});
      return;
    }

    const histId = `ch-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO case_history (id, case_id, action, old_status, new_status, note, actor_id, actor_name, station_name, created_at)
       VALUES (?, ?, 'INVESTIGATION_NOTE', ?, ?, ?, ?, ?, ?, ?)`
    ).run(histId, id, existing.status, existing.status, note, user.id, user.full_name, user.station, now);

    db.prepare('UPDATE cases SET updated_at = ? WHERE id = ?').run(now, id);

    recordAuditLog({
      userId: user.id,
      username: user.username,
      userRole: user.role,
      action: 'ADD_CASE_NOTE',
      module: 'cases',
      targetId: id,
      station: user.station,
      details: `Qoraal cusub ayaa lagu daray taariikhda kiiska ${existing.case_number}.`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({item: db.prepare('SELECT * FROM case_history WHERE id = ?').get(histId)});
  });

  // ============================================================================
  // OFFICER HISTORY
  // ============================================================================
  app.get('/api/officers/:id/history', requireAuth, requireModulePermission('officers', 'view'), (req: AuthedRequest, res: Response) => {
    const id = sanitizeText(req.params.id, 60);
    const history = db.prepare('SELECT * FROM officer_history WHERE officer_id = ? ORDER BY created_at DESC').all(id);
    res.json({history});
  });

  app.post('/api/officers/:id/history', requireAuth, requireModulePermission('officers', 'edit'), (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const id = sanitizeText(req.params.id, 60);
    const action = sanitizeText(req.body?.action, 100) || 'SERVICE_NOTE';
    const details = sanitizeText(req.body?.details, 500);
    if (!details) {
      res.status(400).json({error: 'Fadlan geli faahfaahinta taariikhda sarkaalka.'});
      return;
    }
    const existing = db.prepare('SELECT id, full_name, badge_number FROM officers WHERE id = ?').get(id) as
      | {id: string; full_name: string; badge_number: string}
      | undefined;
    if (!existing) {
      res.status(404).json({error: 'Sarkaalka lama helin.'});
      return;
    }

    const histId = `oh-${crypto.randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO officer_history (id, officer_id, action, details, actor_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(histId, id, action, details, user.full_name, now);

    recordAuditLog({
      userId: user.id,
      username: user.username,
      userRole: user.role,
      action: 'ADD_OFFICER_HISTORY',
      module: 'officers',
      targetId: id,
      station: user.station,
      details: `Taariikh shaqo ayaa loogu daray sarkaalka ${existing.full_name} (${existing.badge_number}).`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({item: db.prepare('SELECT * FROM officer_history WHERE id = ?').get(histId)});
  });

  // ============================================================================
  // INTER-STATION COMMUNICATION & CASE SHARING
  // ============================================================================
  app.get('/api/communications/requests', requireAuth, requireModulePermission('communications', 'view'), (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const isSuperOrGlobal = user.role === 'SUPER_ADMIN' || user.action_permissions.manage;

    let requests = db
      .prepare('SELECT * FROM inter_station_requests ORDER BY updated_at DESC, created_at DESC')
      .all() as Array<Record<string, unknown>>;

    if (!isSuperOrGlobal) {
      requests = requests.filter(
        (r) => r.sending_station === user.station || r.receiving_station === user.station
      );
    }

    const allResponses = db
      .prepare('SELECT * FROM inter_station_responses ORDER BY created_at ASC')
      .all() as Array<Record<string, unknown>>;
    const allAttachments = db
      .prepare('SELECT id, request_id, response_id, file_name, mime_type, file_size, uploaded_by, created_at FROM inter_station_attachments ORDER BY created_at ASC')
      .all() as Array<Record<string, unknown>>;

    const enriched = requests.map((r) => {
      const canViewSharedContent =
        user.role === 'SUPER_ADMIN' ||
        r.receiving_station === user.station ||
        Number(r.approved_for_sharing) === 1;

      const responses = canViewSharedContent
        ? allResponses.filter((resp) => resp.request_id === r.id)
        : [];
      const attachments = allAttachments.filter((att) => {
        if (att.request_id !== r.id) return false;
        if (att.response_id && !canViewSharedContent) return false;
        return true;
      });

      return {
        ...r,
        approved_for_sharing: Number(r.approved_for_sharing) === 1,
        responses,
        attachments,
      };
    });

    res.json({items: enriched});
  });

  app.post(
    '/api/communications/requests',
    requireAuth,
    requireModulePermission('communications', 'create'),
    uploadDocMulter.array('files', 5),
    (req: AuthedRequest, res: Response) => {
      const user = req.user!;
      const receivingStation = sanitizeText(req.body?.receiving_station, 140);
      const sendingStation =
        user.role === 'SUPER_ADMIN'
          ? sanitizeText(req.body?.sending_station, 140) || user.station
          : user.station;
      const relatedCaseNumber = sanitizeText(req.body?.related_case_number, 60);
      const subject = sanitizeText(req.body?.subject, 200);
      const message = sanitizeText(req.body?.message, 2500);
      const priority = sanitizeText(req.body?.priority, 30) || 'Normal';
      const requestDate = sanitizeText(req.body?.request_date, 30) || new Date().toISOString().slice(0, 10);

      if (!receivingStation || !subject || !message) {
        res.status(400).json({error: 'Saldhigga loo dirayo, cinwaanka codsiga, iyo faahfaahinta fariinta waa waajib.'});
        return;
      }

      if (sendingStation === receivingStation) {
        res.status(400).json({error: 'Saldhigga diraya iyo saldhigga helaya isku mid ma noqon karaan.'});
        return;
      }

      const id = `comm-req-${crypto.randomUUID().slice(0, 8)}`;
      const refNum = `PL-COMM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const now = new Date().toISOString();

      const files = Array.isArray(req.files) ? req.files : [];
      const savedDocs: Array<ReturnType<typeof saveValidatedDocument>> = [];
      try {
        for (const f of files) {
          savedDocs.push(saveValidatedDocument(f.buffer, f.originalname, 'commreq'));
        }
      } catch {
        res.status(400).json({error: 'Mid ka mid ah lifaaqyada ma aha PDF ama sawir sax ah (PNG/JPG/WEBP).'});
        return;
      }

      const tx = db.transaction(() => {
        db.prepare(
          `INSERT INTO inter_station_requests (
            id, reference_number, sending_station, receiving_station, requesting_officer_id,
            requesting_officer_name, related_case_number, request_date, subject, message,
            priority, status, approved_for_sharing, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', 0, ?, ?)`
        ).run(
          id,
          refNum,
          sendingStation,
          receivingStation,
          user.id,
          user.full_name,
          relatedCaseNumber,
          requestDate,
          subject,
          message,
          priority,
          now,
          now
        );

        for (const doc of savedDocs) {
          db.prepare(
            `INSERT INTO inter_station_attachments (id, request_id, response_id, file_name, file_path, mime_type, file_size, uploaded_by, created_at)
             VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?)`
          ).run(
            `catt-${crypto.randomUUID().slice(0, 8)}`,
            id,
            doc.cleanOriginalName,
            doc.storedName,
            doc.mimeType,
            doc.fileSize,
            user.full_name,
            now
          );
        }
      });
      tx();

      recordAuditLog({
        userId: user.id,
        username: user.username,
        userRole: user.role,
        action: 'CREATE_INTER_STATION_REQUEST',
        module: 'communications',
        targetId: id,
        station: sendingStation,
        details: `Codsi rasmi ah (${refNum}) ayaa laga diray ${sendingStation} loona diray ${receivingStation}: ${subject}.`,
        ipAddress: getClientIp(req),
      });

      createNotification({
        targetStation: receivingStation,
        type: 'INTER_STATION_REQUEST',
        title: `Codsi Cusub: ${refNum}`,
        message: `${sendingStation} waxay soo dirtay codsi ku saabsan ${relatedCaseNumber || subject}.`,
        relatedId: id,
        relatedModule: 'communications',
        createdBy: user.full_name,
      });

      createNotification({
        targetRole: 'SUPER_ADMIN',
        type: 'INTER_STATION_REQUEST',
        title: `Xiriir Saldhigyo: ${refNum}`,
        message: `${sendingStation} → ${receivingStation}: ${subject}`,
        relatedId: id,
        relatedModule: 'communications',
        createdBy: user.full_name,
      });

      res.status(201).json({id, reference_number: refNum});
    }
  );

  app.put(
    '/api/communications/requests/:id/status',
    requireAuth,
    requireModulePermission('communications', 'edit'),
    (req: AuthedRequest, res: Response) => {
      const user = req.user!;
      const id = sanitizeText(req.params.id, 60);
      const nextStatus = sanitizeText(req.body?.status, 40);
      const allowedStatuses = ['Pending', 'Received', 'Under Review', 'Replied', 'Rejected', 'Closed'];
      if (!allowedStatuses.includes(nextStatus)) {
        res.status(400).json({error: 'Xaaladda la doortay ma saxna.'});
        return;
      }

      const existing = db.prepare('SELECT * FROM inter_station_requests WHERE id = ?').get(id) as
        | Record<string, string>
        | undefined;
      if (!existing) {
        res.status(404).json({error: 'Codsiga lama helin.'});
        return;
      }

      const isAuthorizedStation =
        user.role === 'SUPER_ADMIN' ||
        user.station === existing.receiving_station ||
        (nextStatus === 'Closed' && user.station === existing.sending_station);
      if (!isAuthorizedStation) {
        res.status(403).json({error: 'Saldhiggaaga looma oggola inuu beddelo xaaladda codsigan.'});
        return;
      }

      const now = new Date().toISOString();
      db.prepare('UPDATE inter_station_requests SET status = ?, updated_at = ? WHERE id = ?').run(nextStatus, now, id);

      recordAuditLog({
        userId: user.id,
        username: user.username,
        userRole: user.role,
        action: 'UPDATE_INTER_STATION_STATUS',
        module: 'communications',
        targetId: id,
        station: user.station,
        details: `Xaaladda codsiga ${existing.reference_number} waxaa loo beddelay ${nextStatus}.`,
        ipAddress: getClientIp(req),
      });

      createNotification({
        targetStation: existing.sending_station,
        type: 'INTER_STATION_STATUS',
        title: `Cusboonaysiin Codsi: ${existing.reference_number}`,
        message: `Saldhigga ${existing.receiving_station} wuxuu xaaladda codsiga u beddelay: ${nextStatus}.`,
        relatedId: id,
        relatedModule: 'communications',
        createdBy: user.full_name,
      });

      res.json({ok: true, status: nextStatus});
    }
  );

  app.post(
    '/api/communications/requests/:id/approve-sharing',
    requireAuth,
    requireModulePermission('communications', 'approve'),
    (req: AuthedRequest, res: Response) => {
      const user = req.user!;
      const id = sanitizeText(req.params.id, 60);
      const existing = db.prepare('SELECT * FROM inter_station_requests WHERE id = ?').get(id) as
        | Record<string, string>
        | undefined;
      if (!existing) {
        res.status(404).json({error: 'Codsiga lama helin.'});
        return;
      }

      if (user.role !== 'SUPER_ADMIN' && user.station !== existing.receiving_station) {
        res.status(403).json({error: 'Kaliya saldhigga helay codsiga ama Maamulaha Sare ayaa ansixin kara wadaagga xogta.'});
        return;
      }

      const now = new Date().toISOString();
      db.prepare(
        `UPDATE inter_station_requests
         SET approved_for_sharing = 1, approved_by = ?, approved_at = ?,
             status = CASE WHEN status = 'Pending' THEN 'Under Review' ELSE status END,
             updated_at = ?
         WHERE id = ?`
      ).run(user.full_name, now, now, id);

      recordAuditLog({
        userId: user.id,
        username: user.username,
        userRole: user.role,
        action: 'APPROVE_INTER_STATION_SHARING',
        module: 'communications',
        targetId: id,
        station: user.station,
        details: `Wadaagga xogta codsiga ${existing.reference_number} waa la ansixiyay.`,
        ipAddress: getClientIp(req),
      });

      createNotification({
        targetStation: existing.sending_station,
        type: 'INTER_STATION_APPROVED',
        title: `Wadaagga Xogta Waa La Ansixiyay: ${existing.reference_number}`,
        message: `${existing.receiving_station} waxay oggolaatay wadaagga xogta kiiska ${existing.related_case_number || existing.subject}.`,
        relatedId: id,
        relatedModule: 'communications',
        createdBy: user.full_name,
      });

      res.json({ok: true});
    }
  );

  app.post(
    '/api/communications/requests/:id/respond',
    requireAuth,
    requireModulePermission('communications', 'create'),
    uploadDocMulter.array('files', 5),
    (req: AuthedRequest, res: Response) => {
      const user = req.user!;
      const id = sanitizeText(req.params.id, 60);
      const existing = db.prepare('SELECT * FROM inter_station_requests WHERE id = ?').get(id) as
        | Record<string, unknown>
        | undefined;
      if (!existing) {
        res.status(404).json({error: 'Codsiga lama helin.'});
        return;
      }

      if (user.role !== 'SUPER_ADMIN' && user.station !== existing.receiving_station) {
        res.status(403).json({error: 'Kaliya saldhigga codsiga loo diray ama Maamulaha Sare ayaa jawaab ka bixin kara.'});
        return;
      }

      const message = sanitizeText(req.body?.message, 3000);
      const caseStatus = sanitizeText(req.body?.case_status, 60);
      const signature =
        sanitizeText(req.body?.authorized_signature, 180) ||
        `${user.full_name} — ${user.station}`;
      const responseDate = sanitizeText(req.body?.response_date, 30) || new Date().toISOString().slice(0, 10);
      const approveSharingOnReply = req.body?.approve_sharing === 'true' || req.body?.approve_sharing === '1';

      if (!message) {
        res.status(400).json({error: 'Fadlan qor jawaabta rasmiga ah.'});
        return;
      }

      if (approveSharingOnReply && user.role !== 'SUPER_ADMIN' && !user.action_permissions.approve) {
        res.status(403).json({error: 'Ma lihid awoodda ansixinta wadaagga xogta (Approve permission).'});
        return;
      }

      const files = Array.isArray(req.files) ? req.files : [];
      const savedDocs: Array<ReturnType<typeof saveValidatedDocument>> = [];
      try {
        for (const f of files) {
          savedDocs.push(saveValidatedDocument(f.buffer, f.originalname, 'commres'));
        }
      } catch {
        res.status(400).json({error: 'Mid ka mid ah lifaaqyada ma aha PDF ama sawir sax ah.'});
        return;
      }

      const settings = getSettingsMap();
      const activeLogo = db
        .prepare('SELECT file_path FROM logos WHERE id = ?')
        .get(settings.active_logo_id || '') as {file_path: string} | undefined;

      const respId = `comm-res-${crypto.randomUUID().slice(0, 8)}`;
      const respRef = `PL-RESP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
      const now = new Date().toISOString();

      const tx = db.transaction(() => {
        db.prepare(
          `INSERT INTO inter_station_responses (
            id, request_id, reference_number, related_case_number, responding_station,
            responding_officer_id, responding_officer_name, response_date, message,
            case_status, authorized_signature, station_logo_path, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(
          respId,
          id,
          respRef,
          String(existing.related_case_number || ''),
          String(existing.receiving_station),
          user.id,
          user.full_name,
          responseDate,
          message,
          caseStatus,
          signature,
          activeLogo?.file_path || '',
          now
        );

        for (const doc of savedDocs) {
          db.prepare(
            `INSERT INTO inter_station_attachments (id, request_id, response_id, file_name, file_path, mime_type, file_size, uploaded_by, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            `catt-${crypto.randomUUID().slice(0, 8)}`,
            id,
            respId,
            doc.cleanOriginalName,
            doc.storedName,
            doc.mimeType,
            doc.fileSize,
            user.full_name,
            now
          );
        }

        const nextApprove = Number(existing.approved_for_sharing) === 1 || approveSharingOnReply ? 1 : 0;
        db.prepare(
          `UPDATE inter_station_requests
           SET status = 'Replied',
               approved_for_sharing = ?,
               approved_by = CASE WHEN ? = 1 AND (approved_by IS NULL OR approved_by = '') THEN ? ELSE approved_by END,
               approved_at = CASE WHEN ? = 1 AND approved_at IS NULL THEN ? ELSE approved_at END,
               updated_at = ?
           WHERE id = ?`
        ).run(nextApprove, nextApprove, user.full_name, nextApprove, now, now, id);
      });
      tx();

      recordAuditLog({
        userId: user.id,
        username: user.username,
        userRole: user.role,
        action: 'RESPOND_INTER_STATION_REQUEST',
        module: 'communications',
        targetId: respId,
        station: user.station,
        details: `Jawaab rasmi ah (${respRef}) ayaa looga diray ${String(existing.receiving_station)} codsiga ${String(existing.reference_number)}.`,
        ipAddress: getClientIp(req),
      });

      createNotification({
        targetStation: String(existing.sending_station),
        type: 'INTER_STATION_REPLY',
        title: `Jawaab Rasmi ah: ${String(existing.reference_number)}`,
        message: `${String(existing.receiving_station)} waxay soo dirtay jawaabta ${respRef}.`,
        relatedId: id,
        relatedModule: 'communications',
        createdBy: user.full_name,
      });

      res.status(201).json({id: respId, reference_number: respRef});
    }
  );

  // ============================================================================
  // AUTHORIZED DOCUMENT DOWNLOAD (CASE & INTER-STATION ATTACHMENTS)
  // ============================================================================
  app.get('/api/media/documents/:id', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const attId = sanitizeText(req.params.id, 60);

    if (user.role !== 'SUPER_ADMIN' && !user.action_permissions.download) {
      res.status(403).json({error: 'Ma lihid awoodda soo dejinta dukumeentiyada (Download permission).'});
      return;
    }

    const caseAtt = db.prepare('SELECT * FROM case_attachments WHERE id = ?').get(attId) as
      | Record<string, string>
      | undefined;

    if (caseAtt) {
      if (user.role !== 'SUPER_ADMIN' && !user.permissions.includes('cases')) {
        res.status(403).json({error: 'Oggolaansho la’aan.'});
        return;
      }
      const parentCase = db.prepare('SELECT case_number, station_name, is_confidential FROM cases WHERE id = ?').get(caseAtt.case_id) as
        | {case_number: string; station_name: string; is_confidential: number}
        | undefined;
      if (
        parentCase &&
        parentCase.is_confidential === 1 &&
        user.role !== 'SUPER_ADMIN' &&
        !user.action_permissions.manage &&
        parentCase.station_name !== user.station
      ) {
        res.status(403).json({error: 'Dukumeentigan waa qarsoodi.'});
        return;
      }

      const resolved = path.resolve(UPLOAD_DOCS_DIR, path.basename(caseAtt.file_path));
      if (!resolved.startsWith(UPLOAD_DOCS_DIR + path.sep) || !fs.existsSync(resolved)) {
        res.status(404).json({error: 'Faylka lama helin.'});
        return;
      }

      recordAuditLog({
        userId: user.id,
        username: user.username,
        userRole: user.role,
        action: 'DOWNLOAD_CASE_DOCUMENT',
        module: 'cases',
        targetId: attId,
        station: user.station,
        details: `Dukumeenti la soo dejiyay: ${caseAtt.file_name} (Kiis ${parentCase?.case_number || ''}).`,
        ipAddress: getClientIp(req),
      });

      res.setHeader('Content-Type', caseAtt.mime_type || 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="${caseAtt.file_name.replace(/"/g, '')}"`);
      res.sendFile(resolved);
      return;
    }

    const commAtt = db.prepare('SELECT * FROM inter_station_attachments WHERE id = ?').get(attId) as
      | Record<string, string | null>
      | undefined;
    if (commAtt) {
      if (user.role !== 'SUPER_ADMIN' && !user.permissions.includes('communications')) {
        res.status(403).json({error: 'Oggolaansho la’aan.'});
        return;
      }
      const parentReq = db
        .prepare('SELECT reference_number, sending_station, receiving_station, approved_for_sharing FROM inter_station_requests WHERE id = ?')
        .get(commAtt.request_id) as
        | {reference_number: string; sending_station: string; receiving_station: string; approved_for_sharing: number}
        | undefined;

      if (parentReq && user.role !== 'SUPER_ADMIN' && !user.action_permissions.manage) {
        const isParty = parentReq.sending_station === user.station || parentReq.receiving_station === user.station;
        if (!isParty) {
          res.status(403).json({error: 'Saldhiggaaga looma oggola dukumeentigan.'});
          return;
        }
        if (commAtt.response_id && parentReq.approved_for_sharing !== 1 && user.station !== parentReq.receiving_station) {
          res.status(403).json({error: 'Wadaagga jawaabtan weli lama ansixin.'});
          return;
        }
      }

      const stored = String(commAtt.file_path || '');
      const resolved = path.resolve(UPLOAD_DOCS_DIR, path.basename(stored));
      if (!resolved.startsWith(UPLOAD_DOCS_DIR + path.sep) || !fs.existsSync(resolved)) {
        res.status(404).json({error: 'Faylka lama helin.'});
        return;
      }

      recordAuditLog({
        userId: user.id,
        username: user.username,
        userRole: user.role,
        action: 'DOWNLOAD_COMMUNICATION_DOCUMENT',
        module: 'communications',
        targetId: attId,
        station: user.station,
        details: `Lifaaq xiriir saldhigyo la soo dejiyay: ${commAtt.file_name} (${parentReq?.reference_number || ''}).`,
        ipAddress: getClientIp(req),
      });

      res.setHeader('Content-Type', String(commAtt.mime_type || 'application/octet-stream'));
      res.setHeader('Content-Disposition', `attachment; filename="${String(commAtt.file_name || 'document').replace(/"/g, '')}"`);
      res.sendFile(resolved);
      return;
    }

    res.status(404).json({error: 'Dukumeentiga lama helin.'});
  });

  // ============================================================================
  // PDF / EXCEL EXPORT AUDIT LOGGER
  // ============================================================================
  app.post('/api/audit/export', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    if (user.role !== 'SUPER_ADMIN' && !user.action_permissions.export_pdf) {
      res.status(403).json({error: 'Ma lihid awoodda soo saarista PDF ama Excel.'});
      return;
    }
    const mod = sanitizeText(req.body?.module, 40) || 'reports';
    const targetId = sanitizeText(req.body?.targetId, 80) || null;
    const format = sanitizeText(req.body?.format, 20) || 'PDF';
    const title = sanitizeText(req.body?.title, 180) || 'Official Document';

    recordAuditLog({
      userId: user.id,
      username: user.username,
      userRole: user.role,
      action: `EXPORT_${format.toUpperCase()}`,
      module: mod,
      targetId,
      station: user.station,
      details: `${format.toUpperCase()} ayaa la soo saaray: ${title}.`,
      ipAddress: getClientIp(req),
    });
    res.json({ok: true});
  });

  // ============================================================================
  // GLOBAL SEARCH & ADVANCED FILTER SYSTEM (RBAC SCOPED)
  // ============================================================================
  app.get('/api/search', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const perms = new Set(user.permissions);
    const isSuper = user.role === 'SUPER_ADMIN';
    const isGlobal = isSuper || user.action_permissions.manage;

    const q = sanitizeText(req.query.q, 120).toLowerCase();
    const region = sanitizeText(req.query.region, 80).toLowerCase();
    const station = sanitizeText(req.query.station, 140).toLowerCase();
    const status = sanitizeText(req.query.status, 60).toLowerCase();
    const category = sanitizeText(req.query.category, 100).toLowerCase();
    const dateFrom = sanitizeText(req.query.dateFrom, 20);
    const dateTo = sanitizeText(req.query.dateTo, 20);

    const matchesCommon = (fields: Array<string | null | undefined>, recRegion?: string, recStation?: string, recStatus?: string, recDate?: string) => {
      if (region && (recRegion || '').toLowerCase() !== region) return false;
      if (station && !(recStation || '').toLowerCase().includes(station)) return false;
      if (status && (recStatus || '').toLowerCase() !== status) return false;
      if (dateFrom && recDate && recDate < dateFrom) return false;
      if (dateTo && recDate && recDate > dateTo) return false;
      if (!q) return true;
      return fields.some((f) => (f || '').toLowerCase().includes(q));
    };

    const criminals =
      isSuper || perms.has('criminals')
        ? (db.prepare('SELECT * FROM criminals ORDER BY updated_at DESC').all() as Array<Record<string, unknown>>).filter(
            (r) =>
              (Number(r.is_confidential) !== 1 || isGlobal || r.station_name === user.station) &&
              (!category || String(r.offense_category || '').toLowerCase().includes(category)) &&
              matchesCommon(
                [String(r.full_name), String(r.record_number), String(r.case_number), String(r.offense_category), String(r.station_name)],
                String(r.region || ''),
                String(r.station_name || ''),
                String(r.status || ''),
                String(r.registration_date || '')
              )
          )
        : [];

    const officers =
      isSuper || perms.has('officers')
        ? (db.prepare('SELECT * FROM officers ORDER BY created_at DESC').all() as Array<Record<string, unknown>>).filter(
            (o) =>
              (!category || String(o.department || '').toLowerCase().includes(category) || String(o.rank || '').toLowerCase().includes(category)) &&
              matchesCommon(
                [String(o.full_name), String(o.badge_number), String(o.rank), String(o.department), String(o.station_name)],
                String(o.region || ''),
                String(o.station_name || ''),
                String(o.status || ''),
                String(o.registration_date || '')
              )
          )
        : [];

    const cases =
      isSuper || perms.has('cases')
        ? (db.prepare('SELECT * FROM cases ORDER BY updated_at DESC').all() as Array<Record<string, unknown>>).filter(
            (c) =>
              (Number(c.is_confidential) !== 1 || isGlobal || c.station_name === user.station) &&
              (!category || String(c.crime_type || '').toLowerCase().includes(category)) &&
              matchesCommon(
                [String(c.case_number), String(c.title), String(c.crime_type), String(c.lead_officer), String(c.suspect_name), String(c.station_name)],
                String(c.region || ''),
                String(c.station_name || ''),
                String(c.status || ''),
                String(c.incident_date || '')
              )
          )
        : [];

    const stations =
      isSuper || perms.has('stations')
        ? (db.prepare('SELECT * FROM stations ORDER BY name ASC').all() as Array<Record<string, unknown>>).filter(
            (s) =>
              matchesCommon(
                [String(s.code), String(s.name), String(s.region), String(s.district), String(s.commander)],
                String(s.region || ''),
                String(s.name || ''),
                String(s.status || '')
              )
          )
        : [];

    const communications =
      isSuper || perms.has('communications')
        ? (db.prepare('SELECT * FROM inter_station_requests ORDER BY updated_at DESC').all() as Array<Record<string, unknown>>).filter(
            (r) =>
              (isGlobal || r.sending_station === user.station || r.receiving_station === user.station) &&
              matchesCommon(
                [String(r.reference_number), String(r.subject), String(r.related_case_number), String(r.sending_station), String(r.receiving_station), String(r.requesting_officer_name)],
                '',
                `${String(r.sending_station)} ${String(r.receiving_station)}`,
                String(r.status || ''),
                String(r.request_date || '')
              )
          )
        : [];

    res.json({criminals, officers, cases, stations, communications});
  });

  // ============================================================================
  // NOTIFICATION CENTER
  // ============================================================================
  app.get('/api/notifications', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const rows = db
      .prepare(
        `SELECT n.*,
                CASE WHEN nr.user_id IS NOT NULL THEN 1 ELSE 0 END as is_read
         FROM notifications n
         LEFT JOIN notification_reads nr
           ON nr.notification_id = n.id AND nr.user_id = ?
         WHERE (
           n.target_user_id = ?
           OR (n.target_station != '' AND n.target_station = ?)
           OR (n.target_station = '' AND n.target_user_id = '' AND (n.target_role = 'ALL' OR n.target_role = ?))
         )
         ORDER BY n.created_at DESC
         LIMIT 60`
      )
      .all(user.id, user.id, user.station, user.role) as Array<Record<string, unknown>>;

    const items = rows.map((r) => ({...r, is_read: Number(r.is_read) === 1}));
    const unreadCount = items.filter((i) => !i.is_read).length;
    res.json({items, unreadCount});
  });

  app.post('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const id = sanitizeText(req.params.id, 60);
    db.prepare(
      `INSERT OR IGNORE INTO notification_reads (notification_id, user_id, read_at) VALUES (?, ?, ?)`
    ).run(id, user.id, new Date().toISOString());
    res.json({ok: true});
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res: Response) => {
    const user = req.user!;
    const visible = db
      .prepare(
        `SELECT id FROM notifications
         WHERE target_user_id = ?
            OR (target_station != '' AND target_station = ?)
            OR (target_station = '' AND target_user_id = '' AND (target_role = 'ALL' OR target_role = ?))`
      )
      .all(user.id, user.station, user.role) as Array<{id: string}>;
    const now = new Date().toISOString();
    const ins = db.prepare('INSERT OR IGNORE INTO notification_reads (notification_id, user_id, read_at) VALUES (?, ?, ?)');
    const tx = db.transaction(() => {
      for (const row of visible) {
        ins.run(row.id, user.id, now);
      }
    });
    tx();
    res.json({ok: true});
  });

  app.post('/api/admin/announcements', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
    const admin = req.user!;
    const title = sanitizeText(req.body?.title, 160);
    const message = sanitizeText(req.body?.message, 1000);
    const targetStation = sanitizeText(req.body?.targetStation, 140);
    if (!title || !message) {
      res.status(400).json({error: 'Cinwaanka iyo fariinta ogeysiiska waa waajib.'});
      return;
    }

    const id = createNotification({
      targetRole: 'ALL',
      targetStation: targetStation || '',
      type: 'ADMIN_ANNOUNCEMENT',
      title,
      message,
      relatedModule: 'notifications',
      createdBy: admin.full_name,
    });

    recordAuditLog({
      userId: admin.id,
      username: admin.username,
      userRole: admin.role,
      action: 'SEND_ANNOUNCEMENT',
      module: 'notifications',
      targetId: id,
      station: admin.station,
      details: `Ogeysiis guud ayaa la diray: ${title}.`,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ok: true, id});
  });

  // ============================================================================
  // ACTIVITY LOGS (AUTHORIZED AUDIT ACCESS — IMMUTABLE)
  // ============================================================================
  app.get('/api/audit-logs', requireAuth, requireModulePermission('audit_logs', 'view'), (_req: AuthedRequest, res: Response) => {
    const logs = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 300').all();
    res.json({logs});
  });

  // ============================================================================
  // DATABASE BACKUP & RECOVERY MANAGEMENT (SUPER ADMIN ONLY)
  // ============================================================================
  app.get('/api/admin/backups', requireAuth, requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
    const rows = db.prepare('SELECT * FROM backups ORDER BY created_at DESC LIMIT 60').all() as Array<{
      id: string;
      filename: string;
      backup_type: string;
      file_size: number;
      status: string;
      created_by: string;
      created_at: string;
    }>;
    const settings = getSettingsMap();
    res.json({
      backups: rows.map((b) => ({
        ...b,
        exists: fs.existsSync(path.resolve(BACKUPS_DIR, path.basename(b.filename))),
      })),
      autoBackupEnabled: settings.auto_backup_enabled === '1',
      autoBackupIntervalHours: parseInt(settings.auto_backup_interval_hours || '24', 10) || 24,
    });
  });

  app.post('/api/admin/backups', requireAuth, requireSuperAdmin, async (req: AuthedRequest, res: Response) => {
    const admin = req.user!;
    try {
      const created = await createDatabaseBackup('manual', admin.username);
      recordAuditLog({
        userId: admin.id,
        username: admin.username,
        userRole: admin.role,
        action: 'CREATE_BACKUP',
        module: 'backup',
        targetId: created.id,
        station: admin.station,
        details: `Kayd cusub (SQLite Backup) ayaa la abuuray: ${created.filename}.`,
        ipAddress: getClientIp(req),
      });
      res.status(201).json({backup: created});
    } catch (err) {
      res.status(500).json({error: err instanceof Error ? err.message : 'Kaydka lama samayn karin.'});
    }
  });

  app.get('/api/admin/backups/:id/download', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
    const admin = req.user!;
    const id = sanitizeText(req.params.id, 60);
    const row = db.prepare('SELECT * FROM backups WHERE id = ?').get(id) as {id: string; filename: string} | undefined;
    if (!row) {
      res.status(404).json({error: 'Kaydka lama helin.'});
      return;
    }
    const resolved = path.resolve(BACKUPS_DIR, path.basename(row.filename));
    if (!resolved.startsWith(BACKUPS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({error: 'Faylka kaydku kuma jiro server-ka.'});
      return;
    }

    recordAuditLog({
      userId: admin.id,
      username: admin.username,
      userRole: admin.role,
      action: 'DOWNLOAD_BACKUP',
      module: 'backup',
      targetId: id,
      station: admin.station,
      details: `Faylka kaydka xogta ayaa la soo dejiyay: ${row.filename}.`,
      ipAddress: getClientIp(req),
    });

    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${row.filename}"`);
    res.sendFile(resolved);
  });

  app.post(
    '/api/admin/backups/restore',
    requireAuth,
    requireSuperAdmin,
    uploadRestoreMulter.single('file'),
    async (req: AuthedRequest, res: Response) => {
      const admin = req.user!;
      let tempPath: string | null = null;
      try {
        let restoreSourcePath = '';
        if (req.file) {
          tempPath = path.resolve(BACKUPS_DIR, `restore_upload_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.db`);
          fs.writeFileSync(tempPath, req.file.buffer);
          restoreSourcePath = tempPath;
        } else if (req.body?.backupId) {
          const bId = sanitizeText(req.body.backupId, 60);
          const row = db.prepare('SELECT filename FROM backups WHERE id = ?').get(bId) as {filename: string} | undefined;
          if (!row) {
            res.status(404).json({error: 'Kaydka la doortay lama helin.'});
            return;
          }
          restoreSourcePath = path.resolve(BACKUPS_DIR, path.basename(row.filename));
        } else {
          res.status(400).json({error: 'Fadlan dooro kayd jira ama soo geli faylka .db.'});
          return;
        }

        await restoreDatabaseFromFile(restoreSourcePath, admin.username);
        res.json({ok: true});
      } catch (err) {
        res.status(400).json({error: err instanceof Error ? err.message : 'Soo celinta kaydku way fashilantay.'});
      } finally {
        if (tempPath && fs.existsSync(tempPath)) {
          fs.unlinkSync(tempPath);
        }
      }
    }
  );

  app.delete('/api/admin/backups/:id', requireAuth, requireSuperAdmin, (req: AuthedRequest, res: Response) => {
    const admin = req.user!;
    const id = sanitizeText(req.params.id, 60);
    const row = db.prepare('SELECT * FROM backups WHERE id = ?').get(id) as {id: string; filename: string} | undefined;
    if (!row) {
      res.status(404).json({error: 'Kaydka lama helin.'});
      return;
    }
    const resolved = path.resolve(BACKUPS_DIR, path.basename(row.filename));
    if (resolved.startsWith(BACKUPS_DIR + path.sep) && fs.existsSync(resolved)) {
      fs.unlinkSync(resolved);
    }
    db.prepare('DELETE FROM backups WHERE id = ?').run(id);
    recordAuditLog({
      userId: admin.id,
      username: admin.username,
      userRole: admin.role,
      action: 'DELETE_BACKUP',
      module: 'backup',
      targetId: id,
      station: admin.station,
      details: `Kayd hore ayaa la tirtiray: ${row.filename}.`,
      ipAddress: getClientIp(req),
    });
    res.json({ok: true});
  });
}
