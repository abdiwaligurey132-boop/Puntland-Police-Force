export type Language = 'so' | 'en';
export type UserRole = 'SUPER_ADMIN' | 'USER';
export type AppModule =
  | 'dashboard'
  | 'criminals'
  | 'cases'
  | 'evidence'
  | 'officers'
  | 'stations'
  | 'reports';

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
  station: string;
  department: string;
  badge_number: string;
  must_change_password: boolean;
  permissions: AppModule[];
  can_delete_records: boolean;
}

export interface ManagedUser {
  id: string;
  username: string;
  full_name: string;
  role: UserRole;
  station: string;
  department: string;
  badge_number: string;
  is_active: boolean;
  must_change_password: boolean;
  permissions: AppModule[];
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
  dob: string;
  address: string;
  offense_category: string;
  risk_level: string;
  status: string;
  station_name: string;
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
  lead_officer: string;
  suspect_name: string;
  incident_date: string;
  summary: string;
  created_by: string;
  created_at: string;
  updated_at: string;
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
  rank: string;
  station_name: string;
  department: string;
  phone: string;
  status: string;
  created_at: string;
}

export interface StationRecord {
  id: string;
  code: string;
  name: string;
  region: string;
  commander: string;
  phone: string;
  officer_count: number;
  status: string;
  created_at: string;
}

export interface AuditLogRecord {
  id: string;
  user_id: string | null;
  username: string;
  user_role: string | null;
  action: string;
  module: string;
  target_id: string | null;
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
