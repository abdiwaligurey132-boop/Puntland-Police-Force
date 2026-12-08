export type Language = 'so' | 'en';
export type UserRole = 'SUPER_ADMIN' | 'USER';
export type AppModule =
  | 'dashboard'
  | 'criminals'
  | 'cases'
  | 'evidence'
  | 'officers'
  | 'stations'
  | 'communications'
  | 'reports'
  | 'audit_logs';

export type ActionPermission =
  | 'view'
  | 'create'
  | 'edit'
  | 'delete'
  | 'approve'
  | 'export_pdf'
  | 'download'
  | 'manage';

export type ActionPermissionsMap = Record<ActionPermission, boolean>;

export interface LogoItem {
  id: string;
  name: string;
  file_path: string;
  mime_type: string;
  is_builtin: number;
  created_at: string;
}

export interface HomepageImageItem {
  id: string;
  title: string;
  caption: string;
  file_path: string;
  display_order: number;
  in_slideshow: number;
  is_main: number;
  is_builtin: number;
  created_at: string;
}

export interface PublicBranding {
  systemName: string;
  systemShortName: string;
  organizationName: string;
  contactPhone: string;
  contactEmail: string;
  contactAddress: string;
  defaultLanguage: Language;
  primaryColor?: string;
  accentColor?: string;
  activeLogo: LogoItem | null;
  mainImage: HomepageImageItem | null;
  slideshowEnabled: boolean;
  slideshowIntervalMs: number;
  slideshowImages: HomepageImageItem[];
  allHomepageImages: HomepageImageItem[];
}

export interface AuthUser {
  id: string;
  username: string;
  full_name: string;
  role: UserRole;
  role_title: string;
  status: string;
  station: string;
  department: string;
  badge_number: string;
  must_change_password: boolean;
  permissions: AppModule[];
  action_permissions: ActionPermissionsMap;
  can_delete_records: boolean;
}

export interface ManagedUser {
  id: string;
  username: string;
  full_name: string;
  role: UserRole;
  role_title: string;
  status: string;
  station: string;
  department: string;
  badge_number: string;
  is_active: boolean;
  must_change_password: boolean;
  permissions: AppModule[];
  action_permissions: ActionPermissionsMap;
  can_delete_records: boolean;
  failed_attempts: number;
  locked_until: string | null;
  last_login_at: string | null;
  created_at: string;
}

export interface CriminalRecord {
  id: string;
  record_number: string;
  full_name: string;
  alias: string;
  national_id: string;
  gender: string;
  age: number | null;
  dob: string;
  address: string;
  offense_category: string;
  case_number: string;
  registration_date: string;
  photo_path: string;
  risk_level: string;
  status: string;
  station_name: string;
  region?: string;
  is_confidential?: number;
  notes: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CaseRecord {
  id: string;
  case_number: string;
  title: string;
  crime_type: string;
  priority: string;
  status: string;
  station_name: string;
  region?: string;
  lead_officer: string;
  suspect_name: string;
  incident_date: string;
  summary: string;
  authorized_notes?: string;
  is_confidential?: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface CaseAttachmentRecord {
  id: string;
  case_id: string;
  file_name: string;
  mime_type: string;
  file_size: number;
  uploaded_by: string;
  created_at: string;
}

export interface CaseHistoryRecord {
  id: string;
  case_id: string;
  action: string;
  old_status: string;
  new_status: string;
  note: string;
  actor_name: string;
  station_name: string;
  created_at: string;
}

export interface EvidenceRecord {
  id: string;
  evidence_code: string;
  case_number: string;
  item_name: string;
  category: string;
  custody_location: string;
  collected_by: string;
  collected_at: string;
  chain_status: string;
  description: string;
  created_by: string;
  created_at: string;
}

export interface OfficerRecord {
  id: string;
  badge_number: string;
  full_name: string;
  gender?: string;
  rank: string;
  station_name: string;
  region?: string;
  district?: string;
  department: string;
  phone: string;
  address: string;
  registration_date: string;
  photo_path: string;
  status: string;
  created_at: string;
}

export interface OfficerHistoryRecord {
  id: string;
  officer_id: string;
  action: string;
  details: string;
  actor_name: string;
  created_at: string;
}

export interface StationRecord {
  id: string;
  code: string;
  name: string;
  region: string;
  district?: string;
  commander: string;
  commander_photo_path?: string;
  phone: string;
  email?: string;
  address?: string;
  logo_path?: string;
  officer_count: number;
  status: string;
  created_at: string;
}

export interface InterStationAttachment {
  id: string;
  request_id: string;
  response_id: string | null;
  file_name: string;
  mime_type: string;
  file_size: number;
  uploaded_by: string;
  created_at: string;
}

export interface InterStationResponse {
  id: string;
  request_id: string;
  reference_number: string;
  related_case_number: string;
  responding_station: string;
  responding_officer_id: string;
  responding_officer_name: string;
  response_date: string;
  message: string;
  case_status: string;
  authorized_signature: string;
  station_logo_path: string;
  created_at: string;
}

export interface InterStationRequest {
  id: string;
  reference_number: string;
  sending_station: string;
  receiving_station: string;
  requesting_officer_id: string;
  requesting_officer_name: string;
  related_case_number: string;
  request_date: string;
  subject: string;
  message: string;
  priority: string;
  status: string;
  approved_for_sharing: boolean;
  approved_by: string;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
  responses: InterStationResponse[];
  attachments: InterStationAttachment[];
}

export interface NotificationRecord {
  id: string;
  target_role: string;
  target_station: string;
  target_user_id: string;
  type: string;
  title: string;
  message: string;
  related_id: string;
  related_module: string;
  created_by: string;
  created_at: string;
  is_read: boolean;
}

export interface BackupRecord {
  id: string;
  filename: string;
  backup_type: string;
  file_size: number;
  status: string;
  created_by: string;
  created_at: string;
  exists?: boolean;
}

export interface AuditLogRecord {
  id: string;
  user_id: string | null;
  username: string;
  user_role: string | null;
  action: string;
  module: string;
  target_id: string | null;
  station?: string;
  details: string;
  ip_address: string | null;
  created_at: string;
}

export interface LoginAttemptRecord {
  id: string;
  username: string;
  success: number;
  reason: string | null;
  ip_address: string | null;
  created_at: string;
}

export interface SessionRecord {
  id: string;
  user_id: string;
  username: string;
  full_name: string;
  role: UserRole;
  ip_address: string;
  user_agent: string;
  expires_at: string;
  created_at: string;
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (!(options.body instanceof FormData) && options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function downloadAuthenticatedFile(
  url: string,
  token: string,
  fallbackFilename: string
): Promise<void> {
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Download failed (${res.status})`);
  }
  const blob = await res.blob();
  const disp = res.headers.get('Content-Disposition') || '';
  const match = /filename="?([^"]+)"?/i.exec(disp);
  const filename = match?.[1] || fallbackFilename;
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}
