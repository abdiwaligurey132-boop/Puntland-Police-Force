import {useEffect, useState} from 'react';
import {
  Activity,
  ArrowRight,
  Building2,
  FolderOpen,
  MessageSquareShare,
  Shield,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {
  apiFetch,
  type AppModule,
  type AuditLogRecord,
  type AuthUser,
  type CaseRecord,
  type CriminalRecord,
  type Language,
  type PublicBranding,
  type StationRecord,
} from '../types.ts';
import {UI_TEXT} from '../i18n.ts';
import {DynamicLogo} from './DynamicLogo.tsx';
import {AuthorizedPhoto} from './AuthorizedMedia.tsx';

interface ChartPoint {
  label: string;
  value: number;
}

interface DashboardSummaryResponse {
  counts: {
    criminals: number | null;
    wanted: number | null;
    openCases: number | null;
    closedCases: number | null;
    pendingCases: number | null;
    totalCases: number | null;
    evidence: number | null;
    officers: number | null;
    stations: number | null;
    totalUsers: number | null;
    activeUsers: number | null;
    pendingComms: number | null;
    totalComms: number | null;
  };
  charts: {
    casesByRegion: ChartPoint[];
    casesByMonth: ChartPoint[];
    criminalsByCategory: ChartPoint[];
    officersByStation: ChartPoint[];
    communicationStats: ChartPoint[];
  };
  recentCases: CaseRecord[];
  recentCriminals: CriminalRecord[];
  stations: StationRecord[];
  recentActivities: AuditLogRecord[];
}

interface DashboardAnalyticsViewProps {
  token: string;
  user: AuthUser;
  lang: Language;
  branding: PublicBranding;
  onNavigate?: (module: AppModule) => void;
}

function HorizontalBarChart({
  title,
  subtitle,
  points,
  barClass = 'bg-navy-800',
  emptyText,
}: {
  title: string;
  subtitle: string;
  points: ChartPoint[];
  barClass?: string;
  emptyText: string;
}) {
  const maxVal = Math.max(1, ...points.map((p) => p.value));
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
      <div className="mb-4">
        <h3 className="font-display font-bold text-navy-900 text-sm">{title}</h3>
        <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
      </div>
      {points.length === 0 ? (
        <div className="flex-1 flex items-center justify-center py-8 text-xs text-slate-400">
          {emptyText}
        </div>
      ) : (
        <div className="space-y-3 flex-1">
          {points.map((pt) => {
            const pct = Math.max(6, Math.round((pt.value / maxVal) * 100));
            return (
              <div key={pt.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="text-slate-700 font-medium truncate">{pt.label}</span>
                  <span className="font-mono font-bold text-navy-900 tabular-nums shrink-0">
                    {pt.value}
                  </span>
                </div>
                <div className="h-2 w-full bg-slate-100 rounded-sm overflow-hidden">
                  <div className={`h-full ${barClass} rounded-sm transition-all`} style={{width: `${pct}%`}} />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function VerticalMonthBarChart({
  title,
  subtitle,
  points,
  emptyText,
}: {
  title: string;
  subtitle: string;
  points: ChartPoint[];
  emptyText: string;
}) {
  const maxVal = Math.max(1, ...points.map((p) => p.value));
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col">
      <div className="mb-4">
        <h3 className="font-display font-bold text-navy-900 text-sm">{title}</h3>
        <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>
      </div>
      {points.length === 0 ? (
        <div className="flex-1 flex items-center justify-center py-8 text-xs text-slate-400">
          {emptyText}
        </div>
      ) : (
        <div className="flex-1 flex items-end gap-3 pt-4 pb-1 min-h-[170px] border-b border-slate-200">
          {points.map((pt) => {
            const heightPct = Math.max(12, Math.round((pt.value / maxVal) * 100));
            return (
              <div key={pt.label} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                <span className="font-mono text-xs font-bold text-navy-900 tabular-nums">{pt.value}</span>
                <div className="w-full max-w-[38px] h-28 bg-slate-100 rounded-t-sm flex items-end overflow-hidden">
                  <div
                    className="w-full bg-gold-500 rounded-t-sm transition-all"
                    style={{height: `${heightPct}%`}}
                  />
                </div>
                <span className="font-mono text-[10px] text-slate-500 truncate max-w-full tabular-nums">
                  {pt.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function DashboardAnalyticsView({
  token,
  user,
  lang,
  branding,
  onNavigate,
}: DashboardAnalyticsViewProps) {
  const [data, setData] = useState<DashboardSummaryResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiFetch<DashboardSummaryResponse>('/api/dashboard/summary', {}, token)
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

  const isSuper = user.role === 'SUPER_ADMIN';
  const counts = data?.counts;

  const kpiCards = [
    {
      key: 'stations',
      label: lang === 'so' ? 'Wadarta Saldhigyada' : 'Total Police Stations',
      value: counts?.stations,
      sub: lang === 'so' ? 'Saldhigyada diiwaangashan' : 'Registered active commands',
      icon: Building2,
      module: 'stations' as AppModule,
    },
    {
      key: 'officers',
      label: lang === 'so' ? 'Saraakiisha Diiwaangashan' : 'Registered Officers',
      value: counts?.officers,
      sub: lang === 'so' ? 'Ciidanka shaqada ku jira' : 'Active roster',
      icon: Users,
      module: 'officers' as AppModule,
    },
    {
      key: 'criminals',
      label: lang === 'so' ? 'Dambiilayaasha Diiwaangashan' : 'Registered Criminals',
      value: counts?.criminals,
      sub:
        counts?.wanted !== null && counts?.wanted !== undefined
          ? `${counts.wanted} ${lang === 'so' ? 'La Raadinayo' : 'Wanted'}`
          : '',
      icon: ShieldAlert,
      module: 'criminals' as AppModule,
    },
    {
      key: 'totalCases',
      label: lang === 'so' ? 'Wadarta Kiisaska' : 'Total Cases',
      value: counts?.totalCases,
      sub:
        counts?.openCases !== null && counts?.openCases !== undefined
          ? `${counts.openCases} ${lang === 'so' ? 'Furan' : 'Active'} · ${counts.closedCases ?? 0} ${
              lang === 'so' ? 'Xiran' : 'Closed'
            }`
          : '',
      icon: FolderOpen,
      module: 'cases' as AppModule,
    },
    {
      key: 'pendingCases',
      label: lang === 'so' ? 'Kiisaska Sugaya' : 'Pending Cases',
      value: counts?.pendingCases,
      sub:
        counts?.evidence !== null && counts?.evidence !== undefined
          ? `${counts.evidence} ${lang === 'so' ? 'Caddaymo' : 'Evidence Items'}`
          : '',
      icon: FolderOpen,
      module: 'cases' as AppModule,
    },
    {
      key: 'pendingComms',
      label: lang === 'so' ? 'Xiriirka Saldhigyada' : 'Inter-Station Requests',
      value: counts?.totalComms,
      sub:
        counts?.pendingComms !== null && counts?.pendingComms !== undefined
          ? `${counts.pendingComms} ${lang === 'so' ? 'Sugaya Jawaab' : 'Pending Action'}`
          : '',
      icon: MessageSquareShare,
      module: 'communications' as AppModule,
    },
    {
      key: 'totalUsers',
      label: lang === 'so' ? 'Isticmaalayaasha Nidaamka' : 'System Users',
      value: counts?.totalUsers,
      sub:
        counts?.activeUsers !== null && counts?.activeUsers !== undefined
          ? `${counts.activeUsers} ${lang === 'so' ? 'Firfircoon' : 'Active Accounts'}`
          : '',
      icon: Shield,
      module: undefined,
    },
  ].filter((c) => c.value !== null && c.value !== undefined);

  const emptyChartText = lang === 'so' ? 'Xog ku filan weli lama helin.' : 'No analytical data yet.';

  return (
    <div className="space-y-6">
      {/* Executive Official Header Banner */}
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
              {user.station} · {user.role_title || user.department} ·{' '}
              <span className="font-mono tabular-nums">{user.badge_number}</span>
            </p>
          </div>
        </div>
        <div className="text-left sm:text-right shrink-0">
          <p className="text-xs text-slate-300">
            {lang === 'so' ? 'Heerka Awoodda & Maamulka' : 'Command & Access Level'}
          </p>
          <p className="font-display font-bold text-gold-400 text-sm mt-0.5">
            {isSuper ? UI_TEXT[lang].superAdminRole : `${user.role_title || UI_TEXT[lang].ordinaryUserRole}`}
          </p>
          {!isSuper && (
            <p className="text-[11px] text-slate-400 mt-1">
              {lang === 'so'
                ? 'Xogta waxaa loo soo bandhigay hadba awoodda laguu oggolaaday'
                : 'Scoped to your assigned station & permissions'}
            </p>
          )}
        </div>
      </div>

      {/* KPI Metrics Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.key}
                className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-500">{card.label}</p>
                  <Icon className="w-4 h-4 text-navy-700 shrink-0" />
                </div>
                <p className="font-display text-3xl font-bold text-navy-900 mt-2 tabular-nums">
                  {card.value}
                </p>
                <div className="flex items-center justify-between gap-2 mt-2">
                  <p className="text-xs text-slate-500 truncate">{card.sub}</p>
                  {card.module && onNavigate && (
                    <button
                      type="button"
                      onClick={() => onNavigate(card.module!)}
                      className="text-xs font-semibold text-navy-700 hover:text-navy-900 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <span>{lang === 'so' ? 'Fur' : 'Open'}</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 5 Data Visualization Charts */}
      {!loading && data?.charts && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {(counts?.totalCases !== null || isSuper) && (
            <HorizontalBarChart
              title={lang === 'so' ? 'Kiisaska Gobollada Puntland' : 'Cases by Region'}
              subtitle={lang === 'so' ? 'Qaybsiga kiisaska ee gobollada' : 'Regional case distribution'}
              points={data.charts.casesByRegion}
              barClass="bg-navy-800"
              emptyText={emptyChartText}
            />
          )}

          {(counts?.totalCases !== null || isSuper) && (
            <VerticalMonthBarChart
              title={lang === 'so' ? 'Kiisaska Bilaha (Monthly)' : 'Cases by Month'}
              subtitle={lang === 'so' ? 'Isbeddelka tirada kiisaska bil walba' : 'Monthly case volume trend'}
              points={data.charts.casesByMonth}
              emptyText={emptyChartText}
            />
          )}

          {(counts?.criminals !== null || isSuper) && (
            <HorizontalBarChart
              title={lang === 'so' ? 'Noocyada Dambiyada Diiwaangashan' : 'Criminals by Category'}
              subtitle={lang === 'so' ? 'Qaybaha dambiyada ugu badan' : 'Top registered offense categories'}
              points={data.charts.criminalsByCategory}
              barClass="bg-amber-600"
              emptyText={emptyChartText}
            />
          )}

          {(counts?.officers !== null || counts?.stations !== null || isSuper) && (
            <HorizontalBarChart
              title={lang === 'so' ? 'Saraakiisha Saldhigyada' : 'Officers by Station'}
              subtitle={lang === 'so' ? 'Tirada ciidanka ee xarumaha' : 'Officer staffing across stations'}
              points={data.charts.officersByStation}
              barClass="bg-emerald-700"
              emptyText={emptyChartText}
            />
          )}

          {(counts?.totalComms !== null || isSuper) && (
            <HorizontalBarChart
              title={lang === 'so' ? 'Xaaladda Xiriirka Saldhigyada' : 'Inter-Station Comms Stats'}
              subtitle={lang === 'so' ? 'Codsiyada iyo jawaabaha rasmiga ah' : 'Status breakdown of requests'}
              points={data.charts.communicationStats}
              barClass="bg-navy-600"
              emptyText={emptyChartText}
            />
          )}
        </div>
      )}

      {/* Recent Cases, Criminals & System Activities */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {data?.recentCases && data.recentCases.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-navy-900 text-sm">
                {lang === 'so' ? 'Kiisaskii Ugu Dambeeyay' : 'Recent Cases'}
              </h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {data.recentCases.length}
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {data.recentCases.map((c) => (
                <div key={c.id} className="px-5 py-3 hover:bg-slate-50 transition-colors">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-navy-700 tabular-nums">
                      {c.case_number}
                    </span>
                    <span className="text-xs text-slate-500">
                      {c.priority} · {c.status}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900 mt-1 truncate">{c.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {c.station_name} · {c.lead_officer}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {data?.recentCriminals && data.recentCriminals.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display font-bold text-navy-900 text-sm">
                {lang === 'so' ? 'Dambiilayaasha Cusub' : 'Recent Criminal Profiles'}
              </h3>
              <span className="text-xs text-slate-500 font-mono tabular-nums">
                {data.recentCriminals.length}
              </span>
            </div>
            <div className="divide-y divide-slate-100">
              {data.recentCriminals.map((cr) => (
                <div key={cr.id} className="px-5 py-3 hover:bg-slate-50 transition-colors flex items-center gap-3">
                  <AuthorizedPhoto
                    src={cr.photo_path}
                    token={token}
                    alt={cr.full_name}
                    className="w-10 h-10 rounded-lg object-cover border border-slate-200 bg-slate-100 shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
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
                        {cr.risk_level} · {cr.status}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-900 mt-0.5 truncate">{cr.full_name}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {cr.offense_category} · {cr.station_name}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Recent Activities Feed */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <h3 className="font-display font-bold text-navy-900 text-sm inline-flex items-center gap-2">
              <Activity className="w-4 h-4 text-navy-700" />
              <span>{lang === 'so' ? 'Dhaqdhaqaaqa Ugu Dambeeyay' : 'Recent System Activities'}</span>
            </h3>
            <span className="text-xs text-slate-500 font-mono tabular-nums">
              {data?.recentActivities?.length ?? 0}
            </span>
          </div>
          {!data?.recentActivities || data.recentActivities.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-400">
              {lang === 'so' ? 'Weli dhaqdhaqaaq lama diiwaangelin.' : 'No recent activities logged.'}
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {data.recentActivities.map((act) => (
                <div key={act.id} className="px-5 py-3 hover:bg-slate-50 transition-colors">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-mono font-semibold text-navy-800">{act.action}</span>
                    <span className="text-slate-400 tabular-nums">
                      {new Date(act.created_at).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-xs text-slate-800 mt-1 line-clamp-2">{act.details}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                    {act.username} {act.station ? `· ${act.station}` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
