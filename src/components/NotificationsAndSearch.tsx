import {useEffect, useState, type FormEvent} from 'react';
import {
  Activity,
  AlertCircle,
  Bell,
  CheckCheck,
  CheckCircle2,
  FileDown,
  Megaphone,
  Search,
} from 'lucide-react';
import {
  apiFetch,
  type AppModule,
  type AuditLogRecord,
  type AuthUser,
  type CaseRecord,
  type CriminalRecord,
  type InterStationRequest,
  type Language,
  type NotificationRecord,
  type OfficerRecord,
  type PublicBranding,
  type StationRecord,
} from '../types.ts';
import {PUNTLAND_REGIONS} from '../i18n.ts';
import {exportExcelReport, exportOfficialTablePdf} from './PdfExport.ts';

// ============================================================================
// NOTIFICATION CENTER VIEW
// ============================================================================
export function NotificationCenterView({
  token,
  user,
  lang,
  onNavigateModule,
  onUnreadChange,
}: {
  token: string;
  user: AuthUser;
  lang: Language;
  onNavigateModule: (mod: AppModule) => void;
  onUnreadChange: (count: number) => void;
}) {
  const [items, setItems] = useState<NotificationRecord[]>([]);
  const [stations, setStations] = useState<StationRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterUnread, setFilterUnread] = useState(false);
  const [annForm, setAnnForm] = useState({title: '', message: '', targetStation: ''});
  const [statusMsg, setStatusMsg] = useState('');
  const [errMsg, setErrMsg] = useState('');

  async function loadNotifications() {
    setLoading(true);
    try {
      const res = await apiFetch<{items: NotificationRecord[]; unreadCount: number}>(
        '/api/notifications',
        {},
        token
      );
      setItems(res.items);
      onUnreadChange(res.unreadCount);
      if (user.role === 'SUPER_ADMIN') {
        const stRes = await apiFetch<{items: StationRecord[]}>('/api/stations', {}, token).catch(() => ({items: []}));
        setStations(stRes.items);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNotifications();
  }, [token]);

  async function markRead(n: NotificationRecord) {
    await apiFetch(`/api/notifications/${n.id}/read`, {method: 'POST'}, token).catch(() => {});
    await loadNotifications();
  }

  async function markAllRead() {
    await apiFetch('/api/notifications/read-all', {method: 'POST'}, token).catch(() => {});
    await loadNotifications();
  }

  async function handleSendAnnouncement(e: FormEvent) {
    e.preventDefault();
    setErrMsg('');
    setStatusMsg('');
    try {
      await apiFetch(
        '/api/admin/announcements',
        {method: 'POST', body: JSON.stringify(annForm)},
        token
      );
      setAnnForm({title: '', message: '', targetStation: ''});
      setStatusMsg(lang === 'so' ? 'Ogeysiiska rasmiga ah waa la diray.' : 'Official announcement sent.');
      await loadNotifications();
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : 'Dirista ogeysiisku way fashilantay.');
    }
  }

  const visible = filterUnread ? items.filter((i) => !i.is_read) : items;

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-navy-900 inline-flex items-center gap-2">
            <Bell className="w-5 h-5 text-navy-700" />
            <span>{lang === 'so' ? 'Xarunta Ogeysiisyada Rasmiga ah' : 'Official Notification Center'}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'so'
              ? 'Kiisaska cusub, xiriirka saldhigyada, ansixinta wadaagga, iyo ogeysiisyada Taliska.'
              : 'Case updates, inter-station requests, sharing approvals, and command announcements.'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setFilterUnread((v) => !v)}
            className={`px-3 py-2 border rounded-lg text-xs font-semibold cursor-pointer ${
              filterUnread ? 'bg-navy-900 text-white border-navy-900' : 'bg-white text-slate-700 border-slate-200'
            }`}
          >
            {filterUnread
              ? lang === 'so' ? 'Muuji Dhammaan' : 'Show All'
              : lang === 'so' ? 'Aan La Akhrin Keliya' : 'Unread Only'}
          </button>
          <button
            type="button"
            onClick={markAllRead}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 bg-slate-50 hover:bg-slate-100 rounded-lg text-xs font-semibold text-navy-900 cursor-pointer"
          >
            <CheckCheck className="w-4 h-4" />
            <span>{lang === 'so' ? 'Dhammaan Waa La Akhriyay' : 'Mark All Read'}</span>
          </button>
        </div>
      </div>

      {user.role === 'SUPER_ADMIN' && (
        <form onSubmit={handleSendAnnouncement} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h3 className="font-display font-bold text-sm text-navy-900 inline-flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-gold-600" />
            <span>{lang === 'so' ? 'Dir Ogeysiis Taliska Guud (Admin Announcement)' : 'Broadcast Command Announcement'}</span>
          </h3>
          {errMsg && (
            <p className="text-xs text-red-700 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4" />
              <span>{errMsg}</span>
            </p>
          )}
          {statusMsg && (
            <p className="text-xs text-emerald-700 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>{statusMsg}</span>
            </p>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={annForm.title}
              onChange={(e) => setAnnForm({...annForm, title: e.target.value})}
              placeholder={lang === 'so' ? 'Cinwaanka ogeysiiska...' : 'Announcement title...'}
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
            <select
              value={annForm.targetStation}
              onChange={(e) => setAnnForm({...annForm, targetStation: e.target.value})}
              className="px-3 py-2 border border-slate-300 rounded-lg text-xs"
            >
              <option value="">{lang === 'so' ? 'Dhammaan Saldhigyada Puntland' : 'All Stations (Broadcast)'}</option>
              {stations.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              required
              value={annForm.message}
              onChange={(e) => setAnnForm({...annForm, message: e.target.value})}
              placeholder={lang === 'so' ? 'Qoraalka ogeysiiska rasmiga ah...' : 'Announcement message...'}
              className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
            <button
              type="submit"
              className="px-4 py-2 bg-navy-900 hover:bg-navy-800 text-white rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {lang === 'so' ? 'Dir Ogeysiis' : 'Send Announcement'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">
            {lang === 'so' ? 'Waa la soo dejinayaa...' : 'Loading notifications...'}
          </div>
        ) : visible.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            {lang === 'so' ? 'Ma jiraan ogeysiisyo hadda.' : 'No notifications found.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {visible.map((n) => (
              <div
                key={n.id}
                className={`p-4 sm:px-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  !n.is_read ? 'bg-slate-50' : 'bg-white'
                }`}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2 text-xs">
                    {!n.is_read && <span className="font-bold text-gold-600">NEW ·</span>}
                    <span className="font-mono text-navy-700 font-semibold">{n.type}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-500 tabular-nums">
                      {new Date(n.created_at).toLocaleString()}
                    </span>
                  </div>
                  <p className="font-display font-bold text-sm text-slate-900">{n.title}</p>
                  <p className="text-xs text-slate-600">{n.message}</p>
                  <p className="text-[11px] text-slate-400">
                    {n.created_by} {n.target_station ? `· ${n.target_station}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {n.related_module &&
                    ['cases', 'communications', 'criminals', 'officers', 'stations'].includes(n.related_module) &&
                    (user.role === 'SUPER_ADMIN' || user.permissions.includes(n.related_module as AppModule)) && (
                      <button
                        type="button"
                        onClick={() => {
                          markRead(n);
                          onNavigateModule(n.related_module as AppModule);
                        }}
                        className="px-3 py-1.5 bg-navy-900 text-white rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        {lang === 'so' ? 'Fur Qaybta' : 'Open Module'}
                      </button>
                    )}
                  {!n.is_read && (
                    <button
                      type="button"
                      onClick={() => markRead(n)}
                      className="px-3 py-1.5 border border-slate-200 bg-white hover:bg-slate-100 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      {lang === 'so' ? 'Calamee Akhris' : 'Mark Read'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// GLOBAL SEARCH & MULTI-MODULE FILTER VIEW
// ============================================================================
export function GlobalSearchView({
  token,
  lang,
  onNavigateModule,
}: {
  token: string;
  user: AuthUser;
  lang: Language;
  onNavigateModule: (mod: AppModule) => void;
}) {
  const [q, setQ] = useState('');
  const [region, setRegion] = useState('');
  const [station, setStation] = useState('');
  const [status, setStatus] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<{
    criminals: CriminalRecord[];
    officers: OfficerRecord[];
    cases: CaseRecord[];
    stations: StationRecord[];
    communications: InterStationRequest[];
  }>({criminals: [], officers: [], cases: [], stations: [], communications: []});

  async function runSearch(e?: FormEvent) {
    if (e) e.preventDefault();
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (region) params.set('region', region);
      if (station.trim()) params.set('station', station.trim());
      if (status) params.set('status', status);
      if (dateFrom) params.set('dateFrom', dateFrom);
      if (dateTo) params.set('dateTo', dateTo);

      const res = await apiFetch<typeof results>(`/api/search?${params.toString()}`, {}, token);
      setResults(res);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    runSearch();
  }, [token]);

  const totalHits =
    results.criminals.length +
    results.cases.length +
    results.officers.length +
    results.stations.length +
    results.communications.length;

  return (
    <div className="space-y-5">
      <form onSubmit={runSearch} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h2 className="font-display text-lg font-bold text-navy-900">
            {lang === 'so' ? 'Raadinta Guud ee Nidaamka (Global Search)' : 'Global Multi-Module Search'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'so'
              ? 'Ka dhex raadi dambiilayaasha, kiisaska, saraakiisha, saldhigyada, iyo xiriirka saldhigyada hadba oggolaanshahaaga.'
              : 'Search across criminals, cases, officers, stations, and communications within your authorized scope.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={
                lang === 'so' ? 'Magac, lambar kiis, ID, ama erey...' : 'Name, case #, ID, or keyword...'
              }
              className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-lg text-xs"
            />
          </div>
          <select
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-xs"
          >
            <option value="">{lang === 'so' ? 'Dhammaan Gobollada' : 'All Regions'}</option>
            {PUNTLAND_REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={station}
            onChange={(e) => setStation(e.target.value)}
            placeholder={lang === 'so' ? 'Saldhigga...' : 'Station...'}
            className="px-3 py-2 border border-slate-300 rounded-lg text-xs"
          />
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
          />
          <div className="flex gap-2">
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
            />
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 bg-navy-900 hover:bg-navy-800 text-white rounded-lg text-xs font-semibold shrink-0 cursor-pointer"
            >
              {lang === 'so' ? 'Raadi' : 'Search'}
            </button>
          </div>
        </div>
      </form>

      <div className="text-xs font-semibold text-slate-600 tabular-nums">
        {lang === 'so' ? `Natiijooyinka la helay: ${totalHits}` : `Total matching records: ${totalHits}`}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Criminals */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-navy-900">
              {lang === 'so' ? 'Dambiilayaasha' : 'Criminal Records'} ({results.criminals.length})
            </h3>
            <button
              type="button"
              onClick={() => onNavigateModule('criminals')}
              className="text-xs font-semibold text-navy-700 cursor-pointer"
            >
              {lang === 'so' ? 'Fur Qaybta' : 'Open'}
            </button>
          </div>
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {results.criminals.slice(0, 12).map((c) => (
              <div key={c.id} className="px-5 py-2.5 text-xs">
                <p className="font-semibold text-slate-900">
                  <span className="font-mono text-navy-700">{c.record_number}</span> · {c.full_name}
                </p>
                <p className="text-slate-500">
                  {c.offense_category} · {c.station_name} · {c.status}
                </p>
              </div>
            ))}
            {results.criminals.length === 0 && (
              <p className="p-4 text-xs text-slate-400">{lang === 'so' ? 'Wax natiijo ah laguma helin.' : 'No matches.'}</p>
            )}
          </div>
        </div>

        {/* Cases */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-navy-900">
              {lang === 'so' ? 'Kiisaska' : 'Cases'} ({results.cases.length})
            </h3>
            <button
              type="button"
              onClick={() => onNavigateModule('cases')}
              className="text-xs font-semibold text-navy-700 cursor-pointer"
            >
              {lang === 'so' ? 'Fur Qaybta' : 'Open'}
            </button>
          </div>
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {results.cases.slice(0, 12).map((c) => (
              <div key={c.id} className="px-5 py-2.5 text-xs">
                <p className="font-semibold text-slate-900">
                  <span className="font-mono text-navy-700">{c.case_number}</span> · {c.title}
                </p>
                <p className="text-slate-500">
                  {c.crime_type} · {c.station_name} · {c.status}
                </p>
              </div>
            ))}
            {results.cases.length === 0 && (
              <p className="p-4 text-xs text-slate-400">{lang === 'so' ? 'Wax natiijo ah laguma helin.' : 'No matches.'}</p>
            )}
          </div>
        </div>

        {/* Officers */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-navy-900">
              {lang === 'so' ? 'Saraakiisha' : 'Officers'} ({results.officers.length})
            </h3>
            <button
              type="button"
              onClick={() => onNavigateModule('officers')}
              className="text-xs font-semibold text-navy-700 cursor-pointer"
            >
              {lang === 'so' ? 'Fur Qaybta' : 'Open'}
            </button>
          </div>
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {results.officers.slice(0, 12).map((o) => (
              <div key={o.id} className="px-5 py-2.5 text-xs">
                <p className="font-semibold text-slate-900">
                  <span className="font-mono text-navy-700">{o.badge_number}</span> · {o.full_name}
                </p>
                <p className="text-slate-500">
                  {o.rank} · {o.station_name} · {o.department}
                </p>
              </div>
            ))}
            {results.officers.length === 0 && (
              <p className="p-4 text-xs text-slate-400">{lang === 'so' ? 'Wax natiijo ah laguma helin.' : 'No matches.'}</p>
            )}
          </div>
        </div>

        {/* Stations & Inter-Station Communications */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-navy-900">
              {lang === 'so' ? 'Saldhigyada & Xiriirka' : 'Stations & Inter-Station Comms'} (
              {results.stations.length + results.communications.length})
            </h3>
            <button
              type="button"
              onClick={() => onNavigateModule('communications')}
              className="text-xs font-semibold text-navy-700 cursor-pointer"
            >
              {lang === 'so' ? 'Fur Xiriirka' : 'Open Comms'}
            </button>
          </div>
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {results.stations.map((s) => (
              <div key={s.id} className="px-5 py-2.5 text-xs">
                <p className="font-semibold text-slate-900">
                  <span className="font-mono text-navy-700">{s.code}</span> · {s.name}
                </p>
                <p className="text-slate-500">
                  {s.region} · {s.commander}
                </p>
              </div>
            ))}
            {results.communications.map((cm) => (
              <div key={cm.id} className="px-5 py-2.5 text-xs">
                <p className="font-semibold text-slate-900">
                  <span className="font-mono text-navy-700">{cm.reference_number}</span> · {cm.subject}
                </p>
                <p className="text-slate-500">
                  {cm.sending_station} → {cm.receiving_station} · {cm.status}
                </p>
              </div>
            ))}
            {results.stations.length + results.communications.length === 0 && (
              <p className="p-4 text-xs text-slate-400">{lang === 'so' ? 'Wax natiijo ah laguma helin.' : 'No matches.'}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// ACTIVITY LOGS MODULE VIEW (READ-ONLY)
// ============================================================================
export function AuditLogsView({
  token,
  user,
  lang,
  branding,
}: {
  token: string;
  user: AuthUser;
  lang: Language;
  branding: PublicBranding;
}) {
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const canExport = user.role === 'SUPER_ADMIN' || user.action_permissions.export_pdf;

  useEffect(() => {
    setLoading(true);
    apiFetch<{logs: AuditLogRecord[]}>('/api/audit-logs', {}, token)
      .then((res) => setLogs(res.logs))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [token]);

  const filtered = logs.filter((l) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return [l.username, l.action, l.module, l.details, l.station]
      .some((f) => (f || '').toLowerCase().includes(q));
  });

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-bold text-navy-900 inline-flex items-center gap-2">
            <Activity className="w-5 h-5 text-navy-700" />
            <span>{lang === 'so' ? 'Diiwaanka Dhaqdhaqaaqa Nidaamka' : 'System Activity Logs'}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'so'
              ? 'Diiwaan ammaan ah oo aan la tirtiri karin lagana daalacdo hawlaha nidaamka.'
              : 'Immutable audit trail of logins, edits, exports, and administrative actions.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder={lang === 'so' ? 'Shaandhee dhaqdhaqaaqa...' : 'Filter logs...'}
            className="px-3 py-2 border border-slate-200 rounded-lg text-xs"
          />
          {canExport && (
            <>
              <button
                type="button"
                onClick={() =>
                  exportOfficialTablePdf({
                    branding,
                    title: 'PPCMS System Activity Logs',
                    subtitle: `Total Entries: ${filtered.length}`,
                    generatedBy: user.full_name,
                    columns: ['Date', 'User', 'Action', 'Module', 'Details'],
                    rows: filtered.slice(0, 120).map((l) => [
                      l.created_at.slice(0, 16).replace('T', ' '),
                      l.username,
                      l.action,
                      l.module,
                      l.details,
                    ]),
                    filename: 'PPCMS-Activity-Logs.pdf',
                    token,
                    module: 'audit_logs',
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-navy-900 text-white rounded-lg text-xs font-semibold cursor-pointer"
              >
                <FileDown className="w-3.5 h-3.5 text-gold-400" />
                <span>PDF</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  exportExcelReport({
                    sheets: [
                      {
                        name: 'ActivityLogs',
                        columns: ['Timestamp', 'Username', 'Role', 'Action', 'Module', 'Station', 'Details', 'IP'],
                        rows: filtered.map((l) => [
                          l.created_at,
                          l.username,
                          l.user_role,
                          l.action,
                          l.module,
                          l.station || '',
                          l.details,
                          l.ip_address,
                        ]),
                      },
                    ],
                    filename: 'PPCMS-Activity-Logs.xlsx',
                    token,
                    module: 'audit_logs',
                    title: 'Activity Logs Excel',
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-navy-900 rounded-lg text-xs font-semibold cursor-pointer"
              >
                <span>Excel</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <th className="py-3 px-4 font-semibold">{lang === 'so' ? 'Waqtiga' : 'Time'}</th>
                  <th className="py-3 px-4 font-semibold">{lang === 'so' ? 'Isticmaale' : 'User'}</th>
                  <th className="py-3 px-4 font-semibold">{lang === 'so' ? 'Ficilka' : 'Action'}</th>
                  <th className="py-3 px-4 font-semibold">{lang === 'so' ? 'Qaybta' : 'Module'}</th>
                  <th className="py-3 px-4 font-semibold">{lang === 'so' ? 'Faahfaahin' : 'Details'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {l.created_at.slice(0, 19).replace('T', ' ')}
                    </td>
                    <td className="py-2.5 px-4 font-semibold text-navy-900">{l.username}</td>
                    <td className="py-2.5 px-4 font-mono text-navy-700">{l.action}</td>
                    <td className="py-2.5 px-4 text-slate-600">{l.module}</td>
                    <td className="py-2.5 px-4 text-slate-700">{l.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
