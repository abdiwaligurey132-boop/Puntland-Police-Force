import {useCallback, useEffect, useState} from 'react';
import {
  Building2,
  FileText,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageCheck,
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
import {ForcePasswordChangePage, LoginPage} from './components/LoginPage.tsx';
import {
  CasesView,
  CriminalsView,
  DashboardView,
  EvidenceView,
  OfficersView,
  ProfileView,
  ReportsView,
  StationsView,
} from './components/OperationalModules.tsx';
import {AdminSettingsPanel} from './components/AdminSettingsPanel.tsx';

type ViewMode = AppModule | 'admin_settings' | 'profile';

const DEFAULT_BRANDING: PublicBranding = {
  systemName: 'Puntland Police Criminal Management System',
  systemShortName: 'PPCMS',
  organizationName: 'Ciidanka Booliska Dowladda Puntland',
  contactPhone: '+252 90 779 0000',
  contactEmail: 'info@police.pl.so',
  contactAddress: 'Taliska Guud ee Booliska, Garoowe, Puntland',
  defaultLanguage: 'so',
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
    setActiveView('dashboard');
    setRoute('landing');
  }

  // Public Landing Page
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

  // Mandatory Password Change Immediately After First Login / Admin Password Reset
  if (user.must_change_password) {
    return (
      <ForcePasswordChangePage
        branding={branding}
        lang={lang}
        token={token}
        user={user}
        onPasswordChanged={() =>
          setUser((prev) => (prev ? {...prev, must_change_password: false} : prev))
        }
        onLogout={handleLogout}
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
    reports: FileText,
  };

  const navItems: Array<{id: ViewMode; label: string; icon: typeof LayoutDashboard}> = [];
  for (const mod of user.permissions) {
    navItems.push({
      id: mod,
      label: MODULE_LABELS[mod][lang],
      icon: moduleIcons[mod],
    });
  }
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
        : MODULE_LABELS[activeView][lang];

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
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-xs font-semibold transition-colors text-left cursor-pointer ${
                  active
                    ? 'bg-navy-800 text-gold-400 border border-gold-500/30'
                    : 'text-slate-300 hover:bg-navy-900 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <div className="text-xs">
            <p className="font-semibold text-white truncate">{user.full_name}</p>
            <p className="text-slate-400 truncate mt-0.5">
              {isSuperAdmin ? t.superAdminRole : t.ordinaryUserRole}
            </p>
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

          <div className="flex items-center gap-3 shrink-0">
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
            <DashboardView token={token} user={user} lang={lang} branding={branding} />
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
          {activeView === 'reports' && (
            <ReportsView token={token} user={user} lang={lang} branding={branding} />
          )}
          {activeView === 'profile' && (
            <ProfileView token={token} user={user} lang={lang} branding={branding} />
          )}
          {activeView === 'admin_settings' && isSuperAdmin && (
            <AdminSettingsPanel
              token={token}
              lang={lang}
              branding={branding}
              onBrandingUpdated={loadBranding}
            />
          )}
        </main>
      </div>
    </div>
  );
}
