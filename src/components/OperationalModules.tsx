import {useEffect, useState, type FormEvent} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  FileDown,
  KeyRound,
  Plus,
  Printer,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  apiFetch,
  type AuthUser,
  type CaseRecord,
  type CriminalRecord,
  type EvidenceRecord,
  type Language,
  type OfficerRecord,
  type PublicBranding,
  type StationRecord,
} from '../types.ts';
import {MODULE_LABELS, UI_TEXT} from '../i18n.ts';
import {DynamicLogo} from './DynamicLogo.tsx';
import {exportOfficialDossierPdf, exportOfficialTablePdf} from './PdfExport.ts';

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
                <div key={cr.id} className="px-5 py-3.5 hover:bg-slate-50 transition-colors">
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
                  <p className="text-sm font-semibold text-slate-900 mt-1">{cr.full_name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {cr.offense_category} · {cr.station_name}
                  </p>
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
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    full_name: '',
    alias: '',
    national_id: '',
    gender: 'Lab',
    dob: '',
    address: '',
    offense_category: '',
    risk_level: 'Medium',
    status: 'Under Investigation',
    station_name: 'Saldhigga Dhexe ee Garoowe',
    notes: '',
  });

  async function loadItems() {
    setLoading(true);
    try {
      const res = await apiFetch<{items: CriminalRecord[]}>('/api/criminals', {}, token);
      setItems(res.items);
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
    setForm({
      full_name: '',
      alias: '',
      national_id: '',
      gender: 'Lab',
      dob: '',
      address: '',
      offense_category: '',
      risk_level: 'Medium',
      status: 'Under Investigation',
      station_name: user.station || 'Saldhigga Dhexe ee Garoowe',
      notes: '',
    });
    setModalOpen(true);
  }

  function openEdit(item: CriminalRecord) {
    setEditing(item);
    setForm({
      full_name: item.full_name,
      alias: item.alias || '',
      national_id: item.national_id || '',
      gender: item.gender,
      dob: item.dob || '',
      address: item.address || '',
      offense_category: item.offense_category,
      risk_level: item.risk_level,
      status: item.status,
      station_name: item.station_name,
      notes: item.notes || '',
    });
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await apiFetch(`/api/criminals/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form),
        }, token);
      } else {
        await apiFetch('/api/criminals', {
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
    setError('');
    try {
      await apiFetch(`/api/criminals/${id}`, {method: 'DELETE'}, token);
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  }

  const filtered = items.filter((item) => {
    const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
    const q = search.toLowerCase();
    const matchesSearch =
      !q ||
      item.full_name.toLowerCase().includes(q) ||
      item.record_number.toLowerCase().includes(q) ||
      item.offense_category.toLowerCase().includes(q) ||
      item.station_name.toLowerCase().includes(q);
    return matchesStatus && matchesSearch;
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
              ? 'Diiwaanka rasmiga ah ee eedaysanayaasha iyo xaaladdooda sharciga ah.'
              : 'Official registry of criminal subjects and custody statuses.'}
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              exportOfficialTablePdf({
                branding,
                title: lang === 'so' ? 'Warbixinta Diiwaanka Dambiilayaasha' : 'Criminal Registry Report',
                subtitle: `${lang === 'so' ? 'Wadarta Diiwaannada' : 'Total Records'}: ${filtered.length}`,
                generatedBy: user.full_name,
                columns: ['Lambar', 'Magaca Buuxa', 'Dembiga', 'Khatarta', 'Xaaladda'],
                rows: filtered.map((r) => [
                  r.record_number,
                  r.full_name,
                  r.offense_category,
                  r.risk_level,
                  r.status,
                ]),
                filename: 'PPCMS-Criminal-Registry.pdf',
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>{t.exportPdf}</span>
          </button>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-gold-400" />
            <span>{t.addRecord}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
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
                <th className="py-3 px-4">ID</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Magaca Buuxa' : 'Full Name'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Dembiga' : 'Offense'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Saldhigga' : 'Station'}</th>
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
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-navy-800 tabular-nums whitespace-nowrap">
                      {item.record_number}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900">{item.full_name}</p>
                      <p className="text-xs text-slate-500">
                        {item.national_id || '—'} · {item.gender}
                      </p>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{item.offense_category}</td>
                    <td className="py-3 px-4 text-slate-600 text-xs">{item.station_name}</td>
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
                                {label: 'Cinwaanka', value: item.address || '—'},
                                {label: 'Nooca Dembiga', value: item.offense_category},
                                {label: 'Heerka Khatarta', value: item.risk_level},
                                {label: 'Xaaladda', value: item.status},
                                {label: 'Saldhigga', value: item.station_name},
                              ],
                              notes: item.notes,
                              filename: `${item.record_number}.pdf`,
                            })
                          }
                          title={t.exportPdf}
                          className="p-1.5 rounded-md border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          title={t.edit}
                          className="p-1.5 rounded-md border border-slate-200 text-navy-700 hover:bg-slate-100 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        {user.can_delete_records && (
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

      {/* Add/Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-xl w-full max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-navy-900">
                {editing
                  ? lang === 'so'
                    ? 'Wax Ka Beddel Diiwaanka'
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
                    {lang === 'so' ? 'Naanays' : 'Alias'}
                  </label>
                  <input
                    value={form.alias}
                    onChange={(e) => setForm({...form, alias: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Aqoonsiga Qaranka' : 'National ID'}
                  </label>
                  <input
                    value={form.national_id}
                    onChange={(e) => setForm({...form, national_id: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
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
                    {lang === 'so' ? 'Nooca Dembiga *' : 'Offense Category *'}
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
                  {lang === 'so' ? 'Faahfaahin & Qoraal' : 'Notes'}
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
                  className="px-5 py-2 bg-navy-900 hover:bg-navy-800 text-white rounded-lg text-xs font-semibold cursor-pointer"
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
// CASES MODULE
// ============================================================================
export function CasesView({token, user, lang, branding}: ModuleBaseProps) {
  const t = UI_TEXT[lang];
  const [items, setItems] = useState<CaseRecord[]>([]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CaseRecord | null>(null);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    title: '',
    crime_type: '',
    priority: 'Medium',
    status: 'Open',
    station_name: user.station || 'Saldhigga Dhexe ee Garoowe',
    lead_officer: user.full_name,
    suspect_name: '',
    incident_date: new Date().toISOString().slice(0, 10),
    summary: '',
  });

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
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  }

  const filtered = items.filter((c) => {
    const q = search.toLowerCase();
    return (
      !q ||
      c.title.toLowerCase().includes(q) ||
      c.case_number.toLowerCase().includes(q) ||
      c.station_name.toLowerCase().includes(q)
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
              ? 'Gal-dacwadeedyada furan, baaritaannada socda, iyo kiisaska maxkamadda.'
              : 'Active investigation files, lead officers, and court case tracking.'}
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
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
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>{t.exportPdf}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setEditing(null);
              setForm({
                title: '',
                crime_type: '',
                priority: 'Medium',
                status: 'Open',
                station_name: user.station || 'Saldhigga Dhexe ee Garoowe',
                lead_officer: user.full_name,
                suspect_name: '',
                incident_date: new Date().toISOString().slice(0, 10),
                summary: '',
              });
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-gold-400" />
            <span>{t.addRecord}</span>
          </button>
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
                  </td>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900">{c.title}</p>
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
                        onClick={() => {
                          setEditing(c);
                          setForm({
                            title: c.title,
                            crime_type: c.crime_type,
                            priority: c.priority,
                            status: c.status,
                            station_name: c.station_name,
                            lead_officer: c.lead_officer,
                            suspect_name: c.suspect_name || '',
                            incident_date: c.incident_date,
                            summary: c.summary,
                          });
                          setModalOpen(true);
                        }}
                        className="p-1.5 rounded-md border border-slate-200 text-navy-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      {user.can_delete_records && (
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
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'so' ? 'Xaaladda' : 'Status'}
                  </label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({...form, status: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="Open">Open</option>
                    <option value="Under Review">Under Review</option>
                    <option value="In Court">In Court</option>
                    <option value="Closed">Closed</option>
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
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 border border-slate-300 bg-white text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
          >
            <FileDown className="w-4 h-4" />
            <span>{t.exportPdf}</span>
          </button>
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
  const [items, setItems] = useState<OfficerRecord[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    badge_number: '',
    full_name: '',
    rank: 'Xiddigle',
    station_name: 'Saldhigga Dhexe ee Garoowe',
    department: 'Baaritaanka Dambiyada (CID)',
    phone: '+252 90 ',
    status: 'On Duty',
  });
  const [error, setError] = useState('');

  async function loadItems() {
    const res = await apiFetch<{items: OfficerRecord[]}>('/api/officers', {}, token);
    setItems(res.items);
  }
  useEffect(() => {
    loadItems().catch(() => {});
  }, [token]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/officers', {method: 'POST', body: JSON.stringify(form)}, token);
      setModalOpen(false);
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error');
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl font-bold text-navy-900">
            {MODULE_LABELS.officers[lang]}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'so'
              ? 'Liiska saraakiisha booliska iyo waaxaha ay ka howlgalaan.'
              : 'Active Puntland Police officers and assigned stations.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-navy-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
        >
          <Plus className="w-4 h-4 text-gold-400" />
          <span>{t.addRecord}</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
          {error}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Badge #</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Magaca Sarkaalka' : 'Officer Name'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Darajada' : 'Rank'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Saldhigga & Waaxda' : 'Station & Unit'}</th>
                <th className="py-3 px-4">{lang === 'so' ? 'Xaaladda' : 'Status'}</th>
                {user.can_delete_records && <th className="py-3 px-4 text-right">Hawl</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono text-xs font-semibold text-navy-800 tabular-nums">
                    {o.badge_number}
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-900">{o.full_name}</td>
                  <td className="py-3 px-4 text-xs text-slate-700">{o.rank}</td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    {o.station_name} · {o.department}
                  </td>
                  <td className="py-3 px-4 text-xs font-medium text-navy-900">{o.status}</td>
                  {user.can_delete_records && (
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={async () => {
                          await apiFetch(`/api/officers/${o.id}`, {method: 'DELETE'}, token);
                          loadItems();
                        }}
                        className="p-1.5 rounded-md border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-navy-900">
                {lang === 'so' ? 'Diiwaangeli Sarkaal' : 'Register Officer'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-3.5">
              <input
                required
                placeholder="Lambarka Aqoonsiga (e.g. PL-1402)"
                value={form.badge_number}
                onChange={(e) => setForm({...form, badge_number: e.target.value})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
              <input
                required
                placeholder="Magaca Buuxa"
                value={form.full_name}
                onChange={(e) => setForm({...form, full_name: e.target.value})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
              <input
                required
                placeholder="Darajada"
                value={form.rank}
                onChange={(e) => setForm({...form, rank: e.target.value})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
              <input
                required
                placeholder="Saldhigga"
                value={form.station_name}
                onChange={(e) => setForm({...form, station_name: e.target.value})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
              <input
                required
                placeholder="Waaxda"
                value={form.department}
                onChange={(e) => setForm({...form, department: e.target.value})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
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

export function StationsView({token, lang}: ModuleBaseProps) {
  const t = UI_TEXT[lang];
  const [items, setItems] = useState<StationRecord[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    name: '',
    region: '',
    commander: '',
    phone: '+252 90 ',
    officer_count: 45,
  });

  async function loadItems() {
    const res = await apiFetch<{items: StationRecord[]}>('/api/stations', {}, token);
    setItems(res.items);
  }
  useEffect(() => {
    loadItems().catch(() => {});
  }, [token]);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    await apiFetch('/api/stations', {method: 'POST', body: JSON.stringify(form)}, token);
    setModalOpen(false);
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
              ? 'Saldhigyada gobollada Puntland iyo taliyayaasha hoggaaminaya.'
              : 'Regional Puntland Police stations and station commanders.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-navy-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
        >
          <Plus className="w-4 h-4 text-gold-400" />
          <span>{t.addRecord}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {items.map((st) => (
          <div key={st.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-semibold text-gold-600 tabular-nums">
                {st.code}
              </span>
              <span className="text-xs text-slate-500">{st.region}</span>
            </div>
            <h3 className="font-display font-bold text-navy-900 text-base">{st.name}</h3>
            <div className="text-xs text-slate-600 space-y-1">
              <p>
                {lang === 'so' ? 'Taliyaha' : 'Commander'}:{' '}
                <span className="font-semibold text-slate-800">{st.commander}</span>
              </p>
              <p className="font-mono tabular-nums">{st.phone}</p>
            </div>
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
              <span className="text-slate-500">
                {lang === 'so' ? 'Tirada Saraakiisha' : 'Officers'}
              </span>
              <span className="font-mono font-bold text-navy-900 tabular-nums">
                {st.officer_count}
              </span>
            </div>
          </div>
        ))}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-navy-950/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-navy-900">
                {lang === 'so' ? 'Ku Dar Saldhig Cusub' : 'Add Police Station'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-3.5">
              <input
                required
                placeholder="Magaca Saldhigga"
                value={form.name}
                onChange={(e) => setForm({...form, name: e.target.value})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
              <input
                required
                placeholder="Gobolka (e.g. Nugaal, Bari, Mudug)"
                value={form.region}
                onChange={(e) => setForm({...form, region: e.target.value})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
              <input
                required
                placeholder="Magaca Taliyaha"
                value={form.commander}
                onChange={(e) => setForm({...form, commander: e.target.value})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
              <input
                placeholder="Telefoonka"
                value={form.phone}
                onChange={(e) => setForm({...form, phone: e.target.value})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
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
// OFFICIAL REPORTS & PRINT CENTER (DYNAMICALLY USES ACTIVE LOGO)
// ============================================================================
export function ReportsView({token, user, lang, branding}: ModuleBaseProps) {
  const t = UI_TEXT[lang];
  const [report, setReport] = useState<{
    generatedAt: string;
    generatedBy: string;
    criminals: CriminalRecord[];
    cases: CaseRecord[];
    evidence: EvidenceRecord[];
    stations: StationRecord[];
  } | null>(null);

  useEffect(() => {
    apiFetch<typeof report>('/api/reports/summary', {}, token)
      .then(setReport)
      .catch(() => {});
  }, [token]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="font-display text-xl font-bold text-navy-900">
            {MODULE_LABELS.reports[lang]}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'so'
              ? 'Soo saarista warbixinnada rasmiga ah iyo dukumeentiyada daabacan ee wata astaanta hadda shaqaysa.'
              : 'Generate printable documents and official PDFs stamped with the active Puntland Police emblem.'}
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>{t.printDoc}</span>
          </button>
          {report && (
            <button
              type="button"
              onClick={() =>
                exportOfficialTablePdf({
                  branding,
                  title: lang === 'so' ? 'Warbixinta Guud ee Taliska Booliska Puntland' : 'Executive Police Operations Report',
                  subtitle: `${lang === 'so' ? 'Dambiilayaal' : 'Criminals'}: ${report.criminals.length} · ${lang === 'so' ? 'Kiisas' : 'Cases'}: ${report.cases.length} · ${lang === 'so' ? 'Caddaymo' : 'Evidence'}: ${report.evidence.length}`,
                  generatedBy: user.full_name,
                  columns: ['Nooca', 'Lambar', 'Faahfaahin', 'Saldhigga', 'Xaaladda'],
                  rows: [
                    ...report.criminals.slice(0, 8).map((c) => [
                      'Eedaysane',
                      c.record_number,
                      c.full_name,
                      c.station_name,
                      c.status,
                    ]),
                    ...report.cases.slice(0, 8).map((cs) => [
                      'Kiis',
                      cs.case_number,
                      cs.title,
                      cs.station_name,
                      cs.status,
                    ]),
                  ],
                  filename: 'PPCMS-Official-Summary-Report.pdf',
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-navy-900 hover:bg-navy-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <FileDown className="w-4 h-4 text-gold-400" />
              <span>{t.exportPdf}</span>
            </button>
          )}
        </div>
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
              {lang === 'so' ? 'Warbixin Rasmi ah' : 'Official Report'}
            </p>
            <p className="font-mono tabular-nums">
              {new Date().toLocaleDateString()}
            </p>
            <p>{user.full_name}</p>
          </div>
        </div>

        {report ? (
          <div className="space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs text-slate-500">{lang === 'so' ? 'Dambiilayaal' : 'Criminals'}</p>
                <p className="font-display text-2xl font-bold text-navy-900 tabular-nums mt-1">
                  {report.criminals.length}
                </p>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs text-slate-500">{lang === 'so' ? 'Kiisas' : 'Cases'}</p>
                <p className="font-display text-2xl font-bold text-navy-900 tabular-nums mt-1">
                  {report.cases.length}
                </p>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs text-slate-500">{lang === 'so' ? 'Caddaymo' : 'Evidence'}</p>
                <p className="font-display text-2xl font-bold text-navy-900 tabular-nums mt-1">
                  {report.evidence.length}
                </p>
              </div>
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="text-xs text-slate-500">{lang === 'so' ? 'Saldhigyo' : 'Stations'}</p>
                <p className="font-display text-2xl font-bold text-navy-900 tabular-nums mt-1">
                  {report.stations.length}
                </p>
              </div>
            </div>

            {report.cases.length > 0 && (
              <div>
                <h3 className="font-display font-bold text-navy-900 text-sm mb-3">
                  {lang === 'so' ? 'Soo Koobidda Kiisaska' : 'Active Cases Summary'}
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
