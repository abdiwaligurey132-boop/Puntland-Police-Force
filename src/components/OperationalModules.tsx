import {useEffect, useRef, useState, type FormEvent} from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  FileDown,
  History,
  KeyRound,
  Lock,
  Maximize2,
  Paperclip,
  Plus,
  Printer,
  Search,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  apiFetch,
  downloadAuthenticatedFile,
  type AuthUser,
  type CaseAttachmentRecord,
  type CaseHistoryRecord,
  type CaseRecord,
  type CriminalRecord,
  type EvidenceRecord,
  type InterStationRequest,
  type Language,
  type OfficerHistoryRecord,
  type OfficerRecord,
  type PublicBranding,
  type StationRecord,
} from '../types.ts';
import {MODULE_LABELS, PUNTLAND_REGIONS, UI_TEXT} from '../i18n.ts';
import {DynamicLogo} from './DynamicLogo.tsx';
import {AuthorizedPhoto, PhotoLightboxModal, PhotoUploadField} from './AuthorizedMedia.tsx';
import {exportExcelReport, exportOfficialDossierPdf, exportOfficialTablePdf} from './PdfExport.ts';

interface ModuleBaseProps {
  token: string;
  user: AuthUser;
  lang: Language;
  branding: PublicBranding;
}

export function DashboardView({token, user, lang, branding}: ModuleBaseProps) {
  const [data, setData] = useState<{
    counts: Record<string, number | null>;
    recentCases: CaseRecord[];
    recentCriminals: CriminalRecord[];
    stations: StationRecord[];
  } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    apiFetch<typeof data>('/api/dashboard/summary', {}, token)
      .then((res) => {
        if (active) setData(res);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const cards = [
    {
      key: 'criminals',
      label: lang === 'so' ? 'Dambiilayaasha Diiwaangashan' : 'Registered Criminals',
      value: data?.counts.criminals,
      sub:
        data?.counts.wanted !== null && data?.counts.wanted !== undefined
          ? `${data.counts.wanted} ${lang === 'so' ? 'La Raadinayo' : 'Wanted'}`
          : '',
    },
    {
      key: 'openCases',
      label: lang === 'so' ? 'Kiisaska Furan' : 'Active Cases',
      value: data?.counts.openCases,
      sub:
        data?.counts.totalCases !== null && data?.counts.totalCases !== undefined
          ? `${data.counts.totalCases} ${lang === 'so' ? 'Wadarta Kiisaska' : 'Total Cases'}`
          : '',
    },
    {
      key: 'evidence',
      label: lang === 'so' ? 'Caddaymaha Kaydsan' : 'Evidence Items',
      value: data?.counts.evidence,
      sub: lang === 'so' ? 'Silsiladda Ilaalinta' : 'Chain of Custody',
    },
    {
      key: 'stations',
      label: lang === 'so' ? 'Saldhigyada & Saraakiisha' : 'Stations & Officers',
      value: data?.counts.stations,
      sub:
        data?.counts.officers !== null && data?.counts.officers !== undefined
          ? `${data.counts.officers} ${lang === 'so' ? 'Sarkaal' : 'Officers'}`
          : '',
    },
  ].filter((c) => c.value !== null && c.value !== undefined);

  return (
    <div className="space-y-6">
      {/* Official Header Banner */}
      <div className="bg-navy-900 text-white rounded-xl p-6 border border-navy-800 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <DynamicLogo
            logo={branding.activeLogo}
            alt={branding.organizationName}
            sizeClass="h-16 w-16"
            roundedClass="rounded-xl"
          />
          <div>
            <p className="text-xs font-medium text-gold-400">{branding.organizationName}</p>
            <h2 className="font-display text-xl sm:text-2xl font-bold mt-0.5">
              {lang === 'so' ? 'Ku Soo Dhawoow' : 'Welcome'}, {user.full_name}
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              {user.station} · {user.department} ·{' '}
              <span className="font-mono tabular-nums">{user.badge_number}</span>
            </p>
          </div>
        </div>
        <div className="text-left sm:text-right">
          <p className="text-xs text-slate-300">
            {lang === 'so' ? 'Heerka Awoodda' : 'Access Role'}
          </p>
          <p className="font-display font-bold text-gold-400 text-sm mt-0.5">
            {user.role === 'SUPER_ADMIN'
              ? UI_TEXT[lang].superAdminRole
              : UI_TEXT[lang].ordinaryUserRole}
          </p>
        </div>
      </div>

      {/* KPI Row */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {cards.map((card) => (
            <div key={card.key} className="bg-white border border-slate-200 rounded-xl p-5">
              <p className="text-xs font-medium text-slate-500">{card.label}</p>
              <p className="font-display text-3xl font-bold text-navy-900 mt-2 tabular-nums">
                {card.value}
              </p>
              {card.sub && <p className="text-xs text-slate-500 mt-1.5">{card.sub}</p>}
            </div>
          ))}
        </div>
      )}

      {/* Recent Cases & Criminals */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {data?.recentCases && data.recentCases.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-navy-900 text-base">
                {lang === 'so' ? 'Kiisaskii Ugu Dambeeyay' : 'Recent Cases'}
              </h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {data.recentCases.length}
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {data.recentCases.map((c) => (
                <div key={c.id} className="px-5 py-3.5 hover:bg-slate-50 transition-colors">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs font-semibold text-navy-700 tabular-nums">
                      {c.case_number}
                    </span>
                    <span className="text-xs text-slate-500">
                      {c.priority} · {c.status}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 mt-1">{c.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {c.station_name} · {c.lead_officer}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {data?.recentCriminals && data.recentCriminals.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-navy-900 text-base">
                {lang === 'so' ? 'Diiwaanka Dambiilayaasha Cusub' : 'Recent Criminal Profiles'}
              </h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {data.recentCriminals.length}
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {data.recentCriminals.map((cr) => (
                <div key={cr.id} className="px-5 py-3.5 hover:bg-slate-50 transition-colors flex items-center gap-3.5">
                  <AuthorizedPhoto
                    src={cr.photo_path}
                    token={token}
                    alt={cr.full_name}
                    className="w-10 h-10 rounded-lg object-cover border border-slate-200 bg-slate-100 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs font-semibold text-navy-700 tabular-nums">
                        {cr.record_number}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          cr.risk_level === 'High'
                            ? 'text-red-700'
                            : cr.risk_level === 'Medium'
                              ? 'text-amber-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {cr.risk_level} Risk · {cr.status}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 mt-1 truncate">{cr.full_name}</p>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {cr.offense_category} · {cr.station_name}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// CRIMINALS MODULE
// ============================================================================
export function CriminalsView({token, user, lang, branding}: ModuleBaseProps) {
  const t = UI_TEXT[lang];
  const [items, setItems] = useState<CriminalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CriminalRecord | null>(null);
  const [viewingProfile, setViewingProfile] = useState<CriminalRecord | null>(null);
  const [lightbox, setLightbox] = useState<{src: string; title: string; subtitle?: string} | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const quickPhotoInputRef = useRef<HTMLInputElement>(null);

  const todayStr = new Date().toISOString().slice(0, 10);

  const isSuper = user.role === 'SUPER_ADMIN';
  const canCreate = isSuper || user.action_permissions.create;
  const canEdit = isSuper || user.action_permissions.edit;
  const canDelete = isSuper || user.action_permissions.delete;
  const canExport = isSuper || user.action_permissions.export_pdf;

  const [regionFilter, setRegionFilter] = useState('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [form, setForm] = useState({
    full_name: '',
    alias: '',
    national_id: '',
    gender: 'Lab',
    age: '',
    address: '',
    offense_category: '',
    case_number: '',
    registration_date: todayStr,
    risk_level: 'Medium',
    status: 'Under Investigation',
    station_name: 'Saldhigga Dhexe ee Garoowe',
    region: 'Nugaal',
    is_confidential: false,
    notes: '',
  });

  async function loadItems() {
    setLoading(true);
    try {
      const res = await apiFetch<{items: CriminalRecord[]}>('/api/criminals', {}, token);
      setItems(res.items);
      if (viewingProfile) {
        const refreshed = res.items.find((r) => r.id === viewingProfile.id);
        if (refreshed) setViewingProfile(refreshed);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadItems();
  }, [token]);

  function openNew() {
    setEditing(null);
    setPhotoFile(null);
    setError('');
    setForm({
      full_name: '',
      alias: '',
      national_id: '',
      gender: 'Lab',
      age: '',
      address: '',
      offense_category: '',
      case_number: '',
      registration_date: new Date().toISOString().slice(0, 10),
      risk_level: 'Medium',
      status: 'Under Investigation',
      station_name: user.station || 'Saldhigga Dhexe ee Garoowe',
      region: 'Nugaal',
      is_confidential: false,
      notes: '',
    });
    setModalOpen(true);
  }

  function openEdit(item: CriminalRecord) {
    setEditing(item);
    setPhotoFile(null);
    setError('');
    setForm({
      full_name: item.full_name,
      alias: item.alias || '',
      national_id: item.national_id || '',
      gender: item.gender,
      age: item.age !== null && item.age !== undefined ? String(item.age) : '',
      address: item.address || '',
      offense_category: item.offense_category,
      case_number: item.case_number || '',
      registration_date: item.registration_date || item.created_at.slice(0, 10),
      risk_level: item.risk_level,
      status: item.status,
      station_name: item.station_name,
      region: item.region || 'Nugaal',
      is_confidential: Number(item.is_confidential) === 1,
      notes: item.notes || '',
    });
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('full_name', form.full_name);
      fd.append('alias', form.alias);
      fd.append('national_id', form.national_id);
      fd.append('gender', form.gender);
      fd.append('age', form.age);
      fd.append('address', form.address);
      fd.append('offense_category', form.offense_category);
      fd.append('case_number', form.case_number);
      fd.append('registration_date', form.registration_date);
      fd.append('risk_level', form.risk_level);
      fd.append('status', form.status);
      fd.append('station_name', form.station_name);
      fd.append('region', form.region);
      fd.append('is_confidential', String(form.is_confidential));
      fd.append('notes', form.notes);
      if (photoFile) {
        fd.append('photo', photoFile);
      }

      if (editing) {
        await apiFetch(`/api/criminals/${editing.id}`, {
          method: 'PUT',
          body: fd,
        }, token);
      } else {
        await apiFetch('/api/criminals', {
          method: 'POST',
          body: fd,
        }, token);
      }
      setModalOpen(false);
      setPhotoFile(null);
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  }

  async function handleReplaceCriminalPhoto(criminalId: string, file: File) {
    setError('');
    try {
      const fd = new FormData();
      fd.append('photo', file);
      const res = await apiFetch<{item: CriminalRecord}>(`/api/criminals/${criminalId}/photo`, {
        method: 'POST',
        body: fd,
      }, token);
      setViewingProfile(res.item);
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sawirka lama beddeli karin.');
    }
  }

  async function handleDelete(id: string) {
    setError('');
    try {
      await apiFetch(`/api/criminals/${id}`, {method: 'DELETE'}, token);
      if (viewingProfile?.id === id) setViewingProfile(null);
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  }

  const filtered = items.filter((item) => {
    const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
    const matchesRegion = regionFilter === 'ALL' || (item.region || '').toLowerCase() === regionFilter.toLowerCase();
    const recDate = item.registration_date || item.created_at.slice(0, 10);
    if (dateFrom && recDate < dateFrom) return false;
    if (dateTo && recDate > dateTo) return false;
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      item.full_name.toLowerCase().includes(q) ||
      item.record_number.toLowerCase().includes(q) ||
      (item.case_number || '').toLowerCase().includes(q) ||
      item.offense_category.toLowerCase().includes(q) ||
      item.station_name.toLowerCase().includes(q);
    return matchesStatus && matchesRegion && matchesSearch;
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-navy-900">
            {MODULE_LABELS.criminals[lang]}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'so'
              ? 'Diiwaanka rasmiga ah ee eedaysanayaasha, sawirradooda, iyo xaaladdooda sharciga ah.'
              : 'Official registry of criminal subjects, photographs, and custody statuses.'}
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {canExport && (
            <button
              type="button"
              onClick={() =>
                exportOfficialTablePdf({
                  branding,
                  title: lang === 'so' ? 'Warbixinta Diiwaanka Dambiilayaasha' : 'Criminal Registry Report',
                  subtitle: `${lang === 'so' ? 'Wadarta Diiwaannada' : 'Total Records'}: ${filtered.length}`,
                  generatedBy: user.full_name,
                  columns: ['Lambar', 'Magaca Buuxa', 'Kiiska', 'Dembiga', 'Xaaladda'],
                  rows: filtered.map((r) => [
                    r.record_number,
                    r.full_name,
                    r.case_number || '—',
                    r.offense_category,
                    r.status,
                  ]),
                  filename: 'PPCMS-Criminal-Registry.pdf',
                  token,
                  module: 'criminals',
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              <span>{t.exportPdf}</span>
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-gold-400" />
              <span>{t.addRecord}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Search & Advanced Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-700"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={regionFilter}
              onChange={(e) => setRegionFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="ALL">{lang === 'so' ? 'Dhammaan Gobollada' : 'All Regions'}</option>
              {PUNTLAND_REGIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg font-mono"
              title="From date"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-2.5 py-2 text-xs border border-slate-300 rounded-lg font-mono"
              title="To date"
            />
          </div>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {['ALL', 'In Custody', 'Wanted', 'Under Investigation', 'Bailed'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === st
                  ? 'bg-white text-navy-900 shadow-sm font-semibold'
                  : 'text-slate-600 hover:text-navy-900'
              }`}
            >
              {st === 'ALL' ? (lang === 'so' ? 'Dhammaan' : 'All') : st}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">{lang === 'so' ? 'Sawir & ID' : 'Photo & ID'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Magaca Buuxa' : 'Full Name'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Dembiga & Kiiska' : 'Crime & Case #'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Saldhigga & Taariikhda' : 'Station & Date'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Khatarta / Xaaladda' : 'Risk / Status'}</th>
                <th className="py-3 px-4 text-right">{lang === 'so' ? 'Hawlaha' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 text-sm">
                    ...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500 text-sm">
                    {t.noData}
                  </td>
                </tr>
              ) : (
                filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <AuthorizedPhoto
                          src={item.photo_path}
                          token={token}
                          alt={item.full_name}
                          className="w-11 h-11 rounded-lg object-cover border border-slate-200 bg-slate-100"
                          title={item.photo_path ? t.viewLargePhoto : item.full_name}
                          onClick={
                            item.photo_path
                              ? () =>
                                  setLightbox({
                                    src: item.photo_path,
                                    title: item.full_name,
                                    subtitle: `${item.record_number} · ${item.offense_category}`,
                                  })
                              : undefined
                          }
                        />
                        <span className="font-mono text-xs font-semibold text-navy-800 tabular-nums">
                          {item.record_number}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() => setViewingProfile(item)}
                        className="font-semibold text-navy-900 hover:underline text-left cursor-pointer"
                      >
                        {item.full_name}
                      </button>
                      <p className="text-xs text-slate-500">
                        {item.gender}
                        {item.age !== null && item.age !== undefined
                          ? ` · ${item.age} ${lang === 'so' ? 'jir' : 'yrs'}`
                          : ''}
                        {item.address ? ` · ${item.address}` : ''}
                      </p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-slate-800 text-xs font-medium">{item.offense_category}</p>
                      <p className="font-mono text-[11px] text-slate-500 tabular-nums mt-0.5">
                        {item.case_number || '—'}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-600 text-xs">
                      <p>{item.station_name}</p>
                      <p className="font-mono text-[11px] text-slate-400 tabular-nums mt-0.5">
                        {item.registration_date || item.created_at.slice(0, 10)}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span
                        className={`font-semibold ${
                          item.risk_level === 'High'
                            ? 'text-red-700'
                            : item.risk_level === 'Medium'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {item.risk_level}
                      </span>
                      <span className="text-slate-400 mx-1.5">·</span>
                      <span className="text-slate-700">{item.status}</span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setViewingProfile(item)}
                          title={t.viewProfile}
                          className="p-1.5 rounded-md border border-slate-200 text-navy-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        {canExport && (
                          <button
                            type="button"
                            onClick={() =>
                              exportOfficialDossierPdf({
                                branding,
                                title: `${lang === 'so' ? 'Diiwaanka Eedaysanaha' : 'Criminal Dossier'}: ${item.record_number}`,
                                generatedBy: user.full_name,
                                fields: [
                                  {label: 'Magaca Buuxa', value: item.full_name},
                                  {label: 'Naanays', value: item.alias || '—'},
                                  {label: 'Aqoonsiga Qaranka', value: item.national_id || '—'},
                                  {label: 'Jinsiga', value: item.gender},
                                  {label: 'Da’da', value: item.age !== null && item.age !== undefined ? String(item.age) : '—'},
                                  {label: 'Cinwaanka', value: item.address || '—'},
                                  {label: 'Nooca Dembiga', value: item.offense_category},
                                  {label: 'Lambarka Kiiska', value: item.case_number || '—'},
                                  {label: 'Taariikhda Diiwaangelinta', value: item.registration_date || item.created_at.slice(0, 10)},
                                  {label: 'Heerka Khatarta', value: item.risk_level},
                                  {label: 'Xaaladda', value: item.status},
                                  {label: 'Saldhigga', value: item.station_name},
                                ],
                                notes: item.notes,
                                filename: `${item.record_number}.pdf`,
                                token,
                                module: 'criminals',
                                targetId: item.id,
                              })
                            }
                            title={t.exportPdf}
                            className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                          >
                            <FileDown className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            title={t.edit}
                            className="p-1.5 rounded-md border border-slate-200 text-navy-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDelete(item.id)}
                            title={t.delete}
                            className="p-1.5 rounded-md border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Criminal Profile Detail Modal */}
      {viewingProfile && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="bg-navy-900 px-6 py-4 text-white flex items-center justify-between">
              <div>
                <p className="font-mono text-xs text-gold-400 tabular-nums">{viewingProfile.record_number}</p>
                <h3 className="font-display font-bold text-lg">{viewingProfile.full_name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingProfile(null)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="flex flex-col sm:flex-row gap-5 items-start">
                <div className="space-y-2 shrink-0">
                  <AuthorizedPhoto
                    src={viewingProfile.photo_path}
                    token={token}
                    alt={viewingProfile.full_name}
                    className="w-36 h-36 rounded-xl object-cover border-2 border-slate-200 bg-slate-100 shadow-sm"
                    iconClassName="w-12 h-12 text-slate-400"
                    onClick={
                      viewingProfile.photo_path
                        ? () =>
                            setLightbox({
                              src: viewingProfile.photo_path,
                              title: viewingProfile.full_name,
                              subtitle: `${viewingProfile.record_number} · ${viewingProfile.offense_category}`,
                            })
                        : undefined
                    }
                  />
                  <div className="flex flex-col gap-1.5">
                    {viewingProfile.photo_path && (
                      <button
                        type="button"
                        onClick={() =>
                          setLightbox({
                            src: viewingProfile.photo_path,
                            title: viewingProfile.full_name,
                            subtitle: `${viewingProfile.record_number} · ${viewingProfile.offense_category}`,
                          })
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-navy-900 hover:bg-slate-50 cursor-pointer"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>{t.viewLargePhoto}</span>
                      </button>
                    )}
                    <input
                      ref={quickPhotoInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          handleReplaceCriminalPhoto(viewingProfile.id, f);
                        }
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => quickPhotoInputRef.current?.click()}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-navy-900 hover:bg-navy-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-gold-400" />
                      <span>{viewingProfile.photo_path ? t.replacePhoto : t.uploadPhoto}</span>
                    </button>
                  </div>
                </div>

                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs w-full">
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-slate-500">{lang === 'so' ? 'Jinsiga & Da’da' : 'Gender & Age'}</p>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {viewingProfile.gender}
                      {viewingProfile.age !== null && viewingProfile.age !== undefined
                        ? ` · ${viewingProfile.age} ${lang === 'so' ? 'jir' : 'yrs'}`
                        : ''}
                    </p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-slate-500">{lang === 'so' ? 'Lambarka Kiiska' : 'Case Number'}</p>
                    <p className="font-mono font-semibold text-navy-900 mt-0.5">
                      {viewingProfile.case_number || '—'}
                    </p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-slate-500">{lang === 'so' ? 'Nooca Dembiga' : 'Crime Type'}</p>
                    <p className="font-semibold text-slate-900 mt-0.5">{viewingProfile.offense_category}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-slate-500">{lang === 'so' ? 'Taariikhda Diiwaangelinta' : 'Registration Date'}</p>
                    <p className="font-mono font-semibold text-slate-900 mt-0.5">
                      {viewingProfile.registration_date || viewingProfile.created_at.slice(0, 10)}
                    </p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-slate-500">{lang === 'so' ? 'Cinwaanka' : 'Address'}</p>
                    <p className="font-semibold text-slate-900 mt-0.5">{viewingProfile.address || '—'}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-slate-500">{lang === 'so' ? 'Saldhigga & Xaaladda' : 'Station & Status'}</p>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {viewingProfile.station_name} · {viewingProfile.status} ({viewingProfile.risk_level})
                    </p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 sm:col-span-2">
                    <p className="text-slate-500">{lang === 'so' ? 'Macluumaad Dheeraad ah' : 'Additional Information'}</p>
                    <p className="text-slate-800 mt-1 leading-relaxed">
                      {viewingProfile.notes || (lang === 'so' ? 'Qoraal dheeraad ah lama darin.' : 'No additional notes.')}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => {
                    const target = viewingProfile;
                    setViewingProfile(null);
                    openEdit(target);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-navy-900 hover:bg-slate-50 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{t.edit}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewingProfile(null)}
                  className="px-5 py-2 bg-navy-900 text-white rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {lang === 'so' ? 'Xir' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[92vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-navy-900">
                {editing
                  ? lang === 'so'
                    ? 'Wax Ka Beddel Diiwaanka Eedaysanaha'
                    : 'Edit Criminal Record'
                  : lang === 'so'
                    ? 'Diiwaangeli Eedaysane Cusub'
                    : 'Register Criminal Subject'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-500 hover:text-slate-800 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <PhotoUploadField
                lang={lang}
                token={token}
                existingPhotoPath={editing?.photo_path}
                selectedFile={photoFile}
                onFileSelected={setPhotoFile}
                label={lang === 'so' ? 'Sawirka Eedaysanaha (Profile Photo)' : 'Criminal Photograph / Profile Image'}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Magaca Buuxa *' : 'Full Name *'}
                  </label>
                  <input
                    required
                    value={form.full_name}
                    onChange={(e) => setForm({...form, full_name: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Jinsiga *' : 'Gender *'}
                  </label>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm({...form, gender: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="Lab">Lab / Male</option>
                    <option value="Dheddig">Dheddig / Female</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Da’da (Age)' : 'Age'}
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={110}
                    placeholder={lang === 'so' ? 'tusaale: 29' : 'e.g. 29'}
                    value={form.age}
                    onChange={(e) => setForm({...form, age: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Nooca Dembiga *' : 'Crime Type *'}
                  </label>
                  <input
                    required
                    value={form.offense_category}
                    onChange={(e) => setForm({...form, offense_category: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Lambarka Kiiska (Case Number)' : 'Case Number'}
                  </label>
                  <input
                    placeholder="PL-CID-2026-..."
                    value={form.case_number}
                    onChange={(e) => setForm({...form, case_number: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Taariikhda Diiwaangelinta *' : 'Registration Date *'}
                  </label>
                  <input
                    type="date"
                    required
                    value={form.registration_date}
                    onChange={(e) => setForm({...form, registration_date: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Saldhigga *' : 'Station *'}
                  </label>
                  <input
                    required
                    value={form.station_name}
                    onChange={(e) => setForm({...form, station_name: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Naanays / Aqoonsi' : 'Alias / National ID'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      placeholder={lang === 'so' ? 'Naanays' : 'Alias'}
                      value={form.alias}
                      onChange={(e) => setForm({...form, alias: e.target.value})}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                    <input
                      placeholder="ID #"
                      value={form.national_id}
                      onChange={(e) => setForm({...form, national_id: e.target.value})}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Heerka Khatarta' : 'Risk Level'}
                  </label>
                  <select
                    value={form.risk_level}
                    onChange={(e) => setForm({...form, risk_level: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Xaaladda' : 'Status'}
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({...form, status: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="In Custody">In Custody</option>
                    <option value="Wanted">Wanted</option>
                    <option value="Under Investigation">Under Investigation</option>
                    <option value="Bailed">Bailed</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Cinwaanka' : 'Address'}
                  </label>
                  <input
                    value={form.address}
                    onChange={(e) => setForm({...form, address: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Gobolka' : 'Region'}
                  </label>
                  <select
                    value={form.region}
                    onChange={(e) => setForm({...form, region: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    {PUNTLAND_REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_confidential}
                  onChange={(e) => setForm({...form, is_confidential: e.target.checked})}
                />
                <Lock className="w-3.5 h-3.5 text-amber-700" />
                <span>
                  {lang === 'so'
                    ? 'Diiwaan Qarsoodi ah (Kaliya saldhiggan iyo Maamulka Sare ayaa arki kara)'
                    : 'Confidential Record (Restricted to assigned station & Super Admin)'}
                </span>
              </label>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'so' ? 'Macluumaad Dheeraad ah' : 'Additional Information'}
                </label>
                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setForm({...form, notes: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {saving ? '...' : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {lightbox && (
        <PhotoLightboxModal
          src={lightbox.src}
          token={token}
          title={lightbox.title}
          subtitle={lightbox.subtitle}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}

// ============================================================================
// CASES MODULE
// ============================================================================
export function CasesView({token, user, lang, branding}: ModuleBaseProps) {
  const t = UI_TEXT[lang];
  const isSuper = user.role === 'SUPER_ADMIN';
  const canCreate = isSuper || user.action_permissions.create;
  const canEdit = isSuper || user.action_permissions.edit;
  const canDelete = isSuper || user.action_permissions.delete;
  const canExport = isSuper || user.action_permissions.export_pdf;
  const canDownload = isSuper || user.action_permissions.download;

  const [items, setItems] = useState<CaseRecord[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CaseRecord | null>(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    title: '',
    crime_type: '',
    priority: 'Medium',
    status: 'New',
    station_name: user.station || 'Saldhigga Dhexe ee Garoowe',
    region: 'Nugaal',
    lead_officer: user.full_name,
    suspect_name: '',
    incident_date: new Date().toISOString().slice(0, 10),
    summary: '',
    authorized_notes: '',
    is_confidential: false,
  });

  // Case Dossier Modal (Attachments + History)
  const [viewingCase, setViewingCase] = useState<{
    item: CaseRecord;
    attachments: CaseAttachmentRecord[];
    history: CaseHistoryRecord[];
  } | null>(null);
  const [caseNote, setCaseNote] = useState('');
  const [uploadingAtt, setUploadingAtt] = useState(false);

  async function loadItems() {
    try {
      const res = await apiFetch<{items: CaseRecord[]}>('/api/cases', {}, token);
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  }

  useEffect(() => {
    loadItems();
  }, [token]);

  async function openCaseDossier(caseId: string) {
    setError('');
    try {
      const details = await apiFetch<{
        item: CaseRecord;
        attachments: CaseAttachmentRecord[];
        history: CaseHistoryRecord[];
      }>(`/api/cases/${caseId}/details`, {}, token);
      setViewingCase(details);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kiiska lama furi karin.');
    }
  }

  async function handleUploadAttachment(file: File | undefined) {
    if (!file || !viewingCase) return;
    setUploadingAtt(true);
    setError('');
    try {
      const fd = new FormData();
      fd.append('file', file);
      await apiFetch(`/api/cases/${viewingCase.item.id}/attachments`, {method: 'POST', body: fd}, token);
      await openCaseDossier(viewingCase.item.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dukumeentiga lama soo gelin karin.');
    } finally {
      setUploadingAtt(false);
    }
  }

  async function handleAddCaseNote(e: FormEvent) {
    e.preventDefault();
    if (!viewingCase || !caseNote.trim()) return;
    setError('');
    try {
      await apiFetch(
        `/api/cases/${viewingCase.item.id}/history`,
        {method: 'POST', body: JSON.stringify({note: caseNote.trim()})},
        token
      );
      setCaseNote('');
      await openCaseDossier(viewingCase.item.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Qoraalka lama kaydin karin.');
    }
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await apiFetch(`/api/cases/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        }, token);
      } else {
        await apiFetch('/api/cases', {
          method: 'POST',
          body: JSON.stringify(form),
        }, token);
      }
      setModalOpen(false);
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiFetch(`/api/cases/${id}`, {method: 'DELETE'}, token);
      if (viewingCase?.item.id === id) setViewingCase(null);
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  }

  const filtered = items.filter((c) => {
    if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
    const q = search.toLowerCase();
    return (
      !q ||
      c.title.toLowerCase().includes(q) ||
      c.case_number.toLowerCase().includes(q) ||
      c.station_name.toLowerCase().includes(q) ||
      c.crime_type.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-navy-900">
            {MODULE_LABELS.cases[lang]}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'so'
              ? 'Gal-dacwadeedyada furan, baaritaannada, dukumeentiyada taageerada, iyo taariikhda kiisaska.'
              : 'Investigation dossiers, supporting documents, confidentiality controls, and case history.'}
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {canExport && (
            <button
              type="button"
              onClick={() =>
                exportOfficialTablePdf({
                  branding,
                  title: lang === 'so' ? 'Warbixinta Kiisaska Booliska' : 'Police Cases Report',
                  subtitle: `${lang === 'so' ? 'Wadarta Kiisaska' : 'Total Cases'}: ${filtered.length}`,
                  generatedBy: user.full_name,
                  columns: ['Lambar Kiis', 'Cinwaanka', 'Nooca', 'Xaaladda', 'Saldhigga'],
                  rows: filtered.map((c) => [
                    c.case_number,
                    c.title,
                    c.crime_type,
                    c.status,
                    c.station_name,
                  ]),
                  filename: 'PPCMS-Cases-Report.pdf',
                  token,
                  module: 'cases',
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              <span>{t.exportPdf}</span>
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setForm({
                  title: '',
                  crime_type: '',
                  priority: 'Medium',
                  status: 'New',
                  station_name: user.station || 'Saldhigga Dhexe ee Garoowe',
                  region: 'Nugaal',
                  lead_officer: user.full_name,
                  suspect_name: '',
                  incident_date: new Date().toISOString().slice(0, 10),
                  summary: '',
                  authorized_notes: '',
                  is_confidential: false,
                });
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-gold-400" />
              <span>{t.addRecord}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="ALL">{lang === 'so' ? 'Dhammaan Xaaladaha' : 'All Statuses'}</option>
          {['New', 'Under Investigation', 'Pending', 'Transferred', 'Closed', 'Archived', 'Open', 'Under Review', 'In Court'].map(
            (st) => (
              <option key={st} value={st}>
                {st}
              </option>
            )
          )}
        </select>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Case ID</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Faahfaahinta Kiiska' : 'Case Title'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Sarkaalka' : 'Lead Officer'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Ahmiyadda / Xaaladda' : 'Priority / Status'}</th>
                <th className="py-3 px-4 text-right">{lang === 'so' ? 'Hawlaha' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-navy-800 tabular-nums whitespace-nowrap">
                    {c.case_number}
                    {Number(c.is_confidential) === 1 && (
                      <span className="ml-1.5 text-[10px] font-bold text-amber-700">· CONFIDENTIAL</span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => openCaseDossier(c.id)}
                      className="font-semibold text-navy-900 hover:underline text-left cursor-pointer"
                    >
                      {c.title}
                    </button>
                    <p className="text-xs text-slate-500">
                      {c.crime_type} · {c.station_name} · {c.incident_date}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">{c.lead_officer}</td>
                  <td className="py-3 px-4 text-xs">
                    <span className="font-semibold text-navy-900">{c.priority}</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-slate-700">{c.status}</span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openCaseDossier(c.id)}
                        title={lang === 'so' ? 'Fur Gal-dacwadeedka' : 'Open Case File'}
                        className="p-1.5 rounded-md border border-slate-200 text-navy-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(c);
                            setForm({
                              title: c.title,
                              crime_type: c.crime_type,
                              priority: c.priority,
                              status: c.status,
                              station_name: c.station_name,
                              region: c.region || 'Nugaal',
                              lead_officer: c.lead_officer,
                              suspect_name: c.suspect_name || '',
                              incident_date: c.incident_date,
                              summary: c.summary,
                              authorized_notes: c.authorized_notes || '',
                              is_confidential: Number(c.is_confidential) === 1,
                            });
                            setModalOpen(true);
                          }}
                          className="p-1.5 rounded-md border border-slate-200 text-navy-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => handleDelete(c.id)}
                          className="p-1.5 rounded-md border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Case Dossier Modal: Full Summary + Supporting Docs + History Timeline */}
      {viewingCase && (
        <div className="fixed inset-0 z-50 bg-navy-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="bg-navy-900 px-6 py-4 text-white flex items-center justify-between sticky top-0 z-10 gap-3">
              <div className="min-w-0">
                <p className="font-mono text-xs text-gold-400 tabular-nums">
                  {viewingCase.item.case_number} · {viewingCase.item.status}
                </p>
                <h3 className="font-display font-bold text-base truncate">{viewingCase.item.title}</h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {canExport && (
                  <button
                    type="button"
                    onClick={() =>
                      exportOfficialDossierPdf({
                        branding,
                        title: `Gal-Dacwadeed: ${viewingCase.item.case_number}`,
                        generatedBy: user.full_name,
                        fields: [
                          {label: 'Cinwaanka Kiiska', value: viewingCase.item.title},
                          {label: 'Nooca Dembiga', value: viewingCase.item.crime_type},
                          {label: 'Xaaladda / Ahmiyadda', value: `${viewingCase.item.status} · ${viewingCase.item.priority}`},
                          {label: 'Saldhigga / Gobolka', value: `${viewingCase.item.station_name} (${viewingCase.item.region || 'Puntland'})`},
                          {label: 'Sarkaalka Hoggaaminaya', value: viewingCase.item.lead_officer},
                          {label: 'Eedaysanaha', value: viewingCase.item.suspect_name || '—'},
                          {label: 'Taariikhda Dhacdada', value: viewingCase.item.incident_date},
                        ],
                        notes: `${viewingCase.item.summary}\n\n${viewingCase.item.authorized_notes || ''}`.trim(),
                        filename: `${viewingCase.item.case_number}-Dossier.pdf`,
                        token,
                        module: 'cases',
                        targetId: viewingCase.item.id,
                      })
                    }
                    className="px-3 py-1.5 bg-gold-500 hover:bg-gold-400 text-navy-950 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileDown className="w-3.5 h-3.5" />
                    <span>PDF</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewingCase(null)}
                  className="p-1 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs">
                <div>
                  <span className="text-slate-500 block">{lang === 'so' ? 'Saldhigga' : 'Station'}</span>
                  <span className="font-semibold text-navy-900">{viewingCase.item.station_name}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{lang === 'so' ? 'Sarkaalka' : 'Lead Officer'}</span>
                  <span className="font-semibold text-navy-900">{viewingCase.item.lead_officer}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">{lang === 'so' ? 'Eedaysanaha' : 'Suspect'}</span>
                  <span className="font-semibold text-navy-900">{viewingCase.item.suspect_name || '—'}</span>
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="font-display font-bold text-xs uppercase text-navy-900">
                  {lang === 'so' ? 'Warbixinta Baaritaanka' : 'Investigation Summary'}
                </h4>
                <p className="text-sm text-slate-800 whitespace-pre-wrap">{viewingCase.item.summary}</p>
                {viewingCase.item.authorized_notes && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-950">
                    <span className="font-bold block mb-0.5">
                      {lang === 'so' ? 'Qoraallada Rasmiga ah (Authorized Notes):' : 'Authorized Notes:'}
                    </span>
                    {viewingCase.item.authorized_notes}
                  </div>
                )}
              </div>

              {/* Supporting Documents */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-display font-bold text-xs uppercase text-navy-900 inline-flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>{lang === 'so' ? 'Dukumeentiyada Taageerada (PDF / Sawir)' : 'Supporting Documents'}</span>
                  </h4>
                  {canEdit && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-navy-900 text-white rounded-lg text-xs font-semibold cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-gold-400" />
                      <span>{uploadingAtt ? '...' : lang === 'so' ? 'Ku Dar Dukumeenti' : 'Upload File'}</span>
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg,.webp"
                        className="hidden"
                        disabled={uploadingAtt}
                        onChange={(e) => {
                          handleUploadAttachment(e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>

                {viewingCase.attachments.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    {lang === 'so' ? 'Weli wax dukumeenti ah laguma xirin kiiskan.' : 'No supporting files attached yet.'}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {viewingCase.attachments.map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        disabled={!canDownload}
                        onClick={() =>
                          downloadAuthenticatedFile(`/api/media/documents/${att.id}`, token, att.file_name)
                        }
                        className="inline-flex items-center gap-2 px-3 py-1.5 border border-slate-200 rounded-lg text-xs text-navy-800 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{att.file_name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Case History Timeline */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                <h4 className="font-display font-bold text-xs uppercase text-navy-900 inline-flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  <span>{lang === 'so' ? 'Taariikhda Kiiska (Case History)' : 'Case Timeline & History'}</span>
                </h4>

                {canEdit && (
                  <form onSubmit={handleAddCaseNote} className="flex gap-2">
                    <input
                      type="text"
                      value={caseNote}
                      onChange={(e) => setCaseNote(e.target.value)}
                      placeholder={lang === 'so' ? 'Ku dar qoraal horumar baaritaan...' : 'Add investigation progress note...'}
                      className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-xs"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 bg-navy-900 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5 text-gold-400" />
                      <span>{lang === 'so' ? 'Kaydi' : 'Add Note'}</span>
                    </button>
                  </form>
                )}

                <div className="divide-y divide-slate-100 max-h-56 overflow-y-auto">
                  {viewingCase.history.map((h) => (
                    <div key={h.id} className="py-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-semibold text-navy-800">{h.action}</span>
                        <span className="text-slate-400 tabular-nums">
                          {new Date(h.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-slate-800 mt-0.5">{h.note}</p>
                      <p className="text-[11px] text-slate-500">
                        {h.actor_name} · {h.station_name}
                      </p>
                    </div>
                  ))}
                  {viewingCase.history.length === 0 && (
                    <p className="text-xs text-slate-400 py-2">
                      {lang === 'so' ? 'Weli taariikh lama diiwaangelin.' : 'No history entries yet.'}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-navy-900">
                {editing ? (lang === 'so' ? 'Wax Ka Beddel Kiiska' : 'Edit Case') : (lang === 'so' ? 'Fur Kiis Cusub' : 'Open New Case')}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'so' ? 'Cinwaanka Kiiska *' : 'Case Title *'}
                </label>
                <input
                  required
                  value={form.title}
                  onChange={(e) => setForm({...form, title: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Nooca Dembiga *' : 'Crime Type *'}
                  </label>
                  <input
                    required
                    value={form.crime_type}
                    onChange={(e) => setForm({...form, crime_type: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Saldhigga *' : 'Station *'}
                  </label>
                  <input
                    required
                    value={form.station_name}
                    onChange={(e) => setForm({...form, station_name: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Gobolka' : 'Region'}
                  </label>
                  <select
                    value={form.region}
                    onChange={(e) => setForm({...form, region: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    {PUNTLAND_REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Sarkaalka Hoggaaminaya *' : 'Lead Officer *'}
                  </label>
                  <input
                    required
                    value={form.lead_officer}
                    onChange={(e) => setForm({...form, lead_officer: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Taariikhda Dhacdada' : 'Incident Date'}
                  </label>
                  <input
                    type="date"
                    value={form.incident_date}
                    onChange={(e) => setForm({...form, incident_date: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Ahmiyadda' : 'Priority'}
                  </label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({...form, priority: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="Critical">Critical</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Xaaladda Kiiska' : 'Case Status'}
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({...form, status: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="New">New</option>
                    <option value="Under Investigation">Under Investigation</option>
                    <option value="Pending">Pending</option>
                    <option value="Transferred">Transferred</option>
                    <option value="Closed">Closed</option>
                    <option value="Archived">Archived</option>
                    <option value="Open">Open</option>
                    <option value="Under Review">Under Review</option>
                    <option value="In Court">In Court</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'so' ? 'Eedaysanaha La Xiriira' : 'Suspect Name'}
                </label>
                <input
                  value={form.suspect_name}
                  onChange={(e) => setForm({...form, suspect_name: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'so' ? 'Warbixin Kooban' : 'Summary'}
                </label>
                <textarea
                  rows={3}
                  value={form.summary}
                  onChange={(e) => setForm({...form, summary: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'so' ? 'Qoraal Gaar ah (Authorized Notes)' : 'Authorized Notes'}
                </label>
                <textarea
                  rows={2}
                  value={form.authorized_notes}
                  onChange={(e) => setForm({...form, authorized_notes: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <label className="flex items-center gap-2 p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_confidential}
                  onChange={(e) => setForm({...form, is_confidential: e.target.checked})}
                />
                <Lock className="w-3.5 h-3.5 text-amber-700" />
                <span>
                  {lang === 'so'
                    ? 'Kiis Qarsoodi ah (Kaliya saldhiggan iyo Maamulka Sare)'
                    : 'Confidential Case (Restricted to assigned station & Super Admin)'}
                </span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-navy-900 text-white rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// EVIDENCE MODULE
// ============================================================================
export function EvidenceView({token, user, lang, branding}: ModuleBaseProps) {
  const t = UI_TEXT[lang];
  const isSuper = user.role === 'SUPER_ADMIN';
  const canCreate = isSuper || user.action_permissions.create;
  const canEdit = isSuper || user.action_permissions.edit;
  const canExport = isSuper || user.action_permissions.export_pdf;
  const [items, setItems] = useState<EvidenceRecord[]>([]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<EvidenceRecord | null>(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    case_number: '',
    item_name: '',
    category: 'Physical Item',
    custody_location: '',
    collected_by: user.full_name,
    chain_status: 'Secured',
    description: '',
  });

  async function loadItems() {
    try {
      const res = await apiFetch<{items: EvidenceRecord[]}>('/api/evidence', {}, token);
      setItems(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  }

  useEffect(() => {
    loadItems();
  }, [token]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await apiFetch(`/api/evidence/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        }, token);
      } else {
        await apiFetch('/api/evidence', {
          method: 'POST',
          body: JSON.stringify(form),
        }, token);
      }
      setModalOpen(false);
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  }

  const filtered = items.filter((ev) => {
    const q = search.toLowerCase();
    return (
      !q ||
      ev.item_name.toLowerCase().includes(q) ||
      ev.evidence_code.toLowerCase().includes(q) ||
      ev.case_number.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-navy-900">
            {MODULE_LABELS.evidence[lang]}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'so'
              ? 'Diiwaangelinta caddaymaha iyo goobaha rasmiga ah ee lagu hayo.'
              : 'Evidence custody inventory and chain-of-custody status.'}
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {canExport && (
            <button
              type="button"
              onClick={() =>
                exportOfficialTablePdf({
                  branding,
                  title: lang === 'so' ? 'Warbixinta Kaydka Caddaymaha' : 'Evidence Custody Report',
                  subtitle: `${lang === 'so' ? 'Wadarta Caddaymaha' : 'Total Items'}: ${filtered.length}`,
                  generatedBy: user.full_name,
                  columns: ['Koodka', 'Kiiska', 'Shayga', 'Goobta', 'Xaaladda'],
                  rows: filtered.map((e) => [
                    e.evidence_code,
                    e.case_number,
                    e.item_name,
                    e.custody_location,
                    e.chain_status,
                  ]),
                  filename: 'PPCMS-Evidence-Report.pdf',
                  token,
                  module: 'evidence',
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
            >
              <FileDown className="w-4 h-4" />
              <span>{t.exportPdf}</span>
            </button>
          )}
          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setForm({
                  case_number: '',
                  item_name: '',
                  category: 'Physical Item',
                  custody_location: '',
                  collected_by: user.full_name,
                  chain_status: 'Secured',
                  description: '',
                });
                setModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-navy-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <Plus className="w-4 h-4 text-gold-400" />
              <span>{t.addRecord}</span>
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.searchPlaceholder}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg"
          />
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Caddaynta' : 'Item'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Lambarka Kiiska' : 'Case #'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Goobta Kaydka' : 'Custody Location'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Xaaladda' : 'Status'}</th>
                <th className="py-3 px-4 text-right">{lang === 'so' ? 'Hawlaha' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((ev) => (
                <tr key={ev.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-navy-800 tabular-nums whitespace-nowrap">
                    {ev.evidence_code}
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{ev.item_name}</p>
                    <p className="text-xs text-slate-500">{ev.category}</p>
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-700 tabular-nums">
                    {ev.case_number}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">{ev.custody_location}</td>
                  <td className="py-3 px-4 text-xs font-semibold text-navy-900">
                    {ev.chain_status}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditing(ev);
                          setForm({
                            case_number: ev.case_number,
                            item_name: ev.item_name,
                            category: ev.category,
                            custody_location: ev.custody_location,
                            collected_by: ev.collected_by,
                            chain_status: ev.chain_status,
                            description: ev.description || '',
                          });
                          setModalOpen(true);
                        }}
                        className="p-1.5 rounded-md border border-slate-200 text-navy-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-navy-900">
                {editing ? 'Wax Ka Beddel Caddayn' : 'Diiwaangeli Caddayn Cusub'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Lambarka Kiiska *' : 'Case Number *'}
                  </label>
                  <input
                    required
                    value={form.case_number}
                    onChange={(e) => setForm({...form, case_number: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Magaca Caddaynta *' : 'Item Name *'}
                  </label>
                  <input
                    required
                    value={form.item_name}
                    onChange={(e) => setForm({...form, item_name: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Qaybta' : 'Category'}
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({...form, category: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="Physical Item">Physical Item</option>
                    <option value="Digital Device">Digital Device</option>
                    <option value="Documents">Documents</option>
                    <option value="Forensic Sample">Forensic Sample</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Xaaladda Ilaalinta' : 'Chain Status'}
                  </label>
                  <select
                    value={form.chain_status}
                    onChange={(e) => setForm({...form, chain_status: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="Secured">Secured</option>
                    <option value="Lab Analysis">Lab Analysis</option>
                    <option value="Submitted to Court">Submitted to Court</option>
                    <option value="Released">Released</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'so' ? 'Goobta Kaydka *' : 'Custody Location *'}
                </label>
                <input
                  required
                  value={form.custody_location}
                  onChange={(e) => setForm({...form, custody_location: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'so' ? 'Faahfaahin' : 'Description'}
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({...form, description: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-navy-900 text-white rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// OFFICERS & STATIONS MODULES
// ============================================================================
export function OfficersView({token, user, lang}: ModuleBaseProps) {
  const t = UI_TEXT[lang];
  const isSuper = user.role === 'SUPER_ADMIN';
  const canCreate = isSuper || user.action_permissions.create;
  const canEdit = isSuper || user.action_permissions.edit;
  const canDelete = isSuper || user.action_permissions.delete;

  const [items, setItems] = useState<OfficerRecord[]>([]);
  const [search, setSearch] = useState('');
  const [stationFilter, setStationFilter] = useState('ALL');
  const [rankFilter, setRankFilter] = useState('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<OfficerRecord | null>(null);
  const [viewingProfile, setViewingProfile] = useState<OfficerRecord | null>(null);
  const [officerHistory, setOfficerHistory] = useState<OfficerHistoryRecord[]>([]);
  const [historyNote, setHistoryNote] = useState('');
  const [lightbox, setLightbox] = useState<{src: string; title: string; subtitle?: string} | null>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const quickPhotoInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState({
    badge_number: '',
    full_name: '',
    gender: 'Lab',
    rank: 'Xiddigle',
    station_name: 'Saldhigga Dhexe ee Garoowe',
    region: 'Nugaal',
    district: 'Garoowe',
    department: 'Baaritaanka Dambiyada (CID)',
    phone: '+252 90 ',
    address: '',
    registration_date: new Date().toISOString().slice(0, 10),
    status: 'On Duty',
  });
  const [error, setError] = useState('');

  async function loadItems() {
    const res = await apiFetch<{items: OfficerRecord[]}>('/api/officers', {}, token);
    setItems(res.items);
    if (viewingProfile) {
      const refreshed = res.items.find((o) => o.id === viewingProfile.id);
      if (refreshed) setViewingProfile(refreshed);
    }
  }
  useEffect(() => {
    loadItems().catch(() => {});
  }, [token]);

  async function loadOfficerHistory(officerId: string) {
    try {
      const res = await apiFetch<{history: OfficerHistoryRecord[]}>(`/api/officers/${officerId}/history`, {}, token);
      setOfficerHistory(res.history);
    } catch {
      setOfficerHistory([]);
    }
  }

  useEffect(() => {
    if (viewingProfile) {
      loadOfficerHistory(viewingProfile.id);
    }
  }, [viewingProfile?.id]);

  function openNew() {
    setEditing(null);
    setPhotoFile(null);
    setError('');
    setForm({
      badge_number: '',
      full_name: '',
      gender: 'Lab',
      rank: 'Xiddigle',
      station_name: user.station || 'Saldhigga Dhexe ee Garoowe',
      region: 'Nugaal',
      district: 'Garoowe',
      department: 'Baaritaanka Dambiyada (CID)',
      phone: '+252 90 ',
      address: '',
      registration_date: new Date().toISOString().slice(0, 10),
      status: 'On Duty',
    });
    setModalOpen(true);
  }

  function openEdit(officer: OfficerRecord) {
    setEditing(officer);
    setPhotoFile(null);
    setError('');
    setForm({
      badge_number: officer.badge_number,
      full_name: officer.full_name,
      gender: officer.gender || 'Lab',
      rank: officer.rank,
      station_name: officer.station_name,
      region: officer.region || 'Nugaal',
      district: officer.district || '',
      department: officer.department,
      phone: officer.phone,
      address: officer.address || '',
      registration_date: officer.registration_date || officer.created_at.slice(0, 10),
      status: officer.status,
    });
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('badge_number', form.badge_number);
      fd.append('full_name', form.full_name);
      fd.append('gender', form.gender);
      fd.append('rank', form.rank);
      fd.append('station_name', form.station_name);
      fd.append('region', form.region);
      fd.append('district', form.district);
      fd.append('department', form.department);
      fd.append('phone', form.phone);
      fd.append('address', form.address);
      fd.append('registration_date', form.registration_date);
      fd.append('status', form.status);
      if (photoFile) {
        fd.append('photo', photoFile);
      }

      if (editing) {
        await apiFetch(`/api/officers/${editing.id}`, {method: 'PUT', body: fd}, token);
      } else {
        await apiFetch('/api/officers', {method: 'POST', body: fd}, token);
      }
      setModalOpen(false);
      setPhotoFile(null);
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    } finally {
      setSaving(false);
    }
  }

  async function handleReplaceOfficerPhoto(officerId: string, file: File) {
    setError('');
    try {
      const fd = new FormData();
      fd.append('photo', file);
      const res = await apiFetch<{item: OfficerRecord}>(`/api/officers/${officerId}/photo`, {
        method: 'POST',
        body: fd,
      }, token);
      setViewingProfile(res.item);
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sawirka lama beddeli karin.');
    }
  }

  const uniqueStations = Array.from(new Set(items.map((o) => o.station_name))).filter(Boolean);
  const uniqueRanks = Array.from(new Set(items.map((o) => o.rank))).filter(Boolean);

  const filtered = items.filter((o) => {
    if (stationFilter !== 'ALL' && o.station_name !== stationFilter) return false;
    if (rankFilter !== 'ALL' && o.rank !== rankFilter) return false;
    const q = search.toLowerCase();
    return (
      !q ||
      o.full_name.toLowerCase().includes(q) ||
      o.badge_number.toLowerCase().includes(q) ||
      o.rank.toLowerCase().includes(q) ||
      o.department.toLowerCase().includes(q) ||
      o.station_name.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-navy-900">
            {MODULE_LABELS.officers[lang]}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'so'
              ? 'Liiska saraakiisha booliska, sawirradooda, waaxaha, iyo taariikhda shaqada.'
              : 'Puntland Police officers, official photographs, units, and service history.'}
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-lg self-start sm:self-auto cursor-pointer"
          >
            <Plus className="w-4 h-4 text-gold-400" />
            <span>{t.addRecord}</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={lang === 'so' ? 'Raadi sarkaal, ID, darajo, ama waax...' : 'Search officer, ID, rank, or unit...'}
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-navy-700"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={stationFilter}
            onChange={(e) => setStationFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">{lang === 'so' ? 'Dhammaan Saldhigyada' : 'All Stations'}</option>
            {uniqueStations.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            value={rankFilter}
            onChange={(e) => setRankFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            <option value="ALL">{lang === 'so' ? 'Dhammaan Darajooyinka' : 'All Ranks'}</option>
            {uniqueRanks.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">{lang === 'so' ? 'Sawir & Officer ID' : 'Photo & Officer ID'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Magaca Sarkaalka' : 'Officer Name'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Darajada' : 'Rank'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Waaxda & Saldhigga' : 'Department & Station'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Xaaladda Shaqo' : 'Employment Status'}</th>
                <th className="py-3 px-4 text-right">{lang === 'so' ? 'Hawlaha' : 'Actions'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-3">
                      <AuthorizedPhoto
                        src={o.photo_path}
                        token={token}
                        alt={o.full_name}
                        className="w-11 h-11 rounded-lg object-cover border border-slate-200 bg-slate-100"
                        title={o.photo_path ? t.viewLargePhoto : o.full_name}
                        onClick={
                          o.photo_path
                            ? () =>
                                setLightbox({
                                  src: o.photo_path,
                                  title: o.full_name,
                                  subtitle: `${o.badge_number} · ${o.rank}`,
                                })
                            : undefined
                        }
                      />
                      <span className="font-mono text-xs font-semibold text-navy-800 tabular-nums">
                        {o.badge_number}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      onClick={() => setViewingProfile(o)}
                      className="font-semibold text-navy-900 hover:underline text-left cursor-pointer"
                    >
                      {o.full_name}
                    </button>
                    <p className="font-mono text-xs text-slate-500 mt-0.5">{o.phone}</p>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">{o.rank}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    <p className="font-medium text-slate-800">{o.department}</p>
                    <p className="text-slate-500">{o.station_name}</p>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <p className="font-semibold text-navy-900">{o.status}</p>
                    <p className="font-mono text-[11px] text-slate-400 tabular-nums mt-0.5">
                      {o.registration_date || o.created_at.slice(0, 10)}
                    </p>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setViewingProfile(o)}
                        title={t.viewProfile}
                        className="p-1.5 rounded-md border border-slate-200 text-navy-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => openEdit(o)}
                          title={t.edit}
                          className="p-1.5 rounded-md border border-slate-200 text-navy-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={async () => {
                            await apiFetch(`/api/officers/${o.id}`, {method: 'DELETE'}, token);
                            if (viewingProfile?.id === o.id) setViewingProfile(null);
                            loadItems();
                          }}
                          title={t.delete}
                          className="p-1.5 rounded-md border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Officer Profile Detail Modal */}
      {viewingProfile && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="bg-navy-900 px-6 py-4 text-white flex items-center justify-between">
              <div>
                <p className="font-mono text-xs text-gold-400 tabular-nums">{viewingProfile.badge_number}</p>
                <h3 className="font-display font-bold text-lg">{viewingProfile.full_name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingProfile(null)}
                className="text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="flex flex-col sm:flex-row gap-5 items-start">
                <div className="space-y-2 shrink-0">
                  <AuthorizedPhoto
                    src={viewingProfile.photo_path}
                    token={token}
                    alt={viewingProfile.full_name}
                    className="w-36 h-36 rounded-xl object-cover border-2 border-slate-200 bg-slate-100 shadow-sm"
                    iconClassName="w-12 h-12 text-slate-400"
                    onClick={
                      viewingProfile.photo_path
                        ? () =>
                            setLightbox({
                              src: viewingProfile.photo_path,
                              title: viewingProfile.full_name,
                              subtitle: `${viewingProfile.badge_number} · ${viewingProfile.rank}`,
                            })
                        : undefined
                    }
                  />
                  <div className="flex flex-col gap-1.5">
                    {viewingProfile.photo_path && (
                      <button
                        type="button"
                        onClick={() =>
                          setLightbox({
                            src: viewingProfile.photo_path,
                            title: viewingProfile.full_name,
                            subtitle: `${viewingProfile.badge_number} · ${viewingProfile.rank}`,
                          })
                        }
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-semibold text-navy-900 hover:bg-slate-50 cursor-pointer"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>{t.viewLargePhoto}</span>
                      </button>
                    )}
                    <input
                      ref={quickPhotoInputRef}
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          handleReplaceOfficerPhoto(viewingProfile.id, f);
                        }
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => quickPhotoInputRef.current?.click()}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 bg-navy-900 hover:bg-navy-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-gold-400" />
                      <span>{viewingProfile.photo_path ? t.replacePhoto : t.uploadPhoto}</span>
                    </button>
                  </div>
                </div>

                <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs w-full">
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-slate-500">{lang === 'so' ? 'Darajada' : 'Rank'}</p>
                    <p className="font-semibold text-slate-900 mt-0.5">{viewingProfile.rank}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-slate-500">{lang === 'so' ? 'Xaaladda Shaqo' : 'Employment Status'}</p>
                    <p className="font-semibold text-navy-900 mt-0.5">{viewingProfile.status}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-slate-500">{lang === 'so' ? 'Waaxda' : 'Department'}</p>
                    <p className="font-semibold text-slate-900 mt-0.5">{viewingProfile.department}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-slate-500">{lang === 'so' ? 'Saldhigga' : 'Station'}</p>
                    <p className="font-semibold text-slate-900 mt-0.5">{viewingProfile.station_name}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-slate-500">{lang === 'so' ? 'Lambarka Telefoonka' : 'Phone Number'}</p>
                    <p className="font-mono font-semibold text-slate-900 mt-0.5">{viewingProfile.phone}</p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-slate-500">{lang === 'so' ? 'Taariikhda Diiwaangelinta' : 'Registration Date'}</p>
                    <p className="font-mono font-semibold text-slate-900 mt-0.5">
                      {viewingProfile.registration_date || viewingProfile.created_at.slice(0, 10)}
                    </p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-slate-500">{lang === 'so' ? 'Gobolka / Degmada' : 'Region / District'}</p>
                    <p className="font-semibold text-slate-900 mt-0.5">
                      {viewingProfile.region || 'Puntland'} {viewingProfile.district ? `· ${viewingProfile.district}` : ''}
                    </p>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-lg border border-slate-200">
                    <p className="text-slate-500">{lang === 'so' ? 'Cinwaanka' : 'Address'}</p>
                    <p className="font-semibold text-slate-900 mt-0.5">{viewingProfile.address || '—'}</p>
                  </div>
                </div>
              </div>

              {/* Officer Service History */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                <h4 className="font-display font-bold text-xs uppercase text-navy-900 inline-flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{lang === 'so' ? 'Taariikhda Shaqada Sarkaalka' : 'Officer Service History'}</span>
                </h4>
                {canEdit && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!historyNote.trim()) return;
                      await apiFetch(
                        `/api/officers/${viewingProfile.id}/history`,
                        {method: 'POST', body: JSON.stringify({action: 'SERVICE_NOTE', details: historyNote.trim()})},
                        token
                      );
                      setHistoryNote('');
                      await loadOfficerHistory(viewingProfile.id);
                    }}
                    className="flex gap-2"
                  >
                    <input
                      type="text"
                      value={historyNote}
                      onChange={(e) => setHistoryNote(e.target.value)}
                      placeholder={lang === 'so' ? 'Ku dar qoraal dallacaad ama wareejin saldhig...' : 'Add promotion or transfer note...'}
                      className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-xs"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 bg-navy-900 text-white rounded-lg text-xs font-semibold cursor-pointer"
                    >
                      {t.save}
                    </button>
                  </form>
                )}
                <div className="divide-y divide-slate-100 max-h-44 overflow-y-auto">
                  {officerHistory.map((h) => (
                    <div key={h.id} className="py-2 text-xs">
                      <div className="flex justify-between font-mono text-slate-500">
                        <span className="font-semibold text-navy-800">{h.action}</span>
                        <span className="tabular-nums">{new Date(h.created_at).toLocaleDateString()}</span>
                      </div>
                      <p className="text-slate-800 mt-0.5">{h.details}</p>
                    </div>
                  ))}
                  {officerHistory.length === 0 && (
                    <p className="text-xs text-slate-400 py-2">
                      {lang === 'so' ? 'Weli taariikh shaqo laguma darin.' : 'No service history recorded yet.'}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewingProfile;
                      setViewingProfile(null);
                      openEdit(target);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold text-navy-900 hover:bg-slate-50 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>{t.edit}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewingProfile(null)}
                  className="px-5 py-2 bg-navy-900 text-white rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {lang === 'so' ? 'Xir' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Register / Edit Officer Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[92vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-navy-900">
                {editing
                  ? lang === 'so'
                    ? 'Wax Ka Beddel Xogta Sarkaalka'
                    : 'Edit Police Officer'
                  : lang === 'so'
                    ? 'Diiwaangeli Sarkaal Cusub'
                    : 'Register Police Officer'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <PhotoUploadField
                lang={lang}
                token={token}
                existingPhotoPath={editing?.photo_path}
                selectedFile={photoFile}
                onFileSelected={setPhotoFile}
                label={lang === 'so' ? 'Sawirka Sarkaalka (Profile Photo)' : 'Officer Photograph / Profile Image'}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Magaca Buuxa *' : 'Full Name *'}
                  </label>
                  <input
                    required
                    value={form.full_name}
                    onChange={(e) => setForm({...form, full_name: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Aqoonsiga Sarkaalka (Officer ID) *' : 'Officer ID *'}
                  </label>
                  <input
                    required
                    placeholder="PL-1402"
                    value={form.badge_number}
                    onChange={(e) => setForm({...form, badge_number: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Darajada *' : 'Rank *'}
                  </label>
                  <input
                    required
                    value={form.rank}
                    onChange={(e) => setForm({...form, rank: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Waaxda *' : 'Department *'}
                  </label>
                  <input
                    required
                    value={form.department}
                    onChange={(e) => setForm({...form, department: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Lambarka Telefoonka *' : 'Phone Number *'}
                  </label>
                  <input
                    required
                    value={form.phone}
                    onChange={(e) => setForm({...form, phone: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Saldhigga *' : 'Station *'}
                  </label>
                  <input
                    required
                    value={form.station_name}
                    onChange={(e) => setForm({...form, station_name: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Taariikhda Diiwaangelinta *' : 'Registration Date *'}
                  </label>
                  <input
                    type="date"
                    required
                    value={form.registration_date}
                    onChange={(e) => setForm({...form, registration_date: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Xaaladda Shaqo *' : 'Employment Status *'}
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({...form, status: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="On Duty">On Duty</option>
                    <option value="Off Duty">Off Duty</option>
                    <option value="Active">Active</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Suspended">Suspended</option>
                    <option value="Retired">Retired</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Jinsiga' : 'Gender'}
                  </label>
                  <select
                    value={form.gender}
                    onChange={(e) => setForm({...form, gender: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="Lab">Lab / Male</option>
                    <option value="Dheddig">Dheddig / Female</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Gobolka' : 'Region'}
                  </label>
                  <select
                    value={form.region}
                    onChange={(e) => setForm({...form, region: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    {PUNTLAND_REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Degmada' : 'District'}
                  </label>
                  <input
                    value={form.district}
                    onChange={(e) => setForm({...form, district: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'so' ? 'Cinwaanka' : 'Address'}
                </label>
                <input
                  value={form.address}
                  onChange={(e) => setForm({...form, address: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {saving ? '...' : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {lightbox && (
        <PhotoLightboxModal
          src={lightbox.src}
          token={token}
          title={lightbox.title}
          subtitle={lightbox.subtitle}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}

export function StationsView({token, user, lang}: ModuleBaseProps) {
  const t = UI_TEXT[lang];
  const isSuper = user.role === 'SUPER_ADMIN';
  const canCreate = isSuper || user.action_permissions.create;
  const canEdit = isSuper || user.action_permissions.edit;

  const [items, setItems] = useState<StationRecord[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StationRecord | null>(null);
  const [commanderPhoto, setCommanderPhoto] = useState<File | null>(null);
  const [stationLogo, setStationLogo] = useState<File | null>(null);
  const [lightbox, setLightbox] = useState<{src: string; title: string; subtitle?: string} | null>(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    code: '',
    name: '',
    region: 'Nugaal',
    district: '',
    commander: '',
    phone: '+252 90 ',
    email: '',
    address: '',
    officer_count: 45,
    status: 'Active',
  });

  async function loadItems() {
    const res = await apiFetch<{items: StationRecord[]}>('/api/stations', {}, token);
    setItems(res.items);
  }
  useEffect(() => {
    loadItems().catch(() => {});
  }, [token]);

  function openNew() {
    setEditing(null);
    setCommanderPhoto(null);
    setStationLogo(null);
    setError('');
    setForm({
      code: '',
      name: '',
      region: 'Nugaal',
      district: '',
      commander: '',
      phone: '+252 90 ',
      email: '',
      address: '',
      officer_count: 45,
      status: 'Active',
    });
    setModalOpen(true);
  }

  function openEdit(st: StationRecord) {
    setEditing(st);
    setCommanderPhoto(null);
    setStationLogo(null);
    setError('');
    setForm({
      code: st.code,
      name: st.name,
      region: st.region,
      district: st.district || '',
      commander: st.commander,
      phone: st.phone,
      email: st.email || '',
      address: st.address || '',
      officer_count: st.officer_count,
      status: st.status || 'Active',
    });
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const fd = new FormData();
      fd.append('code', form.code);
      fd.append('name', form.name);
      fd.append('region', form.region);
      fd.append('district', form.district);
      fd.append('commander', form.commander);
      fd.append('phone', form.phone);
      fd.append('email', form.email);
      fd.append('address', form.address);
      fd.append('officer_count', String(form.officer_count));
      fd.append('status', form.status);
      if (commanderPhoto) fd.append('commander_photo', commanderPhoto);
      if (stationLogo) fd.append('station_logo', stationLogo);

      if (editing) {
        await apiFetch(`/api/stations/${editing.id}`, {method: 'PUT', body: fd}, token);
      } else {
        await apiFetch('/api/stations', {method: 'POST', body: fd}, token);
      }
      setModalOpen(false);
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kaydinta saldhiggu way fashilantay.');
    }
  }

  async function handleToggleStatus(st: StationRecord) {
    const nextStatus = st.status === 'Active' ? 'Inactive' : 'Active';
    const fd = new FormData();
    fd.append('status', nextStatus);
    await apiFetch(`/api/stations/${st.id}`, {method: 'PUT', body: fd}, token);
    await loadItems();
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-navy-900">
            {MODULE_LABELS.stations[lang]}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'so'
              ? 'Saldhigyada gobollada Puntland, taliyayaasha, sawirrada, iyo astaanta saldhigga.'
              : 'Regional Puntland Police stations, commanders, photographs, and status management.'}
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-navy-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            <Plus className="w-4 h-4 text-gold-400" />
            <span>{t.addRecord}</span>
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-xs">{error}</div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {items.map((st) => (
          <div key={st.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {st.logo_path ? (
                  <AuthorizedPhoto
                    src={st.logo_path}
                    token={token}
                    alt={st.name}
                    className="w-11 h-11 rounded-lg object-cover border border-slate-200 shrink-0"
                    onClick={() => setLightbox({src: st.logo_path!, title: st.name, subtitle: st.code})}
                  />
                ) : (
                  <div className="w-11 h-11 rounded-lg bg-navy-900 text-gold-400 flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0">
                  <span className="font-mono text-xs font-semibold text-gold-600 tabular-nums">
                    {st.code}
                  </span>
                  <h3 className="font-display font-bold text-navy-900 text-sm truncate">{st.name}</h3>
                </div>
              </div>
              <span
                className={`text-xs font-semibold shrink-0 ${
                  st.status === 'Active' ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {st.status || 'Active'}
              </span>
            </div>

            <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
              <AuthorizedPhoto
                src={st.commander_photo_path}
                token={token}
                alt={st.commander}
                className="w-10 h-10 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                onClick={
                  st.commander_photo_path
                    ? () =>
                        setLightbox({
                          src: st.commander_photo_path!,
                          title: st.commander,
                          subtitle: st.name,
                        })
                    : undefined
                }
              />
              <div className="min-w-0 text-xs">
                <p className="text-slate-500">{lang === 'so' ? 'Taliyaha Saldhigga' : 'Station Commander'}</p>
                <p className="font-semibold text-navy-900 truncate">{st.commander}</p>
              </div>
            </div>

            <div className="text-xs text-slate-600 space-y-1">
              <p>
                {st.region} {st.district ? `· ${st.district}` : ''}
              </p>
              <p className="font-mono tabular-nums">{st.phone}</p>
              {st.email && <p className="truncate">{st.email}</p>}
              {st.address && <p className="text-slate-500 truncate">{st.address}</p>}
            </div>

            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs gap-2">
              <span className="text-slate-500">
                {lang === 'so' ? 'Saraakiisha:' : 'Officers:'}{' '}
                <strong className="font-mono text-navy-900 tabular-nums">{st.officer_count}</strong>
              </span>
              {canEdit && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(st)}
                    className="px-2.5 py-1 border border-slate-200 rounded-md text-navy-700 hover:bg-slate-100 font-semibold cursor-pointer"
                  >
                    {t.edit}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(st)}
                    className="px-2.5 py-1 border border-slate-200 rounded-md text-slate-700 hover:bg-slate-100 font-semibold cursor-pointer"
                  >
                    {st.status === 'Active'
                      ? lang === 'so' ? 'Jooji' : 'Deactivate'
                      : lang === 'so' ? 'Hawlgeli' : 'Activate'}
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full max-h-[92vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-navy-900">
                {editing
                  ? lang === 'so' ? 'Wax Ka Beddel Saldhigga' : 'Edit Police Station'
                  : lang === 'so' ? 'Ku Dar Saldhig Cusub' : 'Add Police Station'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <PhotoUploadField
                  lang={lang}
                  token={token}
                  existingPhotoPath={editing?.commander_photo_path}
                  selectedFile={commanderPhoto}
                  onFileSelected={setCommanderPhoto}
                  label={lang === 'so' ? 'Sawirka Taliyaha Saldhigga' : 'Commander Photo'}
                />
                <PhotoUploadField
                  lang={lang}
                  token={token}
                  existingPhotoPath={editing?.logo_path}
                  selectedFile={stationLogo}
                  onFileSelected={setStationLogo}
                  label={lang === 'so' ? 'Astaanta Saldhigga (Station Logo)' : 'Station Logo'}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Magaca Saldhigga *' : 'Station Name *'}
                  </label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({...form, name: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Koodka Saldhigga' : 'Station Code'}
                  </label>
                  <input
                    placeholder="PL-NUG-01"
                    value={form.code}
                    onChange={(e) => setForm({...form, code: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Gobolka *' : 'Region *'}
                  </label>
                  <select
                    required
                    value={form.region}
                    onChange={(e) => setForm({...form, region: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    {PUNTLAND_REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Degmada' : 'District'}
                  </label>
                  <input
                    value={form.district}
                    onChange={(e) => setForm({...form, district: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Taliyaha Saldhigga *' : 'Commander Name *'}
                  </label>
                  <input
                    required
                    value={form.commander}
                    onChange={(e) => setForm({...form, commander: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Telefoonka' : 'Phone'}
                  </label>
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({...form, phone: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Iimaylka' : 'Email'}
                  </label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({...form, email: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {lang === 'so' ? 'Saraakiisha' : 'Officers'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={form.officer_count}
                      onChange={(e) => setForm({...form, officer_count: parseInt(e.target.value || '0', 10)})}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {lang === 'so' ? 'Xaaladda' : 'Status'}
                    </label>
                    <select
                      value={form.status}
                      onChange={(e) => setForm({...form, status: e.target.value})}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    >
                      <option value="Active">Active</option>
                      <option value="Inactive">Inactive</option>
                    </select>
                  </div>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'so' ? 'Cinwaanka Saldhigga' : 'Station Address'}
                </label>
                <input
                  value={form.address}
                  onChange={(e) => setForm({...form, address: e.target.value})}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-navy-900 text-white rounded-lg text-xs font-semibold cursor-pointer"
                >
                  {t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {lightbox && (
        <PhotoLightboxModal
          src={lightbox.src}
          token={token}
          title={lightbox.title}
          subtitle={lightbox.subtitle}
          onClose={() => setLightbox(null)}
        />
      )}
    </div>
  );
}

// ============================================================================
// OFFICIAL REPORTS & PRINT CENTER (FILTERED PDF, EXCEL .XLSX & PRINT)
// ============================================================================
export function ReportsView({token, user, lang, branding}: ModuleBaseProps) {
  const t = UI_TEXT[lang];
  const canExport = user.role === 'SUPER_ADMIN' || user.action_permissions.export_pdf;

  const [reportType, setReportType] = useState<'all' | 'criminals' | 'officers' | 'cases' | 'stations' | 'communications'>('all');
  const [period, setPeriod] = useState<'all' | 'daily' | 'monthly' | 'annual'>('all');
  const [regionFilter, setRegionFilter] = useState('');
  const [stationFilter, setStationFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [report, setReport] = useState<{
    generatedAt: string;
    generatedBy: string;
    criminals: CriminalRecord[];
    cases: CaseRecord[];
    evidence: EvidenceRecord[];
    officers: OfficerRecord[];
    stations: StationRecord[];
    communications: InterStationRequest[];
  } | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    params.set('period', period);
    if (regionFilter) params.set('region', regionFilter);
    if (stationFilter.trim()) params.set('station', stationFilter.trim());
    if (dateFrom) params.set('dateFrom', dateFrom);
    if (dateTo) params.set('dateTo', dateTo);

    apiFetch<typeof report>(`/api/reports/summary?${params.toString()}`, {}, token)
      .then(setReport)
      .catch(() => {});
  }, [token, period, regionFilter, stationFilter, dateFrom, dateTo]);

  function handleExportPdf() {
    if (!report) return;
    if (reportType === 'criminals') {
      exportOfficialTablePdf({
        branding,
        title: lang === 'so' ? 'Warbixinta Dambiilayaasha' : 'Criminal Registry Report',
        subtitle: `Period: ${period} · Records: ${report.criminals.length}`,
        generatedBy: user.full_name,
        columns: ['ID', 'Magaca', 'Dembiga', 'Saldhigga', 'Xaaladda'],
        rows: report.criminals.map((c) => [c.record_number, c.full_name, c.offense_category, c.station_name, c.status]),
        filename: 'PPCMS-Criminals-Report.pdf',
        token,
        module: 'reports',
      });
      return;
    }
    if (reportType === 'officers') {
      exportOfficialTablePdf({
        branding,
        title: lang === 'so' ? 'Warbixinta Saraakiisha Booliska' : 'Police Officers Report',
        subtitle: `Period: ${period} · Officers: ${report.officers.length}`,
        generatedBy: user.full_name,
        columns: ['Badge', 'Magaca', 'Darajada', 'Waaxda', 'Saldhigga'],
        rows: report.officers.map((o) => [o.badge_number, o.full_name, o.rank, o.department, o.station_name]),
        filename: 'PPCMS-Officers-Report.pdf',
        token,
        module: 'reports',
      });
      return;
    }
    if (reportType === 'cases') {
      exportOfficialTablePdf({
        branding,
        title: lang === 'so' ? 'Warbixinta Kiisaska Booliska' : 'Police Cases Report',
        subtitle: `Period: ${period} · Cases: ${report.cases.length}`,
        generatedBy: user.full_name,
        columns: ['Case #', 'Cinwaanka', 'Nooca', 'Saldhigga', 'Xaaladda'],
        rows: report.cases.map((c) => [c.case_number, c.title, c.crime_type, c.station_name, c.status]),
        filename: 'PPCMS-Cases-Report.pdf',
        token,
        module: 'reports',
      });
      return;
    }
    if (reportType === 'stations') {
      exportOfficialTablePdf({
        branding,
        title: lang === 'so' ? 'Warbixinta Saldhigyada Booliska' : 'Police Stations Report',
        subtitle: `Total Stations: ${report.stations.length}`,
        generatedBy: user.full_name,
        columns: ['Code', 'Saldhigga', 'Gobolka', 'Taliyaha', 'Saraakiisha'],
        rows: report.stations.map((s) => [s.code, s.name, s.region, s.commander, String(s.officer_count)]),
        filename: 'PPCMS-Stations-Report.pdf',
        token,
        module: 'reports',
      });
      return;
    }
    if (reportType === 'communications') {
      exportOfficialTablePdf({
        branding,
        title: lang === 'so' ? 'Warbixinta Xiriirka Saldhigyada' : 'Inter-Station Communication Report',
        subtitle: `Total Requests: ${report.communications.length}`,
        generatedBy: user.full_name,
        columns: ['Reference', 'Diray', 'Helay', 'Mawduuca', 'Xaaladda'],
        rows: report.communications.map((r) => [
          r.reference_number,
          r.sending_station,
          r.receiving_station,
          r.subject,
          r.status,
        ]),
        filename: 'PPCMS-Communications-Report.pdf',
        token,
        module: 'reports',
      });
      return;
    }

    exportOfficialTablePdf({
      branding,
      title: lang === 'so' ? 'Warbixinta Guud ee Taliska Booliska Puntland' : 'Executive Police Operations Report',
      subtitle: `Period: ${period} · Criminals: ${report.criminals.length} · Cases: ${report.cases.length} · Officers: ${report.officers.length}`,
      generatedBy: user.full_name,
      columns: ['Nooca', 'Lambar', 'Faahfaahin', 'Saldhigga', 'Xaaladda'],
      rows: [
        ...report.criminals.slice(0, 15).map((c) => ['Eedaysane', c.record_number, c.full_name, c.station_name, c.status]),
        ...report.cases.slice(0, 15).map((cs) => ['Kiis', cs.case_number, cs.title, cs.station_name, cs.status]),
        ...report.communications
          .slice(0, 10)
          .map((cm) => ['Xiriir', cm.reference_number, cm.subject, `${cm.sending_station}->${cm.receiving_station}`, cm.status]),
      ],
      filename: 'PPCMS-Official-Summary-Report.pdf',
      token,
      module: 'reports',
    });
  }

  function handleExportExcel() {
    if (!report) return;
    exportExcelReport({
      sheets: [
        {
          name: 'Criminals',
          columns: ['Record #', 'Full Name', 'Gender', 'Offense', 'Station', 'Region', 'Status', 'Date'],
          rows: report.criminals.map((c) => [
            c.record_number,
            c.full_name,
            c.gender,
            c.offense_category,
            c.station_name,
            c.region || '',
            c.status,
            c.registration_date,
          ]),
        },
        {
          name: 'Cases',
          columns: ['Case #', 'Title', 'Crime Type', 'Priority', 'Status', 'Station', 'Region', 'Lead Officer', 'Date'],
          rows: report.cases.map((c) => [
            c.case_number,
            c.title,
            c.crime_type,
            c.priority,
            c.status,
            c.station_name,
            c.region || '',
            c.lead_officer,
            c.incident_date,
          ]),
        },
        {
          name: 'Officers',
          columns: ['Badge #', 'Full Name', 'Rank', 'Department', 'Station', 'Region', 'Phone', 'Status'],
          rows: report.officers.map((o) => [
            o.badge_number,
            o.full_name,
            o.rank,
            o.department,
            o.station_name,
            o.region || '',
            o.phone,
            o.status,
          ]),
        },
        {
          name: 'Stations',
          columns: ['Code', 'Name', 'Region', 'District', 'Commander', 'Phone', 'Officers', 'Status'],
          rows: report.stations.map((s) => [
            s.code,
            s.name,
            s.region,
            s.district || '',
            s.commander,
            s.phone,
            s.officer_count,
            s.status,
          ]),
        },
        {
          name: 'Communications',
          columns: ['Reference', 'Sending', 'Receiving', 'Case #', 'Subject', 'Status', 'Approved', 'Date'],
          rows: report.communications.map((r) => [
            r.reference_number,
            r.sending_station,
            r.receiving_station,
            r.related_case_number,
            r.subject,
            r.status,
            r.approved_for_sharing ? 'Yes' : 'No',
            r.request_date,
          ]),
        },
      ],
      filename: `PPCMS-Report-${period}.xlsx`,
      token,
      module: 'reports',
      title: `Excel Report (${period})`,
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-xl font-bold text-navy-900">
            {MODULE_LABELS.reports[lang]}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'so'
              ? 'Soo saarista warbixinnada PDF, Excel (.xlsx), iyo daabacaadda maalinlaha/bilaha/sanadlaha.'
              : 'Generate filtered PDF, Excel (.xlsx), and printable daily, monthly, and annual police reports.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{t.printDoc}</span>
          </button>
          {report && canExport && (
            <>
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-emerald-700 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <FileDown className="w-4 h-4" />
                <span>{t.exportExcel}</span>
              </button>
              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                <FileDown className="w-4 h-4 text-gold-400" />
                <span>{t.exportPdf}</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Report Filter Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 no-print">
        <select
          value={reportType}
          onChange={(e) => setReportType(e.target.value as typeof reportType)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
        >
          <option value="all">{lang === 'so' ? 'Warbixinta Guud' : 'All Modules Summary'}</option>
          <option value="criminals">{lang === 'so' ? 'Warbixinta Dambiilayaasha' : 'Criminal Records Report'}</option>
          <option value="officers">{lang === 'so' ? 'Warbixinta Saraakiisha' : 'Police Officers Report'}</option>
          <option value="cases">{lang === 'so' ? 'Warbixinta Kiisaska' : 'Cases Report'}</option>
          <option value="stations">{lang === 'so' ? 'Warbixinta Saldhigyada' : 'Stations Report'}</option>
          <option value="communications">{lang === 'so' ? 'Xiriirka Saldhigyada' : 'Inter-Station Comms'}</option>
        </select>
        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value as typeof period)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-xs"
        >
          <option value="all">{lang === 'so' ? 'Dhammaan Waqtiga' : 'All Time'}</option>
          <option value="daily">{lang === 'so' ? 'Maalinle (Daily)' : 'Daily Report'}</option>
          <option value="monthly">{lang === 'so' ? 'Bille (Monthly)' : 'Monthly Report'}</option>
          <option value="annual">{lang === 'so' ? 'Sanadle (Annual)' : 'Annual Report'}</option>
        </select>
        <select
          value={regionFilter}
          onChange={(e) => setRegionFilter(e.target.value)}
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
          value={stationFilter}
          onChange={(e) => setStationFilter(e.target.value)}
          placeholder={lang === 'so' ? 'Saldhigga...' : 'Filter station...'}
          className="px-3 py-2 border border-slate-300 rounded-lg text-xs"
        />
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className="px-3 py-2 border border-slate-300 rounded-lg text-xs font-mono"
        />
      </div>

      {/* Printable Official Document Sheet */}
      <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b-2 border-navy-900">
          <div className="flex items-center gap-4">
            <DynamicLogo
              logo={branding.activeLogo}
              alt={branding.organizationName}
              sizeClass="h-20 w-20"
              roundedClass="rounded-xl"
            />
            <div>
              <p className="font-display font-bold text-navy-900 text-lg uppercase tracking-wide">
                {branding.organizationName}
              </p>
              <p className="text-sm font-medium text-gold-600">{branding.systemName}</p>
              <p className="text-xs text-slate-500 mt-1">
                {branding.contactAddress} · {branding.contactPhone}
              </p>
            </div>
          </div>
          <div className="text-left sm:text-right text-xs text-slate-600 space-y-1">
            <p className="font-semibold text-navy-900">
              {lang === 'so' ? 'Warbixin Rasmi ah' : 'Official Report'} ({period.toUpperCase()})
            </p>
            <p className="font-mono tabular-nums">{new Date().toLocaleDateString()}</p>
            <p>{user.full_name}</p>
          </div>
        </div>

        {report ? (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs text-slate-500">{lang === 'so' ? 'Dambiilayaal' : 'Criminals'}</p>
                <p className="font-display text-2xl font-bold text-navy-900 tabular-nums mt-1">
                  {report.criminals.length}
                </p>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs text-slate-500">{lang === 'so' ? 'Kiisas' : 'Cases'}</p>
                <p className="font-display text-2xl font-bold text-navy-900 tabular-nums mt-1">
                  {report.cases.length}
                </p>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs text-slate-500">{lang === 'so' ? 'Saraakiil' : 'Officers'}</p>
                <p className="font-display text-2xl font-bold text-navy-900 tabular-nums mt-1">
                  {report.officers.length}
                </p>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs text-slate-500">{lang === 'so' ? 'Caddaymo' : 'Evidence'}</p>
                <p className="font-display text-2xl font-bold text-navy-900 tabular-nums mt-1">
                  {report.evidence.length}
                </p>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs text-slate-500">{lang === 'so' ? 'Saldhigyo' : 'Stations'}</p>
                <p className="font-display text-2xl font-bold text-navy-900 tabular-nums mt-1">
                  {report.stations.length}
                </p>
              </div>
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs text-slate-500">{lang === 'so' ? 'Xiriir' : 'Comms'}</p>
                <p className="font-display text-2xl font-bold text-navy-900 tabular-nums mt-1">
                  {report.communications.length}
                </p>
              </div>
            </div>

            {report.cases.length > 0 && (reportType === 'all' || reportType === 'cases') && (
              <div>
                <h3 className="font-display font-bold text-navy-900 text-sm mb-3">
                  {lang === 'so' ? 'Soo Koobidda Kiisaska' : 'Cases Summary'}
                </h3>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-600">
                      <th className="py-2 pr-3">Case #</th>
                      <th className="py-2 pr-3">{lang === 'so' ? 'Cinwaanka' : 'Title'}</th>
                      <th className="py-2 pr-3">{lang === 'so' ? 'Saldhigga' : 'Station'}</th>
                      <th className="py-2">{lang === 'so' ? 'Xaaladda' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.cases.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2 pr-3 font-mono font-semibold tabular-nums">{c.case_number}</td>
                        <td className="py-2 pr-3">{c.title}</td>
                        <td className="py-2 pr-3">{c.station_name}</td>
                        <td className="py-2 font-semibold">{c.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {report.criminals.length > 0 && reportType === 'criminals' && (
              <div>
                <h3 className="font-display font-bold text-navy-900 text-sm mb-3">
                  {lang === 'so' ? 'Diiwaanka Dambiilayaasha' : 'Criminal Records'}
                </h3>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-600">
                      <th className="py-2 pr-3">ID</th>
                      <th className="py-2 pr-3">{lang === 'so' ? 'Magaca' : 'Name'}</th>
                      <th className="py-2 pr-3">{lang === 'so' ? 'Dembiga' : 'Offense'}</th>
                      <th className="py-2">{lang === 'so' ? 'Xaaladda' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.criminals.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2 pr-3 font-mono font-semibold tabular-nums">{r.record_number}</td>
                        <td className="py-2 pr-3">{r.full_name}</td>
                        <td className="py-2 pr-3">{r.offense_category}</td>
                        <td className="py-2 font-semibold">{r.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {report.officers.length > 0 && reportType === 'officers' && (
              <div>
                <h3 className="font-display font-bold text-navy-900 text-sm mb-3">
                  {lang === 'so' ? 'Saraakiisha Booliska' : 'Police Officers'}
                </h3>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-600">
                      <th className="py-2 pr-3">Badge #</th>
                      <th className="py-2 pr-3">{lang === 'so' ? 'Magaca' : 'Name'}</th>
                      <th className="py-2 pr-3">{lang === 'so' ? 'Darajada' : 'Rank'}</th>
                      <th className="py-2">{lang === 'so' ? 'Saldhigga' : 'Station'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.officers.map((o) => (
                      <tr key={o.id}>
                        <td className="py-2 pr-3 font-mono font-semibold tabular-nums">{o.badge_number}</td>
                        <td className="py-2 pr-3">{o.full_name}</td>
                        <td className="py-2 pr-3">{o.rank}</td>
                        <td className="py-2">{o.station_name}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {report.communications.length > 0 && reportType === 'communications' && (
              <div>
                <h3 className="font-display font-bold text-navy-900 text-sm mb-3">
                  {lang === 'so' ? 'Xiriirka Saldhigyada' : 'Inter-Station Communications'}
                </h3>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-300 text-slate-600">
                      <th className="py-2 pr-3">Ref</th>
                      <th className="py-2 pr-3">{lang === 'so' ? 'Diray → Helay' : 'Route'}</th>
                      <th className="py-2 pr-3">{lang === 'so' ? 'Mawduuca' : 'Subject'}</th>
                      <th className="py-2">{lang === 'so' ? 'Xaaladda' : 'Status'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.communications.map((cm) => (
                      <tr key={cm.id}>
                        <td className="py-2 pr-3 font-mono font-semibold tabular-nums">{cm.reference_number}</td>
                        <td className="py-2 pr-3">{cm.sending_station} → {cm.receiving_station}</td>
                        <td className="py-2 pr-3">{cm.subject}</td>
                        <td className="py-2 font-semibold">{cm.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-slate-500">...</p>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// OWN PROFILE & PASSWORD CHANGE VIEW (ALL AUTHENTICATED USERS)
// ============================================================================
export function ProfileView({token, user, lang}: ModuleBaseProps) {
  const t = UI_TEXT[lang];
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setMessage('');
    setError('');
    if (newPassword !== confirmPassword) {
      setError(lang === 'so' ? 'Labada erey sir ah isma laha.' : 'Passwords do not match.');
      return;
    }
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({currentPassword, newPassword}),
      }, token);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setMessage(
        lang === 'so'
          ? 'Ereyga sirta ah si guul leh ayaa loo beddelay.'
          : 'Password updated successfully.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-lg font-bold text-navy-900">
          {lang === 'so' ? 'Xogta Akoonkayga' : 'My Profile'}
        </h2>
        <div className="divide-y divide-slate-100 text-sm">
          <div className="py-2.5 flex justify-between">
            <span className="text-slate-500">{lang === 'so' ? 'Magaca Buuxa' : 'Full Name'}</span>
            <span className="font-semibold text-slate-900">{user.full_name}</span>
          </div>
          <div className="py-2.5 flex justify-between">
            <span className="text-slate-500">{t.username}</span>
            <span className="font-mono font-semibold text-navy-900">{user.username}</span>
          </div>
          <div className="py-2.5 flex justify-between">
            <span className="text-slate-500">{lang === 'so' ? 'Doorka' : 'Role'}</span>
            <span className="font-semibold text-navy-900">
              {user.role === 'SUPER_ADMIN' ? t.superAdminRole : t.ordinaryUserRole}
            </span>
          </div>
          <div className="py-2.5 flex justify-between">
            <span className="text-slate-500">{lang === 'so' ? 'Saldhigga' : 'Station'}</span>
            <span className="text-slate-800">{user.station}</span>
          </div>
          <div className="py-2.5 flex justify-between">
            <span className="text-slate-500">{lang === 'so' ? 'Waaxda' : 'Department'}</span>
            <span className="text-slate-800">{user.department}</span>
          </div>
          <div className="py-2.5 flex justify-between">
            <span className="text-slate-500">{lang === 'so' ? 'Lambarka Aqoonsiga' : 'Badge Number'}</span>
            <span className="font-mono tabular-nums text-slate-800">{user.badge_number}</span>
          </div>
        </div>
        <div className="pt-2">
          <p className="text-xs font-semibold text-slate-500 mb-2">
            {lang === 'so' ? 'Qaybaha Lagugu Oggolaaday' : 'Assigned Modules'}
          </p>
          <p className="text-xs text-slate-700 leading-relaxed">
            {user.permissions.map((m) => MODULE_LABELS[m][lang]).join(' · ')}
          </p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="font-display text-lg font-bold text-navy-900 mb-4">
          {lang === 'so' ? 'Beddel Ereyga Sirta ah' : 'Change My Password'}
        </h2>
        <form onSubmit={handleChangePassword} className="space-y-4">
          {message && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{message}</span>
            </div>
          )}
          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {t.currentPassword}
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {t.newPassword}
            </label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {t.confirmPassword}
            </label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            <KeyRound className="w-4 h-4 text-gold-400" />
            <span>{t.saveNewPassword}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
