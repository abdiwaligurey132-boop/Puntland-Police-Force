import {useState, type FormEvent} from 'react';
import {AlertCircle, ArrowLeft, Eye, EyeOff, KeyRound, Lock, ShieldCheck} from 'lucide-react';
import {apiFetch, type AuthUser, type Language, type PublicBranding} from '../types.ts';
import {UI_TEXT} from '../i18n.ts';
import {DynamicLogo} from './DynamicLogo.tsx';

interface LoginPageProps {
  branding: PublicBranding;
  lang: Language;
  onBackHome: () => void;
  onLoginSuccess: (token: string, user: AuthUser) => void;
}

export function LoginPage({branding, lang, onBackHome, onLoginSuccess}: LoginPageProps) {
  const t = UI_TEXT[lang];
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!username.trim() || !password) {
      setError(
        lang === 'so'
          ? 'Fadlan geli magaca isticmaalaha iyo ereyga sirta ah.'
          : 'Please enter your username and password.'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{token: string; user: AuthUser}>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({username: username.trim(), password}),
      });
      onLoginSuccess(res.token, res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gelitaanku wuu fashilmay.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-navy-950 flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-7xl w-full mx-auto flex items-center justify-between">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-300 hover:text-gold-400 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t.backHome}</span>
        </button>
        <span className="text-xs text-slate-400 font-mono">
          {branding.systemShortName} · {branding.organizationName}
        </span>
      </div>

      <div className="max-w-md w-full mx-auto my-8 bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        <div className="bg-navy-900 px-8 py-7 text-center border-b border-gold-500/30">
          <div className="flex justify-center mb-4">
            <DynamicLogo
              logo={branding.activeLogo}
              alt={branding.organizationName}
              sizeClass="h-20 w-20"
              roundedClass="rounded-xl"
            />
          </div>
          <h1 className="font-display text-xl font-bold text-white">{t.loginTitle}</h1>
          <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{t.loginSubtitle}</p>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-5">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="ppcms-username" className="block text-sm font-semibold text-navy-900 mb-1.5">
              {t.username}
            </label>
            <input
              id="ppcms-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={lang === 'so' ? 'Geli magaca isticmaalaha' : 'Enter username'}
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-navy-700 focus:border-navy-700"
            />
          </div>

          <div>
            <label htmlFor="ppcms-password" className="block text-sm font-semibold text-navy-900 mb-1.5">
              {t.password}
            </label>
            <div className="relative">
              <input
                id="ppcms-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 pr-11 rounded-lg border border-slate-300 text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-navy-700 focus:border-navy-700"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-navy-900 cursor-pointer"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white font-semibold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
          >
            <Lock className="w-4 h-4 text-gold-400" />
            <span>{loading ? t.signingIn : t.signInBtn}</span>
          </button>

          <p className="text-xs text-center text-slate-500 pt-1">
            {lang === 'so'
              ? 'Diiwaangelinta akoonnada cusub waxaa maamula Maamulaha Sare oo keliya.'
              : 'Account creation is restricted to the Super Administrator.'}
          </p>
        </form>
      </div>

      <div className="text-center text-xs text-slate-400">
        {branding.systemName} · {branding.contactAddress}
      </div>
    </div>
  );
}

interface ForcePasswordChangeModalProps {
  branding: PublicBranding;
  lang: Language;
  token: string;
  user: AuthUser;
  onPasswordChanged: (updatedUser?: AuthUser) => void;
  onLogout: () => void;
}

export function ForcePasswordChangePage({
  branding,
  lang,
  token,
  user,
  onPasswordChanged,
  onLogout,
}: ForcePasswordChangeModalProps) {
  const t = UI_TEXT[lang];
  const isSuperAdminSetup = user.role === 'SUPER_ADMIN';
  const [newUsername, setNewUsername] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (isSuperAdminSetup && !newUsername.trim()) {
      setError(
        lang === 'so'
          ? 'Fadlan geli magac isticmaale oo cusub.'
          : 'Please enter a new username.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(
        lang === 'so'
          ? 'Labada erey sir ah ee cusub isma laha.'
          : 'New passwords do not match.'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{ok: boolean; user?: AuthUser}>(
        '/api/auth/change-password',
        {
          method: 'POST',
          body: JSON.stringify({
            currentPassword,
            newPassword,
            ...(isSuperAdminSetup ? {newUsername: newUsername.trim()} : {}),
          }),
        },
        token
      );
      onPasswordChanged(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Beddelka xogta gelitaanka wuu fashilmay.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-navy-950 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden">
        <div className="bg-navy-900 px-8 py-6 text-white border-b border-gold-500/30 flex items-center gap-4">
          <DynamicLogo
            logo={branding.activeLogo}
            alt={branding.organizationName}
            sizeClass="h-14 w-14"
            roundedClass="rounded-lg"
          />
          <div>
            <h1 className="font-display text-lg font-bold">
              {isSuperAdminSetup ? t.forceSuperAdminTitle : t.forcePasswordTitle}
            </h1>
            <p className="text-xs text-gold-400 mt-0.5">{user.full_name}</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-8 space-y-4">
          <p className="text-sm text-slate-600 leading-relaxed">
            {isSuperAdminSetup ? t.forceSuperAdminDesc : t.forcePasswordDesc}
          </p>

          {error && (
            <div className="flex items-start gap-2.5 p-3 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          {isSuperAdminSetup && (
            <div>
              <label className="block text-sm font-semibold text-navy-900 mb-1">
                {t.newUsername} *
              </label>
              <input
                type="text"
                autoComplete="username"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                required
                placeholder={lang === 'so' ? 'Geli magac isticmaale cusub' : 'Enter new admin username'}
                className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
              />
              <p className="text-xs text-slate-500 mt-1">
                {lang === 'so'
                  ? '3–40 xaraf (xarfo, tirooyin, ., _, -). Waa inuu ka duwanaadaa kii ku meel gaarka ahaa.'
                  : '3–40 characters (letters, numbers, ., _, -). Must replace the initial default username.'}
              </p>
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-navy-900 mb-1">
              {t.currentPassword} *
            </label>
            <input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-navy-900 mb-1">
              {t.newPassword} *
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
            />
            <p className="text-xs text-slate-500 mt-1">
              {lang === 'so'
                ? 'Ugu yaraan 8 xaraf oo leh xaraf weyn, xaraf yar, iyo tiro.'
                : 'At least 8 characters with uppercase, lowercase, and a number.'}
            </p>
          </div>

          <div>
            <label className="block text-sm font-semibold text-navy-900 mb-1">
              {t.confirmPassword} *
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 text-sm"
            />
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={loading}
              className="flex-1 py-2.5 px-4 bg-navy-900 hover:bg-navy-800 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 cursor-pointer"
            >
              <KeyRound className="w-4 h-4 text-gold-400" />
              <span>
                {loading
                  ? '...'
                  : isSuperAdminSetup
                    ? t.saveNewCredentials
                    : t.saveNewPassword}
              </span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="py-2.5 px-4 border border-slate-300 text-slate-700 hover:bg-slate-100 text-sm font-medium rounded-lg cursor-pointer"
            >
              {t.logout}
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100">
            <ShieldCheck className="w-4 h-4 text-navy-700 shrink-0" />
            <span>
              {lang === 'so'
                ? 'Ereyada sirta waxaa lagu xafidaa hab sir-qarinta (scrypt) waana joogto.'
                : 'Credentials are permanently hashed with scrypt and stored securely in the database.'}
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}
