import React, { useState } from 'react';
import {
  Sparkles,
  CalendarClock,
  Zap,
  BarChart3,
  Flame,
  Globe,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { useLanguage } from '../i18n/translations';
import { apiFetch, setStoredToken } from '../utils/api';

export default function AuthScreen({ onAuthenticated }) {
  const { lang, toggleLang, t } = useLanguage();
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleDemoLogin = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch('/auth/demo', { method: 'POST', body: JSON.stringify({}) });
      setStoredToken(res.token);
      onAuthenticated(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/auth/login' : '/auth/register';
      const body = mode === 'login' ? { email, password } : { name, email, password };
      const res = await apiFetch(endpoint, { method: 'POST', body: JSON.stringify(body) });
      setStoredToken(res.token);
      onAuthenticated(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col relative overflow-hidden">
      {/* Ambient background glow */}
      <div className="pointer-events-none absolute -top-40 -left-40 w-[520px] h-[520px] rounded-full bg-indigo-600/20 blur-[130px]" />
      <div className="pointer-events-none absolute bottom-0 right-0 w-[480px] h-[480px] rounded-full bg-cyan-500/15 blur-[130px]" />

      {/* Header */}
      <header className="relative z-10 max-w-6xl w-full mx-auto px-6 py-5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-indigo-500/25">
            <CalendarClock className="w-5 h-5 text-slate-950 stroke-[2.5]" />
          </div>
          <div>
            <span className="text-lg font-bold tracking-tight text-white">{t.appName}</span>
            <p className="text-xs text-slate-400">{t.tagline}</p>
          </div>
        </div>

        <button
          onClick={toggleLang}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-900/90 border border-slate-800 hover:border-indigo-500/50 text-xs font-semibold text-slate-200 transition cursor-pointer"
        >
          <Globe className="w-3.5 h-3.5 text-indigo-400" />
          <span>{lang === 'en' ? 'EN • Bahasa Melayu' : 'BM • English'}</span>
        </button>
      </header>

      {/* Main Split Content */}
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-6 py-8 grid lg:grid-cols-12 gap-10 items-center">
        {/* Left Pitch */}
        <div className="lg:col-span-7 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 text-xs font-medium">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t.auth.heroBadge}</span>
          </div>

          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.12] bg-gradient-to-r from-white via-slate-100 to-indigo-300 bg-clip-text text-transparent">
            {t.auth.heroTitle}
          </h1>

          <p className="text-slate-400 text-base sm:text-lg leading-relaxed max-w-xl">
            {t.auth.heroDesc}
          </p>

          {/* 1-Click Recruiter Demo Card */}
          <div className="p-5 rounded-2xl bg-gradient-to-r from-indigo-600/20 via-indigo-500/10 to-cyan-500/15 border border-indigo-500/40 shadow-xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-white">
                  <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
                  <span>{t.auth.demoBtn}</span>
                </div>
                <p className="text-xs text-slate-300 mt-1">{t.auth.demoSub}</p>
              </div>
              <button
                onClick={handleDemoLogin}
                disabled={loading}
                className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-semibold text-sm shadow-lg shadow-indigo-500/30 transition cursor-pointer disabled:opacity-50"
              >
                <span>{lang === 'en' ? 'Enter Demo' : 'Cuba Demo'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Architectural Highlights Grid */}
          <div className="grid sm:grid-cols-3 gap-3 pt-2">
            <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800/80">
              <Zap className="w-4 h-4 text-indigo-400 mb-1.5" />
              <div className="text-xs font-semibold text-slate-200">O(n log n) Auto-Scheduler</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Sweep-line conflict check + Chronotype matching</div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800/80">
              <Flame className="w-4 h-4 text-emerald-400 mb-1.5" />
              <div className="text-xs font-semibold text-slate-200">84-Day Habit Heatmap</div>
              <div className="text-[11px] text-slate-400 mt-0.5">GitHub-style streak & consistency visualiser</div>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-900/70 border border-slate-800/80">
              <BarChart3 className="w-4 h-4 text-cyan-400 mb-1.5" />
              <div className="text-xs font-semibold text-slate-200">Pomodoro Calibration</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Estimated vs Actual drift analytics & Burnout Guard</div>
            </div>
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-5">
          <div className="p-6 sm:p-8 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-2xl backdrop-blur">
            <div className="flex rounded-xl bg-slate-950 p-1 border border-slate-800 mb-6">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  mode === 'login'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.auth.signIn}
              </button>
              <button
                type="button"
                onClick={() => setMode('register')}
                className={`flex-1 py-2 text-xs font-semibold rounded-lg transition cursor-pointer ${
                  mode === 'register'
                    ? 'bg-indigo-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.auth.register}
              </button>
            </div>

            {error && (
              <div className="mb-4 p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">
                    {t.auth.name}
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Farha"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-indigo-500 focus:outline-none text-sm text-white"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.auth.email}
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="demo@flowday.dev"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-indigo-500 focus:outline-none text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t.auth.password}
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 focus:border-indigo-500 focus:outline-none text-sm text-white"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-white text-slate-950 font-semibold text-sm transition cursor-pointer disabled:opacity-50"
              >
                {mode === 'login' ? t.auth.submitLogin : t.auth.submitRegister}
              </button>
            </form>

            <div className="mt-5 pt-4 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                JWT Auth + SQLite WAL
              </span>
              <span className="font-mono">demo@flowday.dev / demo1234</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
