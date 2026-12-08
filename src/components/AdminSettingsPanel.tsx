import {useEffect, useRef, useState, type FormEvent} from 'react';
import {
  Activity,
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  Eye,
  FileDown,
  Image as ImageIcon,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  Shield,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import {
  apiFetch,
  downloadAuthenticatedFile,
  type ActionPermission,
  type ActionPermissionsMap,
  type AppModule,
  type AuditLogRecord,
  type AuthUser,
  type BackupRecord,
  type HomepageImageItem,
  type Language,
  type LoginAttemptRecord,
  type LogoItem,
  type ManagedUser,
  type PublicBranding,
  type SessionRecord,
  type StationRecord,
} from '../types.ts';
import {ACTION_LABELS, MODULE_LABELS, ROLE_TITLE_OPTIONS} from '../i18n.ts';
import {DynamicLogo} from './DynamicLogo.tsx';
import {LandingPage} from './LandingPage.tsx';
import {exportExcelReport, exportOfficialTablePdf} from './PdfExport.ts';

interface AdminSettingsPanelProps {
  token: string;
  lang: Language;
  branding: PublicBranding;
  currentUser: AuthUser;
  onUserUpdated: (user: AuthUser) => void;
  onBrandingUpdated: () => Promise<void>;
}

type AdminTab = 'general' | 'logos' | 'homepage' | 'users' | 'backups' | 'security';

const ALL_MODULES: AppModule[] = [
  'dashboard',
  'criminals',
  'cases',
  'evidence',
  'officers',
  'stations',
  'communications',
  'reports',
  'audit_logs',
];

const ALL_ACTIONS: ActionPermission[] = [
  'view',
  'create',
  'edit',
  'delete',
  'approve',
  'export_pdf',
  'download',
  'manage',
];

const DEFAULT_ACTION_PERMISSIONS: ActionPermissionsMap = {
  view: true,
  create: true,
  edit: true,
  delete: false,
  approve: false,
  export_pdf: true,
  download: true,
  manage: false,
};

export function AdminSettingsPanel({
  token,
  lang,
  branding,
  currentUser,
  onUserUpdated,
  onBrandingUpdated,
}: AdminSettingsPanelProps) {
  const [tab, setTab] = useState<AdminTab>('general');
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // General + Security settings
  const [settingsForm, setSettingsForm] = useState<Record<string, string>>({});

  // Logos
  const [logos, setLogos] = useState<LogoItem[]>([]);
  const [activeLogoId, setActiveLogoId] = useState('');
  const [newLogoName, setNewLogoName] = useState('');
  const [activateOnUpload, setActivateOnUpload] = useState(true);
  const newLogoInputRef = useRef<HTMLInputElement>(null);
  const replaceLogoInputRef = useRef<HTMLInputElement>(null);
  const [replaceTargetLogoId, setReplaceTargetLogoId] = useState<string | null>(null);

  // Homepage images
  const [homepageImages, setHomepageImages] = useState<HomepageImageItem[]>([]);
  const [slideshowEnabled, setSlideshowEnabled] = useState(true);
  const [slideshowIntervalMs, setSlideshowIntervalMs] = useState(6000);
  const [newPhotoTitle, setNewPhotoTitle] = useState('');
  const [newPhotoCaption, setNewPhotoCaption] = useState('');
  const [newPhotoInSlideshow, setNewPhotoInSlideshow] = useState(true);
  const [newPhotoIsMain, setNewPhotoIsMain] = useState(false);
  const newPhotoInputRef = useRef<HTMLInputElement>(null);
  const replacePhotoInputRef = useRef<HTMLInputElement>(null);
  const [replaceTargetPhotoId, setReplaceTargetPhotoId] = useState<string | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  // Users
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [stations, setStations] = useState<StationRecord[]>([]);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState<ManagedUser | null>(null);
  const [userForm, setUserForm] = useState({
    username: '',
    password: '',
    full_name: '',
    role_title: 'Police Officer',
    status: 'Active',
    badge_number: '',
    station: 'Saldhigga Dhexe ee Garoowe',
    department: 'Baaritaanka Dambiyada (CID)',
    permissions: ['dashboard', 'criminals', 'cases'] as AppModule[],
    action_permissions: {...DEFAULT_ACTION_PERMISSIONS} as ActionPermissionsMap,
    can_delete_records: false,
  });
  const [resetPwdUser, setResetPwdUser] = useState<ManagedUser | null>(null);
  const [resetPwdValue, setResetPwdValue] = useState('');
  const [activityModal, setActivityModal] = useState<{
    user: {id: string; username: string; full_name: string};
    logs: AuditLogRecord[];
  } | null>(null);

  // Backups
  const [backups, setBackups] = useState<BackupRecord[]>([]);
  const [restoreFile, setRestoreFile] = useState<File | null>(null);
  const [confirmRestoreBackup, setConfirmRestoreBackup] = useState<BackupRecord | null>(null);
  const [busyBackup, setBusyBackup] = useState(false);

  // Security logs & sessions
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [loginAttempts, setLoginAttempts] = useState<LoginAttemptRecord[]>([]);
  const [sessions, setSessions] = useState<SessionRecord[]>([]);
  const [auditFilter, setAuditFilter] = useState('');

  // Super Admin password change inside Admin Settings
  const [adminCurrentPwd, setAdminCurrentPwd] = useState('');
  const [adminNewPwd, setAdminNewPwd] = useState('');
  const [adminConfirmPwd, setAdminConfirmPwd] = useState('');
  const [adminNewUsername, setAdminNewUsername] = useState('');

  function flashSuccess(msg: string) {
    setErrorMsg('');
    setStatusMsg(msg);
  }

  function flashError(err: unknown) {
    setStatusMsg('');
    setErrorMsg(err instanceof Error ? err.message : 'Hawshu way fashilantay.');
  }

  async function loadGeneralSettings() {
    const res = await apiFetch<{settings: Record<string, string>}>('/api/admin/settings', {}, token);
    setSettingsForm(res.settings);
  }

  async function loadLogos() {
    const res = await apiFetch<{logos: LogoItem[]; activeLogoId: string}>('/api/admin/logos', {}, token);
    setLogos(res.logos);
    setActiveLogoId(res.activeLogoId);
  }

  async function loadHomepageImages() {
    const res = await apiFetch<{
      images: HomepageImageItem[];
      slideshowEnabled: boolean;
      slideshowIntervalMs: number;
    }>('/api/admin/homepage-images', {}, token);
    setHomepageImages(res.images);
    setSlideshowEnabled(res.slideshowEnabled);
    setSlideshowIntervalMs(res.slideshowIntervalMs);
  }

  async function loadUsers() {
    const [uRes, sRes] = await Promise.all([
      apiFetch<{users: ManagedUser[]}>('/api/admin/users', {}, token),
      apiFetch<{items: StationRecord[]}>('/api/stations', {}, token).catch(() => ({items: []})),
    ]);
    setUsers(uRes.users);
    setStations(sRes.items);
  }

  async function loadBackups() {
    const res = await apiFetch<{
      backups: BackupRecord[];
      autoBackupEnabled: boolean;
      autoBackupIntervalHours: number;
    }>('/api/admin/backups', {}, token);
    setBackups(res.backups);
  }

  async function loadSecurityData() {
    const [aud, att, ses] = await Promise.all([
      apiFetch<{logs: AuditLogRecord[]}>('/api/admin/audit-logs', {}, token),
      apiFetch<{attempts: LoginAttemptRecord[]}>('/api/admin/login-attempts', {}, token),
      apiFetch<{sessions: SessionRecord[]}>('/api/admin/sessions', {}, token),
    ]);
    setAuditLogs(aud.logs);
    setLoginAttempts(att.attempts);
    setSessions(ses.sessions);
  }

  useEffect(() => {
    setStatusMsg('');
    setErrorMsg('');
    if (tab === 'general' || tab === 'security') {
      loadGeneralSettings().catch(flashError);
    }
    if (tab === 'logos') loadLogos().catch(flashError);
    if (tab === 'homepage') loadHomepageImages().catch(flashError);
    if (tab === 'users') loadUsers().catch(flashError);
    if (tab === 'backups') loadBackups().catch(flashError);
    if (tab === 'security') loadSecurityData().catch(flashError);
  }, [tab, token]);

  // General & Security Save
  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({settings: settingsForm}),
      }, token);
      await onBrandingUpdated();
      flashSuccess(
        lang === 'so'
          ? 'Dejinta nidaamka si guul leh ayaa loo kaydiyay.'
          : 'System settings saved successfully.'
      );
    } catch (err) {
      flashError(err);
    }
  }

  // Logo Upload / Replace / Activate / Delete
  async function handleUploadNewLogo(e: FormEvent) {
    e.preventDefault();
    const file = newLogoInputRef.current?.files?.[0];
    if (!file) {
      flashError(lang === 'so' ? 'Fadlan dooro sawirka astaanta.' : 'Please select a logo image.');
      return;
    }
    const fd = new FormData();
    fd.append('file', file);
    fd.append('name', newLogoName.trim() || file.name);
    fd.append('activate', String(activateOnUpload));
    try {
      await apiFetch('/api/admin/logos', {method: 'POST', body: fd}, token);
      setNewLogoName('');
      if (newLogoInputRef.current) newLogoInputRef.current.value = '';
      await Promise.all([loadLogos(), onBrandingUpdated()]);
      flashSuccess(lang === 'so' ? 'Astaan cusub ayaa la soo geliyay.' : 'New logo uploaded.');
    } catch (err) {
      flashError(err);
    }
  }

  async function handleReplaceLogoFile(file: File | undefined) {
    if (!file || !replaceTargetLogoId) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      await apiFetch(`/api/admin/logos/${replaceTargetLogoId}/replace`, {method: 'PUT', body: fd}, token);
      setReplaceTargetLogoId(null);
      if (replaceLogoInputRef.current) replaceLogoInputRef.current.value = '';
      await Promise.all([loadLogos(), onBrandingUpdated()]);
      flashSuccess(lang === 'so' ? 'Sawirka astaanta waa la beddelay.' : 'Logo image replaced.');
    } catch (err) {
      flashError(err);
    }
  }

  async function handleActivateLogo(id: string) {
    try {
      await apiFetch(`/api/admin/logos/${id}/activate`, {method: 'PUT'}, token);
      await Promise.all([loadLogos(), onBrandingUpdated()]);
      flashSuccess(lang === 'so' ? 'Astaanta shaqaynaysa waa la beddelay.' : 'Active logo updated.');
    } catch (err) {
      flashError(err);
    }
  }

  async function handleDeleteLogo(id: string) {
    try {
      await apiFetch(`/api/admin/logos/${id}`, {method: 'DELETE'}, token);
      await Promise.all([loadLogos(), onBrandingUpdated()]);
      flashSuccess(lang === 'so' ? 'Astaanta waa la tirtiray.' : 'Logo removed.');
    } catch (err) {
      flashError(err);
    }
  }

  // Homepage Image Handlers
  async function handleUploadHomepageImage(e: FormEvent) {
    e.preventDefault();
    const file = newPhotoInputRef.current?.files?.[0];
    if (!file) {
      flashError(lang === 'so' ? 'Fadlan dooro sawir.' : 'Please select an image file.');
      return;
    }
    const fd = new FormData();
    fd.append('file', file);
    fd.append('title', newPhotoTitle.trim() || 'Sawirka Booliska Puntland');
    fd.append('caption', newPhotoCaption.trim() || 'Hawlaha amniga ee Ciidanka Booliska Puntland.');
    fd.append('in_slideshow', String(newPhotoInSlideshow));
    fd.append('is_main', String(newPhotoIsMain));
    try {
      await apiFetch('/api/admin/homepage-images', {method: 'POST', body: fd}, token);
      setNewPhotoTitle('');
      setNewPhotoCaption('');
      setNewPhotoIsMain(false);
      if (newPhotoInputRef.current) newPhotoInputRef.current.value = '';
      await Promise.all([loadHomepageImages(), onBrandingUpdated()]);
      flashSuccess(lang === 'so' ? 'Sawirka bogga hore waa la daray.' : 'Homepage image uploaded.');
    } catch (err) {
      flashError(err);
    }
  }

  async function handleReplacePhotoFile(file: File | undefined) {
    if (!file || !replaceTargetPhotoId) return;
    const fd = new FormData();
    fd.append('file', file);
    try {
      await apiFetch(`/api/admin/homepage-images/${replaceTargetPhotoId}/replace`, {method: 'PUT', body: fd}, token);
      setReplaceTargetPhotoId(null);
      if (replacePhotoInputRef.current) replacePhotoInputRef.current.value = '';
      await Promise.all([loadHomepageImages(), onBrandingUpdated()]);
      flashSuccess(lang === 'so' ? 'Sawirka bogga hore waa la beddelay.' : 'Homepage image replaced.');
    } catch (err) {
      flashError(err);
    }
  }

  async function handleUpdateImageMeta(img: HomepageImageItem, patch: {is_main?: boolean; in_slideshow?: boolean}) {
    try {
      await apiFetch(`/api/admin/homepage-images/${img.id}`, {
        method: 'PUT',
        body: JSON.stringify(patch),
      }, token);
      await Promise.all([loadHomepageImages(), onBrandingUpdated()]);
      flashSuccess(lang === 'so' ? 'Sawirka waa la cusboonaysiiyay.' : 'Image settings updated.');
    } catch (err) {
      flashError(err);
    }
  }

  async function handleMovePhoto(index: number, direction: -1 | 1) {
    const target = index + direction;
    if (target < 0 || target >= homepageImages.length) return;
    const reordered = [...homepageImages];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    setHomepageImages(reordered);
    try {
      await apiFetch('/api/admin/homepage-images/reorder', {
        method: 'PUT',
        body: JSON.stringify({orderedIds: reordered.map((x) => x.id)}),
      }, token);
      await onBrandingUpdated();
      flashSuccess(lang === 'so' ? 'Kala horraynta sawirrada waa la kaydiyay.' : 'Image order saved.');
    } catch (err) {
      flashError(err);
    }
  }

  async function handleSaveSlideshowSettings() {
    try {
      await apiFetch('/api/admin/homepage-settings', {
        method: 'PUT',
        body: JSON.stringify({slideshowEnabled, slideshowIntervalMs}),
      }, token);
      await onBrandingUpdated();
      flashSuccess(lang === 'so' ? 'Dejinta slideshow waa la kaydiyay.' : 'Slideshow settings saved.');
    } catch (err) {
      flashError(err);
    }
  }

  async function handleDeletePhoto(id: string) {
    try {
      await apiFetch(`/api/admin/homepage-images/${id}`, {method: 'DELETE'}, token);
      await Promise.all([loadHomepageImages(), onBrandingUpdated()]);
      flashSuccess(lang === 'so' ? 'Sawirka waa la tirtiray.' : 'Photo deleted.');
    } catch (err) {
      flashError(err);
    }
  }

  // User Management Handlers
  function openCreateUser() {
    setEditingUser(null);
    setUserForm({
      username: '',
      password: '',
      full_name: '',
      role_title: 'Police Officer',
      status: 'Active',
      badge_number: `PL-${Math.floor(2100 + Math.random() * 7000)}`,
      station: stations[0]?.name || 'Saldhigga Dhexe ee Garoowe',
      department: 'Baaritaanka Dambiyada (CID)',
      permissions: ['dashboard', 'criminals', 'cases', 'communications'],
      action_permissions: {...DEFAULT_ACTION_PERMISSIONS},
      can_delete_records: false,
    });
    setUserModalOpen(true);
  }

  function openEditUser(u: ManagedUser) {
    setEditingUser(u);
    const mergedActions: ActionPermissionsMap = {
      ...DEFAULT_ACTION_PERMISSIONS,
      ...(u.action_permissions || {}),
      delete: Boolean(u.action_permissions?.delete ?? u.can_delete_records),
    };
    setUserForm({
      username: u.username,
      password: '',
      full_name: u.full_name,
      role_title: u.role_title || 'Police Officer',
      status: u.status || (u.is_active ? 'Active' : 'Inactive'),
      badge_number: u.badge_number,
      station: u.station,
      department: u.department,
      permissions: u.permissions,
      action_permissions: mergedActions,
      can_delete_records: mergedActions.delete,
    });
    setUserModalOpen(true);
  }

  async function handleSaveUser(e: FormEvent) {
    e.preventDefault();
    try {
      const payload = {
        full_name: userForm.full_name,
        role_title: userForm.role_title,
        status: userForm.status,
        badge_number: userForm.badge_number,
        station: userForm.station,
        department: userForm.department,
        permissions: userForm.permissions,
        action_permissions: {
          ...userForm.action_permissions,
          delete: userForm.can_delete_records,
        },
        can_delete_records: userForm.can_delete_records,
      };
      if (editingUser) {
        await apiFetch(`/api/admin/users/${editingUser.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        }, token);
        flashSuccess(lang === 'so' ? 'Xogta isticmaalaha waa la cusboonaysiiyay.' : 'User updated.');
      } else {
        await apiFetch('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify({
            username: userForm.username,
            password: userForm.password,
            ...payload,
            role: 'USER',
          }),
        }, token);
        flashSuccess(
          lang === 'so'
            ? 'Akoonka USER cusub si guul leh ayaa loo abuuray.'
            : 'New ordinary USER account created.'
        );
      }
      setUserModalOpen(false);
      await loadUsers();
    } catch (err) {
      flashError(err);
    }
  }

  async function handleToggleUserActive(u: ManagedUser) {
    try {
      await apiFetch(`/api/admin/users/${u.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          is_active: !u.is_active,
          status: !u.is_active ? 'Active' : 'Suspended',
        }),
      }, token);
      await loadUsers();
      flashSuccess(
        u.is_active
          ? lang === 'so'
            ? 'Akoonka waa la hakiyay.'
            : 'User account suspended.'
          : lang === 'so'
            ? 'Akoonka waa la hawlgeliyay.'
            : 'User account activated.'
      );
    } catch (err) {
      flashError(err);
    }
  }

  async function handleDeleteUserConfirmed() {
    if (!confirmDeleteUser) return;
    try {
      await apiFetch(`/api/admin/users/${confirmDeleteUser.id}`, {method: 'DELETE'}, token);
      setConfirmDeleteUser(null);
      await loadUsers();
      flashSuccess(lang === 'so' ? 'Akoonka isticmaalaha waa la tirtiray.' : 'User account deleted.');
    } catch (err) {
      setConfirmDeleteUser(null);
      flashError(err);
    }
  }

  async function handleResetUserPassword(e: FormEvent) {
    e.preventDefault();
    if (!resetPwdUser) return;
    try {
      await apiFetch(`/api/admin/users/${resetPwdUser.id}/reset-password`, {
        method: 'POST',
        body: JSON.stringify({newPassword: resetPwdValue}),
      }, token);
      setResetPwdUser(null);
      setResetPwdValue('');
      flashSuccess(lang === 'so' ? 'Ereyga sirta ah dib ayaa loo dejiyay.' : 'Password reset.');
    } catch (err) {
      flashError(err);
    }
  }

  // Backup Handlers
  async function handleCreateBackup() {
    setBusyBackup(true);
    try {
      await apiFetch('/api/admin/backups', {method: 'POST'}, token);
      await loadBackups();
      flashSuccess(lang === 'so' ? 'Kaydka cusub ee xogta (SQLite Backup) waa la sameeyay.' : 'Manual database backup created.');
    } catch (err) {
      flashError(err);
    } finally {
      setBusyBackup(false);
    }
  }

  async function handleRestoreFromBackupConfirmed() {
    if (!confirmRestoreBackup) return;
    setBusyBackup(true);
    try {
      await apiFetch('/api/admin/backups/restore', {
        method: 'POST',
        body: JSON.stringify({backupId: confirmRestoreBackup.id}),
      }, token);
      setConfirmRestoreBackup(null);
      await loadBackups();
      flashSuccess(lang === 'so' ? 'Xogta nidaamka dib ayaa looga soo celiyay kaydka.' : 'Database restored from backup.');
    } catch (err) {
      setConfirmRestoreBackup(null);
      flashError(err);
    } finally {
      setBusyBackup(false);
    }
  }

  async function handleUploadRestoreFile(e: FormEvent) {
    e.preventDefault();
    if (!restoreFile) {
      flashError(lang === 'so' ? 'Fadlan dooro faylka .db ee kaydka.' : 'Please choose a .db backup file.');
      return;
    }
    setBusyBackup(true);
    try {
      const fd = new FormData();
      fd.append('file', restoreFile);
      await apiFetch('/api/admin/backups/restore', {method: 'POST', body: fd}, token);
      setRestoreFile(null);
      await loadBackups();
      flashSuccess(lang === 'so' ? 'Faylka kaydka si guul leh ayaa looga soo celiyay xogta.' : 'Uploaded backup restored.');
    } catch (err) {
      flashError(err);
    } finally {
      setBusyBackup(false);
    }
  }

  async function handleDeleteBackup(id: string) {
    try {
      await apiFetch(`/api/admin/backups/${id}`, {method: 'DELETE'}, token);
      await loadBackups();
      flashSuccess(lang === 'so' ? 'Faylka kaydka waa la tirtiray.' : 'Backup file deleted.');
    } catch (err) {
      flashError(err);
    }
  }

  async function handleDownloadBackup() {
    try {
      const data = await apiFetch<Record<string, unknown>>('/api/admin/backup', {}, token);
      const blob = new Blob([JSON.stringify(data, null, 2)], {type: 'application/json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `PPCMS-Backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      flashSuccess(lang === 'so' ? 'Kaydka xogta (Backup) waa la soo dejiyay.' : 'Backup exported.');
      loadSecurityData().catch(() => {});
    } catch (err) {
      flashError(err);
    }
  }

  const tabs: Array<{id: AdminTab; label: string; icon: typeof Settings}> = [
    {id: 'general', label: lang === 'so' ? 'Dejinta Guud' : 'General Settings', icon: Settings},
    {id: 'logos', label: lang === 'so' ? 'Maamulka Astaanta' : 'Logo Management', icon: Shield},
    {id: 'homepage', label: lang === 'so' ? 'Sawirrada Bogga Hore' : 'Homepage Images', icon: ImageIcon},
    {id: 'users', label: lang === 'so' ? 'Maamulka Isticmaalayaasha' : 'User Management', icon: Users},
    {id: 'backups', label: lang === 'so' ? 'Kaydka & Soo Celinta' : 'Backup & Recovery', icon: Database},
    {id: 'security', label: lang === 'so' ? 'Amniga & Diiwaanka' : 'Security & Audit', icon: Lock},
  ];

  // Live preview landing page uses the live configured state
  const previewBranding: PublicBranding = {
    ...branding,
    slideshowEnabled,
    slideshowIntervalMs,
    allHomepageImages: homepageImages,
    slideshowImages: homepageImages.filter((x) => x.in_slideshow === 1),
    mainImage: homepageImages.find((x) => x.is_main === 1) || homepageImages[0] || branding.mainImage,
  };

  if (previewOpen) {
    return (
      <div className="fixed inset-0 z-50 bg-white overflow-y-auto">
        <LandingPage
          branding={previewBranding}
          lang={lang}
          onChangeLang={() => {}}
          onEnterSystem={() => setPreviewOpen(false)}
          isPreviewMode
          onClosePreview={() => setPreviewOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-navy-900">
            {lang === 'so' ? 'Dejinta Maamulka Sare (Super Admin)' : 'Super Admin Settings Console'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'so'
              ? 'Xakamaynta astaanta, sawirrada bogga hore, isticmaalayaasha, iyo amniga nidaamka.'
              : 'Full administrative control over branding, homepage media, user permissions, and security logs.'}
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-1.5 flex items-center gap-1 overflow-x-auto">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-navy-900 text-white'
                  : 'text-slate-600 hover:text-navy-900 hover:bg-slate-100'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-gold-400' : 'text-slate-500'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {statusMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* A. GENERAL SETTINGS */}
      {tab === 'general' && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-3xl"
        >
          <h3 className="font-display font-bold text-navy-900 text-base">
            {lang === 'so' ? 'A. Macluumaadka Guud ee Nidaamka' : 'A. General System Configuration'}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'so' ? 'Magaca Nidaamka' : 'System Name'}
              </label>
              <input
                value={settingsForm.system_name || ''}
                onChange={(e) => setSettingsForm({...settingsForm, system_name: e.target.value})}
                className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'so' ? 'Magaca Gaaban' : 'Short Code'}
              </label>
              <input
                value={settingsForm.system_short_name || ''}
                onChange={(e) => setSettingsForm({...settingsForm, system_short_name: e.target.value})}
                className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'so' ? 'Luuqadda Rasmiga ah' : 'Default Language'}
              </label>
              <select
                value={settingsForm.default_language || 'so'}
                onChange={(e) => setSettingsForm({...settingsForm, default_language: e.target.value})}
                className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
              >
                <option value="so">Soomaali (Default)</option>
                <option value="en">English (Secondary)</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'so' ? 'Magaca Hay’adda' : 'Organization Name'}
              </label>
              <input
                value={settingsForm.organization_name || ''}
                onChange={(e) => setSettingsForm({...settingsForm, organization_name: e.target.value})}
                className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'so' ? 'Telefoonka Xiriirka' : 'Contact Phone'}
              </label>
              <input
                value={settingsForm.contact_phone || ''}
                onChange={(e) => setSettingsForm({...settingsForm, contact_phone: e.target.value})}
                className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'so' ? 'Iimaylka Rasmiga ah' : 'Official Email'}
              </label>
              <input
                value={settingsForm.contact_email || ''}
                onChange={(e) => setSettingsForm({...settingsForm, contact_email: e.target.value})}
                className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'so' ? 'Cinwaanka Taliska' : 'Headquarters Address'}
              </label>
              <input
                value={settingsForm.contact_address || ''}
                onChange={(e) => setSettingsForm({...settingsForm, contact_address: e.target.value})}
                className="w-full px-3.5 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>

            {/* Official Theme Color Customization */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'so' ? 'Midabka Rasmiga ah (Primary Navy)' : 'Official Primary Color'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={settingsForm.primary_color || '#0b1f3a'}
                  onChange={(e) => setSettingsForm({...settingsForm, primary_color: e.target.value})}
                  className="h-9 w-12 rounded border border-slate-300 p-0.5 cursor-pointer"
                />
                <input
                  value={settingsForm.primary_color || '#0b1f3a'}
                  onChange={(e) => setSettingsForm({...settingsForm, primary_color: e.target.value})}
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {lang === 'so' ? 'Midabka Labaad (Accent Gold)' : 'Official Accent Color'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={settingsForm.accent_color || '#c59b27'}
                  onChange={(e) => setSettingsForm({...settingsForm, accent_color: e.target.value})}
                  className="h-9 w-12 rounded border border-slate-300 p-0.5 cursor-pointer"
                />
                <input
                  value={settingsForm.accent_color || '#c59b27'}
                  onChange={(e) => setSettingsForm({...settingsForm, accent_color: e.target.value})}
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
                />
              </div>
            </div>

            {/* Scheduled Auto-Backup Config */}
            <div className="sm:col-span-2 pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settingsForm.auto_backup_enabled !== '0'}
                  onChange={(e) =>
                    setSettingsForm({
                      ...settingsForm,
                      auto_backup_enabled: e.target.checked ? '1' : '0',
                    })
                  }
                />
                <span>
                  {lang === 'so'
                    ? 'Daar kaydinta tooska ah ee xogta (Auto-Backup)'
                    : 'Enable Scheduled Automatic Database Backups'}
                </span>
              </label>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'so' ? 'Inta u dhaxaysa Auto-Backup (Saacado)' : 'Auto-Backup Interval (Hours)'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={168}
                  value={settingsForm.auto_backup_interval_hours || '24'}
                  onChange={(e) =>
                    setSettingsForm({...settingsForm, auto_backup_interval_hours: e.target.value})
                  }
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            {lang === 'so' ? 'Kaydi Dejinta Guud' : 'Save General Settings'}
          </button>
        </form>
      )}

      {/* B. LOGO MANAGEMENT */}
      {tab === 'logos' && (
        <div className="space-y-6">
          <input
            ref={replaceLogoInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => handleReplaceLogoFile(e.target.files?.[0])}
          />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Active Logo Preview */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="font-display font-bold text-navy-900 text-base">
                {lang === 'so' ? 'Horudhaca Astaanta Hadda' : 'Active Logo Preview'}
              </h3>
              <div className="bg-navy-950 rounded-xl p-5 flex items-center gap-4 text-white">
                <DynamicLogo
                  logo={branding.activeLogo}
                  alt={branding.organizationName}
                  sizeClass="h-16 w-16"
                  roundedClass="rounded-xl"
                />
                <div>
                  <p className="font-display font-bold text-sm">{branding.systemShortName}</p>
                  <p className="text-xs text-gold-400">{branding.organizationName}</p>
                </div>
              </div>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 flex items-center gap-4">
                <DynamicLogo
                  logo={branding.activeLogo}
                  alt={branding.organizationName}
                  sizeClass="h-14 w-14"
                  roundedClass="rounded-lg"
                />
                <div className="text-xs text-slate-600">
                  <p className="font-semibold text-navy-900">
                    {lang === 'so' ? 'Muuqaalka Warbixinnada PDF' : 'PDF & Print Letterhead'}
                  </p>
                  <p>{branding.activeLogo?.name}</p>
                </div>
              </div>
            </div>

            {/* Upload New Logo */}
            <form
              onSubmit={handleUploadNewLogo}
              className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <h3 className="font-display font-bold text-navy-900 text-base">
                {lang === 'so' ? 'Soo Geli Astaan Cusub' : 'Upload New Logo'}
              </h3>
              <p className="text-xs text-slate-500">
                {lang === 'so'
                  ? 'Noocyada la oggol yahay: PNG, JPG, WEBP (Ugu badnaan 2MB). Saamiga sawirka waa la ilaaliyaa.'
                  : 'Accepted formats: PNG, JPG, WEBP (Max 2MB). Original proportions are preserved.'}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Magaca Astaanta' : 'Logo Title'}
                  </label>
                  <input
                    value={newLogoName}
                    onChange={(e) => setNewLogoName(e.target.value)}
                    placeholder={lang === 'so' ? 'Tusaale: Astaanta 2026' : 'e.g. Puntland Crest 2026'}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Faylka Sawirka' : 'Logo Image File'}
                  </label>
                  <input
                    ref={newLogoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-navy-900 file:text-white file:font-semibold"
                  />
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={activateOnUpload}
                  onChange={(e) => setActivateOnUpload(e.target.checked)}
                />
                <span>
                  {lang === 'so'
                    ? 'Si toos ah uga dhig astaanta hadda shaqaysa'
                    : 'Set as active logo immediately'}
                </span>
              </label>
              <div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <Upload className="w-4 h-4 text-gold-400" />
                  <span>{lang === 'so' ? 'Soo Geli Astaanta' : 'Upload Logo'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Available Logos Grid */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="font-display font-bold text-navy-900 text-base mb-4">
              {lang === 'so' ? 'Naqshadaha Astaanta Booliska Puntland' : 'Available Police Emblem Designs'}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {logos.map((logo) => {
                const isActive = logo.id === activeLogoId;
                return (
                  <div
                    key={logo.id}
                    className={`rounded-xl p-4 border flex flex-col justify-between gap-4 ${
                      isActive ? 'border-gold-500 bg-gold-100/30' : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <div className="h-20 w-20 bg-white border border-slate-200 rounded-lg p-1.5 flex items-center justify-center shrink-0">
                        <img
                          src={logo.file_path}
                          alt={logo.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-navy-900">{logo.name}</p>
                        <p className="text-xs text-slate-500 mt-1">
                          {isActive
                            ? lang === 'so'
                              ? 'Firfircoon (Hadda La Isticmaalayo)'
                              : 'Active Logo'
                            : lang === 'so'
                              ? 'Kaydsan'
                              : 'Available'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                      <button
                        type="button"
                        disabled={isActive}
                        onClick={() => handleActivateLogo(logo.id)}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                          isActive
                            ? 'bg-navy-900 text-gold-400 opacity-90 cursor-default'
                            : 'bg-white border border-slate-300 text-navy-900 hover:bg-slate-100'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{isActive ? (lang === 'so' ? 'La Doortay' : 'Selected') : (lang === 'so' ? 'Dooro' : 'Select')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setReplaceTargetLogoId(logo.id);
                          replaceLogoInputRef.current?.click();
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{lang === 'so' ? 'Beddel' : 'Replace'}</span>
                      </button>

                      {!isActive && logos.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteLogo(logo.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-white border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{lang === 'so' ? 'Tirtir' : 'Delete'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* C. HOMEPAGE IMAGE MANAGEMENT */}
      {tab === 'homepage' && (
        <div className="space-y-6">
          <input
            ref={replacePhotoInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => handleReplacePhotoFile(e.target.files?.[0])}
          />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Slideshow & Preview Controls */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="font-display font-bold text-navy-900 text-base">
                {lang === 'so' ? 'Dejinta Slideshow & Horudhaca' : 'Slideshow & Preview'}
              </h3>
              <label className="flex items-center justify-between p-3 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
                <span className="text-xs font-semibold text-slate-800">
                  {lang === 'so' ? 'Daar wareegga sawirrada (Slideshow)' : 'Enable Hero Slideshow'}
                </span>
                <input
                  type="checkbox"
                  checked={slideshowEnabled}
                  onChange={(e) => setSlideshowEnabled(e.target.checked)}
                />
              </label>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'so' ? 'Xawaaraha Wareegga (ms)' : 'Rotation Interval (ms)'}
                </label>
                <input
                  type="number"
                  min={2500}
                  max={20000}
                  step={500}
                  value={slideshowIntervalMs}
                  onChange={(e) => setSlideshowIntervalMs(Number(e.target.value))}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
                />
              </div>

              <div className="flex flex-col gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleSaveSlideshowSettings}
                  className="w-full py-2.5 px-4 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  {lang === 'so' ? 'Kaydi Dejinta Slideshow' : 'Save Slideshow Settings'}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(true)}
                  className="w-full py-2.5 px-4 bg-gold-500 hover:bg-gold-400 text-navy-950 text-xs font-bold rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Eye className="w-4 h-4" />
                  <span>{lang === 'so' ? 'Horudhac Bogga Hore' : 'Preview Landing Page'}</span>
                </button>
              </div>
            </div>

            {/* Upload New Homepage Photo */}
            <form
              onSubmit={handleUploadHomepageImage}
              className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <h3 className="font-display font-bold text-navy-900 text-base">
                {lang === 'so' ? 'Soo Geli Sawir Cusub oo Bogga Hore ah' : 'Upload Homepage Photograph'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Cinwaanka Sawirka' : 'Photo Title'}
                  </label>
                  <input
                    value={newPhotoTitle}
                    onChange={(e) => setNewPhotoTitle(e.target.value)}
                    placeholder={lang === 'so' ? 'Tusaale: Gaadiidka Booliska' : 'e.g. Patrol Fleet'}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Faylka Sawirka (PNG/JPG/WEBP, Max 5MB)' : 'Image File'}
                  </label>
                  <input
                    ref={newPhotoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-navy-900 file:text-white file:font-semibold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Sharaxaad Kooban' : 'Caption'}
                  </label>
                  <input
                    value={newPhotoCaption}
                    onChange={(e) => setNewPhotoCaption(e.target.value)}
                    placeholder={lang === 'so' ? 'Sharaxaad gaaban oo ka muuqata bogga hore' : 'Short caption shown on hero'}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-6 text-xs text-slate-700">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newPhotoInSlideshow}
                    onChange={(e) => setNewPhotoInSlideshow(e.target.checked)}
                  />
                  <span>{lang === 'so' ? 'Ku dar Slideshow' : 'Include in slideshow'}</span>
                </label>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newPhotoIsMain}
                    onChange={(e) => setNewPhotoIsMain(e.target.checked)}
                  />
                  <span>{lang === 'so' ? 'Ka dhig sawirka weyn ee asalka ah' : 'Set as main background'}</span>
                </label>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <Upload className="w-4 h-4 text-gold-400" />
                <span>{lang === 'so' ? 'Ku Dar Sawirka' : 'Upload Photo'}</span>
              </button>
            </form>
          </div>

          {/* Manage Existing Homepage Photos */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h3 className="font-display font-bold text-navy-900 text-base">
              {lang === 'so' ? 'Sawirrada Bogga Hore & Kala Horrayntooda' : 'Homepage Gallery & Display Order'}
            </h3>
            <div className="space-y-4">
              {homepageImages.map((img, idx) => (
                <div
                  key={img.id}
                  className="border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row gap-4 items-start md:items-center justify-between bg-slate-50"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-36 aspect-video rounded-lg overflow-hidden bg-navy-900 shrink-0 border border-slate-300">
                      <img
                        src={img.file_path}
                        alt={img.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="font-mono text-xs text-slate-500 tabular-nums">
                        #{idx + 1} · {img.is_main === 1 ? (lang === 'so' ? 'Sawirka Weyn' : 'Main Background') : (lang === 'so' ? 'Sawir Kale' : 'Secondary')}
                      </p>
                      <p className="font-display font-bold text-sm text-navy-900 mt-0.5 truncate">
                        {img.title}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5 line-clamp-2">{img.caption}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMovePhoto(idx, -1)}
                      className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 disabled:opacity-40 cursor-pointer"
                      title="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === homepageImages.length - 1}
                      onClick={() => handleMovePhoto(idx, 1)}
                      className="p-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 disabled:opacity-40 cursor-pointer"
                      title="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleUpdateImageMeta(img, {is_main: true})}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        img.is_main === 1
                          ? 'bg-navy-900 text-gold-400'
                          : 'bg-white border border-slate-300 text-navy-900 hover:bg-slate-100'
                      }`}
                    >
                      {img.is_main === 1
                        ? lang === 'so'
                          ? 'Sawirka Weyn ✓'
                          : 'Main ✓'
                        : lang === 'so'
                          ? 'Ka Dhig Weyn'
                          : 'Set Main'}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateImageMeta(img, {in_slideshow: img.in_slideshow !== 1})
                      }
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                        img.in_slideshow === 1
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : 'bg-white border-slate-300 text-slate-600'
                      }`}
                    >
                      {img.in_slideshow === 1 ? 'Slideshow: On' : 'Slideshow: Off'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setReplaceTargetPhotoId(img.id);
                        replacePhotoInputRef.current?.click();
                      }}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      {lang === 'so' ? 'Beddel' : 'Replace'}
                    </button>

                    {homepageImages.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeletePhoto(img.id)}
                        className="p-1.5 rounded-lg bg-white border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* D. USER MANAGEMENT */}
      {tab === 'users' && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-display font-bold text-navy-900 text-base">
                {lang === 'so' ? 'D. Maamulka Akoonnada & Oggolaanshaha' : 'D. User Account & Role Management'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === 'so'
                  ? 'Nidaamku hal Super Admin oo keliya ayuu leeyahay. Akoonnada cusub oo dhan waa USER caadi ah.'
                  : 'Only one Super Admin exists. All created accounts have restricted ordinary USER permissions.'}
              </p>
            </div>
            <button
              type="button"
              onClick={openCreateUser}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-gold-400" />
              <span>{lang === 'so' ? 'Abuur Isticmaale Cusub' : 'Create New User'}</span>
            </button>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4">{lang === 'so' ? 'Isticmaalaha' : 'User'}</th>
                    <th className="py-3 px-4">{lang === 'so' ? 'Doorka' : 'Role'}</th>
                    <th className="py-3 px-4">{lang === 'so' ? 'Saldhigga & Waaxda' : 'Station & Unit'}</th>
                    <th className="py-3 px-4">{lang === 'so' ? 'Qaybaha Oggol' : 'Modules'}</th>
                    <th className="py-3 px-4">{lang === 'so' ? 'Xaaladda' : 'Status'}</th>
                    <th className="py-3 px-4 text-right">{lang === 'so' ? 'Hawlaha' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900">{u.full_name}</p>
                        <p className="font-mono text-xs text-slate-500">
                          {u.username} · {u.badge_number}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <p className="font-semibold text-navy-900">
                          {u.role === 'SUPER_ADMIN' ? 'SUPER_ADMIN' : 'USER'}
                        </p>
                        <p className="text-slate-500">{u.role_title || 'Police Officer'}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <p>{u.station}</p>
                        <p className="text-slate-400">{u.department}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 max-w-xs">
                        {u.role === 'SUPER_ADMIN'
                          ? lang === 'so'
                            ? 'Dhammaan qaybaha & Dejinta Sare'
                            : 'Full System Control'
                          : u.permissions.map((m) => MODULE_LABELS[m]?.[lang] || m).join(', ')}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold">
                        <span
                          className={
                            u.status === 'Active' || (u.is_active && u.status !== 'Suspended')
                              ? 'text-emerald-700'
                              : u.status === 'Suspended'
                                ? 'text-amber-700'
                                : 'text-red-700'
                          }
                        >
                          {u.status || (u.is_active ? 'Active' : 'Inactive')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              const res = await apiFetch<{
                                user: {id: string; username: string; full_name: string};
                                logs: AuditLogRecord[];
                              }>(`/api/admin/users/${u.id}/activity`, {}, token);
                              setActivityModal(res);
                            }}
                            title={lang === 'so' ? 'Dhaqdhaqaaqa' : 'Activity Logs'}
                            className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            <Activity className="w-3.5 h-3.5" />
                          </button>

                          {u.role !== 'SUPER_ADMIN' && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditUser(u)}
                                title={lang === 'so' ? 'Wax ka beddel' : 'Edit'}
                                className="p-1.5 rounded-md border border-slate-200 text-navy-700 hover:bg-slate-100 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setResetPwdUser(u);
                                  setResetPwdValue('');
                                }}
                                title={lang === 'so' ? 'Dib u deji ereyga sirta' : 'Reset Password'}
                                className="p-1.5 rounded-md border border-slate-200 text-amber-700 hover:bg-amber-50 cursor-pointer"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleUserActive(u)}
                                title={u.is_active ? 'Suspend' : 'Activate'}
                                className={`p-1.5 rounded-md border cursor-pointer ${
                                  u.is_active
                                    ? 'border-amber-200 text-amber-700 hover:bg-amber-50'
                                    : 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                                }`}
                              >
                                {u.is_active ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteUser(u)}
                                title={lang === 'so' ? 'Tirtir isticmaalaha' : 'Delete User'}
                                className="p-1.5 rounded-md border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Delete User Confirmation Modal */}
          {confirmDeleteUser && (
            <div className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
                <h3 className="font-display font-bold text-navy-900">
                  {lang === 'so' ? 'Xaqiiji Tirtiridda Isticmaalaha' : 'Confirm User Deletion'}
                </h3>
                <p className="text-xs text-slate-600">
                  {lang === 'so'
                    ? `Ma hubtaa inaad tirtirto akoonka "${confirmDeleteUser.full_name}" (${confirmDeleteUser.username})?`
                    : `Are you sure you want to permanently delete user "${confirmDeleteUser.full_name}" (${confirmDeleteUser.username})?`}
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteUser(null)}
                    className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    {lang === 'so' ? 'Jooji' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteUserConfirmed}
                    className="px-5 py-2 bg-red-700 hover:bg-red-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    {lang === 'so' ? 'Tirtir Akoonka' : 'Delete User'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Create / Edit User Modal */}
          {userModalOpen && (
            <div className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="font-display font-bold text-navy-900">
                    {editingUser
                      ? lang === 'so'
                        ? `Wax Ka Beddel: ${editingUser.username}`
                        : `Edit User: ${editingUser.username}`
                      : lang === 'so'
                        ? 'Diiwaangeli Isticmaale Cusub (USER)'
                        : 'Register Ordinary User'}
                  </h3>
                  <button type="button" onClick={() => setUserModalOpen(false)} className="text-slate-500 cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <form onSubmit={handleSaveUser} className="p-6 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {!editingUser && (
                      <>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            {lang === 'so' ? 'Magaca Isticmaalaha *' : 'Username *'}
                          </label>
                          <input
                            required
                            value={userForm.username}
                            onChange={(e) => setUserForm({...userForm, username: e.target.value})}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            {lang === 'so' ? 'Ereyga Sirta Ku Meel Gaar *' : 'Temporary Password *'}
                          </label>
                          <input
                            required
                            type="password"
                            value={userForm.password}
                            onChange={(e) => setUserForm({...userForm, password: e.target.value})}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                          />
                        </div>
                      </>
                    )}
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {lang === 'so' ? 'Magaca Buuxa *' : 'Full Name *'}
                      </label>
                      <input
                        required
                        value={userForm.full_name}
                        onChange={(e) => setUserForm({...userForm, full_name: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {lang === 'so' ? 'Darajada Doorka (Role Title)' : 'Role Title'}
                      </label>
                      <select
                        value={userForm.role_title}
                        onChange={(e) => setUserForm({...userForm, role_title: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      >
                        {ROLE_TITLE_OPTIONS.map((rt) => (
                          <option key={rt} value={rt}>
                            {rt}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {lang === 'so' ? 'Xaaladda Akoonka' : 'Account Status'}
                      </label>
                      <select
                        value={userForm.status}
                        onChange={(e) => setUserForm({...userForm, status: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      >
                        <option value="Active">Active</option>
                        <option value="Inactive">Inactive</option>
                        <option value="Suspended">Suspended</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {lang === 'so' ? 'Saldhigga *' : 'Police Station *'}
                      </label>
                      <input
                        required
                        list="ppcms-station-list"
                        value={userForm.station}
                        onChange={(e) => setUserForm({...userForm, station: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                      <datalist id="ppcms-station-list">
                        {stations.map((s) => (
                          <option key={s.id} value={s.name} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {lang === 'so' ? 'Waaxda *' : 'Department *'}
                      </label>
                      <input
                        required
                        value={userForm.department}
                        onChange={(e) => setUserForm({...userForm, department: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {lang === 'so' ? 'Lambarka Aqoonsiga' : 'Badge Number'}
                      </label>
                      <input
                        value={userForm.badge_number}
                        onChange={(e) => setUserForm({...userForm, badge_number: e.target.value})}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-2">
                      {lang === 'so' ? 'Qaybaha La Oggol Yahay (Modules)' : 'Permitted Modules'}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {ALL_MODULES.map((mod) => {
                        const checked = userForm.permissions.includes(mod);
                        return (
                          <label
                            key={mod}
                            className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 text-xs cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const next = e.target.checked
                                  ? [...userForm.permissions, mod]
                                  : userForm.permissions.filter((m) => m !== mod);
                                setUserForm({...userForm, permissions: next});
                              }}
                            />
                            <span>{MODULE_LABELS[mod][lang]}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="text-xs font-semibold text-slate-700 mb-2">
                      {lang === 'so'
                        ? 'Awoodaha Ficilka Faahfaahsan (Action Permissions)'
                        : 'Granular Action Permissions'}
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {ALL_ACTIONS.map((act) => {
                        const checked = Boolean(userForm.action_permissions[act]);
                        return (
                          <label
                            key={act}
                            className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 bg-slate-50 text-xs cursor-pointer"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const nextVal = e.target.checked;
                                setUserForm({
                                  ...userForm,
                                  action_permissions: {
                                    ...userForm.action_permissions,
                                    [act]: nextVal,
                                  },
                                  can_delete_records:
                                    act === 'delete' ? nextVal : userForm.can_delete_records,
                                });
                              }}
                            />
                            <span>{ACTION_LABELS[act][lang]}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setUserModalOpen(false)}
                      className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      {lang === 'so' ? 'Jooji' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 bg-navy-900 text-white rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      {lang === 'so' ? 'Kaydi' : 'Save'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* Reset User Password Modal */}
          {resetPwdUser && (
            <div className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
                <h3 className="font-display font-bold text-navy-900">
                  {lang === 'so' ? 'Dib u Deji Ereyga Sirta ah' : 'Reset User Password'}: {resetPwdUser.username}
                </h3>
                <form onSubmit={handleResetUserPassword} className="space-y-4">
                  <input
                    type="password"
                    required
                    placeholder={lang === 'so' ? 'Ereyga sirta cusub ee ku meel gaarka ah' : 'New temporary password'}
                    value={resetPwdValue}
                    onChange={(e) => setResetPwdValue(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setResetPwdUser(null)}
                      className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      {lang === 'so' ? 'Jooji' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 bg-navy-900 text-white rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      {lang === 'so' ? 'Xaqiiji' : 'Reset Password'}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}

          {/* User Activity Modal */}
          {activityModal && (
            <div className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[85vh] overflow-y-auto">
                <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="font-display font-bold text-navy-900">
                    {lang === 'so' ? 'Dhaqdhaqaaqa Isticmaalaha' : 'User Activity Logs'}: {activityModal.user.full_name}
                  </h3>
                  <button type="button" onClick={() => setActivityModal(null)} className="text-slate-500 cursor-pointer">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="divide-y divide-slate-100 p-4">
                  {activityModal.logs.length === 0 ? (
                    <p className="text-sm text-slate-500 py-6 text-center">
                      {lang === 'so' ? 'Weli wax dhaqdhaqaaq ah ma jiro.' : 'No activity recorded yet.'}
                    </p>
                  ) : (
                    activityModal.logs.map((log) => (
                      <div key={log.id} className="py-3 text-xs">
                        <div className="flex justify-between font-mono text-slate-500">
                          <span className="font-semibold text-navy-800">{log.action}</span>
                          <span className="tabular-nums">{new Date(log.created_at).toLocaleString()}</span>
                        </div>
                        <p className="text-slate-800 mt-1">{log.details}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* E. DATABASE BACKUP & RECOVERY */}
      {tab === 'backups' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-display font-bold text-navy-900 text-base flex items-center gap-2">
                    <Database className="w-4 h-4 text-gold-600" />
                    <span>{lang === 'so' ? 'Kaydinta Xogta (Manual & Scheduled Backup)' : 'SQLite Database Backups'}</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    {lang === 'so'
                      ? 'Samee nuqul ammaan ah oo xogta nidaamka ah ama soo deji faylka .db.'
                      : 'Create instant snapshots of the operational SQLite database or download copies.'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={busyBackup}
                  onClick={handleCreateBackup}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-lg cursor-pointer disabled:opacity-50"
                >
                  <Database className="w-4 h-4 text-gold-400" />
                  <span>{busyBackup ? '...' : lang === 'so' ? 'Samee Backup Hadda' : 'Create Manual Backup'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-slate-300 bg-white hover:bg-slate-50 text-navy-900 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{lang === 'so' ? 'Dhoofi JSON Snapshot' : 'Export JSON Snapshot'}</span>
                </button>
              </div>
            </div>

            <form onSubmit={handleUploadRestoreFile} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="font-display font-bold text-navy-900 text-base flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-amber-600" />
                <span>{lang === 'so' ? 'Ka Soo Celi Fayl Kayd ah (.db)' : 'Restore From Uploaded .db File'}</span>
              </h3>
              <p className="text-xs text-slate-500">
                {lang === 'so'
                  ? 'Kahor inta aan la soo celin xogta, nidaamku wuxuu si toos ah u qaadaa kayd badbaado (pre-restore snapshot).'
                  : 'Before restoring, the server automatically preserves a pre-restore safety backup.'}
              </p>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="file"
                  accept=".db"
                  onChange={(e) => setRestoreFile(e.target.files?.[0] || null)}
                  className="flex-1 text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:bg-slate-100 file:text-navy-900 file:font-semibold"
                />
                <button
                  type="submit"
                  disabled={busyBackup || !restoreFile}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold rounded-lg disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{lang === 'so' ? 'Soo Celi Xogta' : 'Upload & Restore'}</span>
                </button>
              </div>
            </form>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-navy-900 text-base">
                {lang === 'so' ? 'Taariikhda Kaydadka Xogta' : 'Backup Archive History'} ({backups.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-3 px-4">{lang === 'so' ? 'Faylka' : 'Filename'}</th>
                    <th className="py-3 px-4">{lang === 'so' ? 'Nooca' : 'Type'}</th>
                    <th className="py-3 px-4">{lang === 'so' ? 'Cabbirka' : 'Size'}</th>
                    <th className="py-3 px-4">{lang === 'so' ? 'Abuuray' : 'Created By'}</th>
                    <th className="py-3 px-4">{lang === 'so' ? 'Taariikhda' : 'Timestamp'}</th>
                    <th className="py-3 px-4 text-right">{lang === 'so' ? 'Hawlaha' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {backups.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-mono font-semibold text-navy-900">{b.filename}</td>
                      <td className="py-3 px-4 text-slate-700">{b.backup_type}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                        {Math.max(1, Math.round((b.file_size || 0) / 1024))} KB
                      </td>
                      <td className="py-3 px-4 text-slate-700">{b.created_by}</td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-500">
                        {new Date(b.created_at).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              downloadAuthenticatedFile(
                                `/api/admin/backups/${b.id}/download`,
                                token,
                                b.filename
                              ).catch(flashError)
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 bg-white hover:bg-slate-100 rounded text-navy-900 font-semibold cursor-pointer"
                          >
                            <Download className="w-3 h-3" />
                            <span>{lang === 'so' ? 'Soo Deji' : 'Download'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRestoreBackup(b)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 border border-amber-300 bg-amber-50 hover:bg-amber-100 rounded text-amber-800 font-semibold cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>{lang === 'so' ? 'Soo Celi' : 'Restore'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteBackup(b.id)}
                            className="p-1.5 border border-red-200 rounded text-red-700 hover:bg-red-50 cursor-pointer"
                            title={lang === 'so' ? 'Tirtir' : 'Delete'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {backups.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-400">
                        {lang === 'so' ? 'Weli kayd xog ah lama abuurin.' : 'No database backups recorded yet.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Restore Confirmation Modal */}
          {confirmRestoreBackup && (
            <div className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
                <h3 className="font-display font-bold text-navy-900">
                  {lang === 'so' ? 'Xaqiiji Soo Celinta Xogta' : 'Confirm Database Restore'}
                </h3>
                <p className="text-xs text-slate-600">
                  {lang === 'so'
                    ? `Ma hubtaa inaad xogta nidaamka dib uga soo celiso faylka "${confirmRestoreBackup.filename}"?`
                    : `Restore the database from "${confirmRestoreBackup.filename}"? A pre-restore snapshot will be saved automatically.`}
                </p>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmRestoreBackup(null)}
                    className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    {lang === 'so' ? 'Jooji' : 'Cancel'}
                  </button>
                  <button
                    type="button"
                    disabled={busyBackup}
                    onClick={handleRestoreFromBackupConfirmed}
                    className="px-5 py-2 bg-amber-700 hover:bg-amber-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    {lang === 'so' ? 'Soo Celi Hadda' : 'Restore Now'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* F. SECURITY SETTINGS, ADMIN PASSWORD CHANGE, SESSIONS, LOGIN ATTEMPTS & AUDIT LOGS */}
      {tab === 'security' && (
        <div className="space-y-6">
          {/* Super Admin Credential & Password Change Card */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (adminNewPwd !== adminConfirmPwd) {
                flashError(
                  new Error(
                    lang === 'so'
                      ? 'Labada erey sir ah ee cusub isma laha.'
                      : 'New passwords do not match.'
                  )
                );
                return;
              }
              try {
                const res = await apiFetch<{ok: boolean; user?: AuthUser}>(
                  '/api/auth/change-password',
                  {
                    method: 'POST',
                    body: JSON.stringify({
                      currentPassword: adminCurrentPwd,
                      newPassword: adminNewPwd,
                      ...(adminNewUsername.trim() ? {newUsername: adminNewUsername.trim()} : {}),
                    }),
                  },
                  token
                );
                if (res.user) {
                  onUserUpdated(res.user);
                }
                setAdminCurrentPwd('');
                setAdminNewPwd('');
                setAdminConfirmPwd('');
                setAdminNewUsername('');
                flashSuccess(
                  lang === 'so'
                    ? 'Ereyga sirta ah iyo xogta gelitaanka Maamulaha Sare waa la cusboonaysiiyay.'
                    : 'Super Admin password and login credentials updated securely.'
                );
                loadSecurityData();
                loadUsers();
              } catch (err) {
                flashError(err);
              }
            }}
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-bold text-navy-900 text-base flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-gold-600" />
                  <span>
                    {lang === 'so'
                      ? 'Beddel Ereyga Sirta ah ee Maamulaha Sare'
                      : 'Change Super Admin Password & Credentials'}
                  </span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lang === 'so'
                    ? `Magaca hadda shaqaynaya: ${currentUser.username} · Isbeddelku si joogto ah ayuu ugu kaydsamaa xogta.`
                    : `Active username: ${currentUser.username} · Changes are permanently hashed and stored in the database.`}
                </p>
              </div>
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1 rounded-lg self-start">
                {lang === 'so' ? 'Sirta Rasmiga ah waa Firfircoon' : 'Custom Credentials Active'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'so' ? 'Magaca Isticmaalaha Cusub (Ikhtiyaari)' : 'New Username (Optional)'}
                </label>
                <input
                  type="text"
                  autoComplete="username"
                  placeholder={currentUser.username}
                  value={adminNewUsername}
                  onChange={(e) => setAdminNewUsername(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'so' ? 'Ereyga Sirta ah ee Hadda *' : 'Current Password *'}
                </label>
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  value={adminCurrentPwd}
                  onChange={(e) => setAdminCurrentPwd(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'so' ? 'Ereyga Sirta ah ee Cusub *' : 'New Password *'}
                </label>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={adminNewPwd}
                  onChange={(e) => setAdminNewPwd(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'so' ? 'Xaqiiji Ereyga Cusub *' : 'Confirm New Password *'}
                </label>
                <input
                  type="password"
                  required
                  autoComplete="new-password"
                  value={adminConfirmPwd}
                  onChange={(e) => setAdminConfirmPwd(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <KeyRound className="w-4 h-4 text-gold-400" />
                <span>
                  {lang === 'so' ? 'Kaydi Ereyga Sirta Cusub' : 'Update Admin Credentials'}
                </span>
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleSaveSettings}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <h3 className="font-display font-bold text-navy-900 text-base">
                {lang === 'so' ? 'Siyaasadda Amniga & Ereyada Sirta' : 'Password & Session Policies'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Dhererka Ugu Yar ee Sirta' : 'Min Password Length'}
                  </label>
                  <input
                    type="number"
                    min={6}
                    max={32}
                    value={settingsForm.min_password_length || '8'}
                    onChange={(e) =>
                      setSettingsForm({...settingsForm, min_password_length: e.target.value})
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Isku Dayada Khaldan ee Xiridda' : 'Max Failed Login Attempts'}
                  </label>
                  <input
                    type="number"
                    min={3}
                    max={20}
                    value={settingsForm.max_login_attempts || '5'}
                    onChange={(e) =>
                      setSettingsForm({...settingsForm, max_login_attempts: e.target.value})
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Muddada Fadhiga (Daqiiqado)' : 'Session Timeout (Minutes)'}
                  </label>
                  <input
                    type="number"
                    min={15}
                    max={1440}
                    value={settingsForm.session_timeout_minutes || '120'}
                    onChange={(e) =>
                      setSettingsForm({...settingsForm, session_timeout_minutes: e.target.value})
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono tabular-nums"
                  />
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 text-xs text-slate-700 pb-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settingsForm.require_strong_password === '1'}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          require_strong_password: e.target.checked ? '1' : '0',
                        })
                      }
                    />
                    <span>
                      {lang === 'so' ? 'Shuruudda sir adag (A-Z, a-z, 0-9)' : 'Require strong complexity'}
                    </span>
                  </label>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  {lang === 'so' ? 'Kaydi Amniga' : 'Save Security Policy'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 border border-slate-300 bg-white hover:bg-slate-50 text-navy-900 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{lang === 'so' ? 'Soo Deji Backup (JSON)' : 'Export System Backup'}</span>
                </button>
              </div>
            </form>

            {/* Active Sessions */}
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="font-display font-bold text-navy-900 text-base">
                {lang === 'so' ? 'Fadhiyada Hadda Furan (Sessions)' : 'Active Sessions'}
              </h3>
              <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                {sessions.map((s) => (
                  <div key={s.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                    <div>
                      <p className="font-semibold text-navy-900">
                        {s.full_name} ({s.username})
                      </p>
                      <p className="font-mono text-slate-500 tabular-nums">
                        {s.ip_address} · {new Date(s.created_at).toLocaleString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiFetch(`/api/admin/sessions/${s.id}/revoke`, {method: 'POST'}, token);
                          loadSecurityData();
                        } catch (err) {
                          flashError(err);
                        }
                      }}
                      className="px-2.5 py-1 border border-red-200 text-red-700 rounded-md hover:bg-red-50 cursor-pointer"
                    >
                      {lang === 'so' ? 'Jooji' : 'Revoke'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Login Attempts Monitor */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h3 className="font-display font-bold text-navy-900 text-base">
                {lang === 'so' ? 'La Socodka Isku Dayada Gelitaanka' : 'Login Attempt Monitoring'}
              </h3>
            </div>
            <div className="overflow-x-auto max-h-64">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 px-4">{lang === 'so' ? 'Waqtiga' : 'Time'}</th>
                    <th className="py-2.5 px-4">{lang === 'so' ? 'Magaca' : 'Username'}</th>
                    <th className="py-2.5 px-4">{lang === 'so' ? 'Natiijada' : 'Result'}</th>
                    <th className="py-2.5 px-4">{lang === 'so' ? 'Sababta' : 'Reason'}</th>
                    <th className="py-2.5 px-4">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loginAttempts.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500">
                        {new Date(a.created_at).toLocaleString()}
                      </td>
                      <td className="py-2.5 px-4 font-mono font-semibold text-navy-900">{a.username}</td>
                      <td className="py-2.5 px-4 font-semibold">
                        <span className={a.success === 1 ? 'text-emerald-700' : 'text-red-700'}>
                          {a.success === 1 ? (lang === 'so' ? 'Guul' : 'Success') : (lang === 'so' ? 'Fashilmay' : 'Failed')}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-slate-600">{a.reason}</td>
                      <td className="py-2.5 px-4 font-mono text-slate-500">{a.ip_address}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Permanent Audit Logs */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="font-display font-bold text-navy-900 text-base">
                {lang === 'so' ? 'Diiwaanka Joogtada ah ee Maamulka (Audit Logs)' : 'Permanent Audit Logs'}
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={auditFilter}
                  onChange={(e) => setAuditFilter(e.target.value)}
                  placeholder={lang === 'so' ? 'Shaandhee diiwaanka...' : 'Filter audit logs...'}
                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs max-w-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    const filtered = auditLogs.filter((l) => {
                      const q = auditFilter.toLowerCase();
                      return (
                        !q ||
                        l.username.toLowerCase().includes(q) ||
                        l.action.toLowerCase().includes(q) ||
                        l.details.toLowerCase().includes(q)
                      );
                    });
                    exportOfficialTablePdf({
                      branding,
                      title: lang === 'so' ? 'Diiwaanka Joogtada ah ee Maamulka' : 'Permanent System Audit Logs',
                      subtitle: `Total Entries: ${filtered.length}`,
                      generatedBy: currentUser.full_name,
                      columns: ['Time', 'Actor', 'Action', 'Details'],
                      rows: filtered.slice(0, 120).map((l) => [
                        new Date(l.created_at).toLocaleString(),
                        l.username,
                        l.action,
                        l.details,
                      ]),
                      filename: 'PPCMS-Audit-Logs.pdf',
                      token,
                      module: 'audit_logs',
                    });
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-navy-900 text-white rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5 text-gold-400" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const filtered = auditLogs.filter((l) => {
                      const q = auditFilter.toLowerCase();
                      return (
                        !q ||
                        l.username.toLowerCase().includes(q) ||
                        l.action.toLowerCase().includes(q) ||
                        l.details.toLowerCase().includes(q)
                      );
                    });
                    exportExcelReport({
                      sheets: [
                        {
                          name: 'AuditLogs',
                          columns: ['Timestamp', 'Username', 'Role', 'Action', 'Module', 'Details', 'IP'],
                          rows: filtered.map((l) => [
                            l.created_at,
                            l.username,
                            l.user_role,
                            l.action,
                            l.module,
                            l.details,
                            l.ip_address,
                          ]),
                        },
                      ],
                      filename: 'PPCMS-Audit-Logs.xlsx',
                      token,
                      module: 'audit_logs',
                      title: 'Admin Audit Logs Excel',
                    });
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-navy-900 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  <span>Excel</span>
                </button>
              </div>
            </div>
            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 px-4">{lang === 'so' ? 'Waqtiga' : 'Time'}</th>
                    <th className="py-2.5 px-4">{lang === 'so' ? 'Isticmaalaha' : 'Actor'}</th>
                    <th className="py-2.5 px-4">{lang === 'so' ? 'Falka' : 'Action'}</th>
                    <th className="py-2.5 px-4">{lang === 'so' ? 'Faahfaahinta' : 'Details'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs
                    .filter((l) => {
                      const q = auditFilter.toLowerCase();
                      return (
                        !q ||
                        l.username.toLowerCase().includes(q) ||
                        l.action.toLowerCase().includes(q) ||
                        l.details.toLowerCase().includes(q)
                      );
                    })
                    .map((l) => (
                      <tr key={l.id}>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {new Date(l.created_at).toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 font-mono font-semibold text-navy-900">
                          {l.username}
                        </td>
                        <td className="py-2.5 px-4 font-mono text-navy-700">{l.action}</td>
                        <td className="py-2.5 px-4 text-slate-700">{l.details}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
