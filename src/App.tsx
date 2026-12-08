import {useCallback, useEffect, useState} from 'react';
import {
  Activity,
  Bell,
  Building2,
  FileText,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareShare,
  PackageCheck,
  Search,
  Settings,
  ShieldAlert,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import {
  apiFetch,
  type AppModule,
  type AuthUser,
  type Language,
  type PublicBranding,
} from './types.ts';
import {MODULE_LABELS, UI_TEXT} from './i18n.ts';
import {DynamicLogo} from './components/DynamicLogo.tsx';
import {LandingPage} from './components/LandingPage.tsx';
import {LoginPage} from './components/LoginPage.tsx';
import {
  CasesView,
  CriminalsView,
  EvidenceView,
  OfficersView,
  ProfileView,
  ReportsView,
  StationsView,
} from './components/OperationalModules.tsx';
import {DashboardAnalyticsView} from './components/DashboardAnalyticsView.tsx';
import {InterStationCommView} from './components/InterStationCommView.tsx';
import {
  AuditLogsView,
  GlobalSearchView,
  NotificationCenterView,
} from './components/NotificationsAndSearch.tsx';
import {AdminSettingsPanel} from './components/AdminSettingsPanel.tsx';

type ViewMode = AppModule | 'search' | 'notifications' | 'admin_settings' | 'profile';

const DEFAULT_BRANDING: PublicBranding = {
  systemName: 'Puntland Police Criminal Management System',
  systemShortName: 'PPCMS',
  organizationName: 'Ciidanka Booliska Dowladda Puntland',
  contactPhone: '+252 90 779 0000',
  contactEmail: 'info@police.pl.so',
  contactAddress: 'Taliska Guud ee Booliska, Garoowe, Puntland',
  defaultLanguage: 'so',
  primaryColor: '#0b1f3a',
  accentColor: '#c59b27',
  activeLogo: null,
  mainImage: null,
  slideshowEnabled: true,
  slideshowIntervalMs: 6000,
  slideshowImages: [],
  allHomepageImages: [],
};

export default function App() {
  const [branding, setBranding] = useState<PublicBranding>(DEFAULT_BRANDING);
  const [lang, setLang] = useState<Language>('so');
  const [langOverridden, setLangOverridden] = useState(false);

  const [route, setRoute] = useState<'landing' | 'login' | 'app'>('landing');
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [activeView, setActiveView] = useState<ViewMode>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const loadBranding = useCallback(async () => {
    try {
      const res = await apiFetch<PublicBranding>('/api/public/branding');
      setBranding(res);
      if (!langOverridden && (res.defaultLanguage === 'so' || res.defaultLanguage === 'en')) {
        setLang(res.defaultLanguage);
      }
      document.title = `${res.systemName} (${res.systemShortName})`;
    } catch {
      // Keep default branding if transient fetch issue occurs
    }
  }, [langOverridden]);

  useEffect(() => {
    loadBranding();
  }, [loadBranding]);

  // Apply dynamic primary & accent colors configured by Super Admin
  useEffect(() => {
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--color-navy-900', branding.primaryColor || '#0b1f3a');
    rootStyle.setProperty('--color-gold-500', branding.accentColor || '#c59b27');
  }, [branding.primaryColor, branding.accentColor]);

  // Poll unread notifications when signed in
  const refreshUnreadCount = useCallback(async () => {
    if (!token) {
      setUnreadNotifications(0);
      return;
    }
    try {
      const res = await apiFetch<{unreadCount: number}>('/api/notifications?limit=20', {}, token);
      setUnreadNotifications(res.unreadCount || 0);
    } catch {
      // ignore transient poll failures
    }
  }, [token]);

  useEffect(() => {
    if (!token) return;
    refreshUnreadCount();
    const timer = setInterval(refreshUnreadCount, 30000);
    return () => clearInterval(timer);
  }, [token, activeView, refreshUnreadCount]);

  function handleSelectLang(nextLang: Language) {
    setLangOverridden(true);
    setLang(nextLang);
  }

  function handleLoginSuccess(newToken: string, authedUser: AuthUser) {
    setToken(newToken);
    setUser(authedUser);
    const firstAllowed: ViewMode =
      authedUser.role === 'SUPER_ADMIN'
        ? 'dashboard'
        : authedUser.permissions[0] || 'profile';
    setActiveView(firstAllowed);
    setRoute('app');
  }

  async function handleLogout() {
    if (token) {
      await apiFetch('/api/auth/logout', {method: 'POST'}, token).catch(() => {});
    }
    setToken(null);
    setUser(null);
    setUnreadNotifications(0);
    setActiveView('dashboard');
    setRoute('landing');
  }

  // Public Landing Page & Login Route
  if (route === 'landing' || !token || !user) {
    if (route === 'login' && (!token || !user)) {
      return (
        <LoginPage
          branding={branding}
          lang={lang}
          onBackHome={() => setRoute('landing')}
          onLoginSuccess={handleLoginSuccess}
        />
      );
    }

    return (
      <LandingPage
        branding={branding}
        lang={lang}
        onChangeLang={handleSelectLang}
        onEnterSystem={() => setRoute('login')}
      />
    );
  }

  const t = UI_TEXT[lang];
  const isSuperAdmin = user.role === 'SUPER_ADMIN';

  const moduleIcons: Record<AppModule, typeof LayoutDashboard> = {
    dashboard: LayoutDashboard,
    criminals: ShieldAlert,
    cases: FolderOpen,
    evidence: PackageCheck,
    officers: Users,
    stations: Building2,
    communications: MessageSquareShare,
    reports: FileText,
    audit_logs: Activity,
  };

  const navItems: Array<{id: ViewMode; label: string; icon: typeof LayoutDashboard; badge?: number}> = [];
  for (const mod of user.permissions) {
    if (moduleIcons[mod]) {
      navItems.push({
        id: mod,
        label: MODULE_LABELS[mod][lang],
        icon: moduleIcons[mod],
      });
    }
  }
  navItems.push({
    id: 'search',
    label: t.globalSearch,
    icon: Search,
  });
  navItems.push({
    id: 'notifications',
    label: t.notificationsCenter,
    icon: Bell,
    badge: unreadNotifications > 0 ? unreadNotifications : undefined,
  });
  if (isSuperAdmin) {
    navItems.push({
      id: 'admin_settings',
      label: t.adminSettings,
      icon: Settings,
    });
  }
  navItems.push({
    id: 'profile',
    label: t.myProfile,
    icon: UserCircle2,
  });

  const activeLabel =
    activeView === 'admin_settings'
      ? t.adminSettings
      : activeView === 'profile'
        ? t.myProfile
        : activeView === 'search'
          ? t.globalSearch
          : activeView === 'notifications'
            ? t.notificationsCenter
            : MODULE_LABELS[activeView]?.[lang] || activeView;

  return (
    <div className="min-h-screen bg-slate-100 flex">
      {/* Desktop & Mobile Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-68 bg-navy-950 text-white flex flex-col border-r border-navy-800 transition-transform duration-200 lg:static lg:translate-x-0 no-print ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-5 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <DynamicLogo
              logo={branding.activeLogo}
              alt={branding.organizationName}
              sizeClass="h-11 w-11"
              roundedClass="rounded-lg"
            />
            <div className="min-w-0">
              <p className="font-display font-bold text-sm text-white truncate">
                {branding.systemShortName}
              </p>
              <p className="text-[11px] text-gold-400 truncate">
                {branding.organizationName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveView(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors text-left cursor-pointer ${
                  active
                    ? 'bg-navy-800 text-gold-400 border border-gold-500/30'
                    : 'text-slate-300 hover:bg-navy-900 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-gold-500 text-navy-950 rounded tabular-nums shrink-0">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="text-xs">
            <p className="font-semibold text-white truncate">{user.full_name}</p>
            <p className="text-slate-400 truncate mt-0.5">
              {isSuperAdmin ? t.superAdminRole : user.role_title || t.ordinaryUserRole}
            </p>
            {user.station && (
              <p className="text-[11px] text-gold-400/90 truncate mt-0.5">{user.station}</p>
            )}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-gold-400" />
            <span>{t.logout}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-navy-900 cursor-pointer"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm flex items-center gap-2 min-w-0">
              <span className="text-slate-400 hidden sm:inline">{branding.systemShortName}</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-display font-bold text-navy-900 truncate">{activeLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveView('search')}
              title={t.globalSearch}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                activeView === 'search'
                  ? 'border-navy-900 bg-navy-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              <span className="hidden md:inline">{t.globalSearch}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('notifications')}
              title={t.notificationsCenter}
              className={`relative inline-flex items-center justify-center p-2 rounded-lg border cursor-pointer ${
                activeView === 'notifications'
                  ? 'border-navy-900 bg-navy-900 text-white'
                  : 'border-slate-200 bg-white text-navy-900 hover:bg-slate-50'
              }`}
            >
              <Bell className="w-4 h-4" />
              {unreadNotifications > 0 && (
                <span className="ml-1.5 px-1.5 py-0.5 text-[10px] font-mono font-bold bg-gold-500 text-navy-950 rounded tabular-nums">
                  {unreadNotifications}
                </span>
              )}
            </button>

            <div className="inline-flex items-center bg-slate-100 rounded-lg p-0.5 border border-slate-200">
              <button
                type="button"
                onClick={() => handleSelectLang('so')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  lang === 'so' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                SO
              </button>
              <button
                type="button"
                onClick={() => handleSelectLang('en')}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md cursor-pointer ${
                  lang === 'en' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </header>

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto">
          {activeView === 'dashboard' && (
            <DashboardAnalyticsView
              token={token}
              user={user}
              lang={lang}
              branding={branding}
              onNavigate={(mod) => setActiveView(mod)}
            />
          )}
          {activeView === 'criminals' && (
            <CriminalsView token={token} user={user} lang={lang} branding={branding} />
          )}
          {activeView === 'cases' && (
            <CasesView token={token} user={user} lang={lang} branding={branding} />
          )}
          {activeView === 'evidence' && (
            <EvidenceView token={token} user={user} lang={lang} branding={branding} />
          )}
          {activeView === 'officers' && (
            <OfficersView token={token} user={user} lang={lang} branding={branding} />
          )}
          {activeView === 'stations' && (
            <StationsView token={token} user={user} lang={lang} branding={branding} />
          )}
          {activeView === 'communications' && (
            <InterStationCommView token={token} user={user} lang={lang} branding={branding} />
          )}
          {activeView === 'reports' && (
            <ReportsView token={token} user={user} lang={lang} branding={branding} />
          )}
          {activeView === 'audit_logs' && (
            <AuditLogsView token={token} user={user} lang={lang} branding={branding} />
          )}
          {activeView === 'search' && (
            <GlobalSearchView
              token={token}
              user={user}
              lang={lang}
              onNavigateModule={(mod) => setActiveView(mod)}
            />
          )}
          {activeView === 'notifications' && (
            <NotificationCenterView
              token={token}
              user={user}
              lang={lang}
              onNavigateModule={(mod) => setActiveView(mod)}
              onUnreadChange={(cnt) => setUnreadNotifications(cnt)}
            />
          )}
          {activeView === 'profile' && (
            <ProfileView token={token} user={user} lang={lang} branding={branding} />
          )}
          {activeView === 'admin_settings' && isSuperAdmin && (
            <AdminSettingsPanel
              token={token}
              lang={lang}
              branding={branding}
              currentUser={user}
              onUserUpdated={(updated) => setUser(updated)}
              onBrandingUpdated={loadBranding}
            />
          )}
        </main>
      </div>
    </div>
  );
}
