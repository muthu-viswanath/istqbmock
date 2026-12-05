import { useState } from 'react';
import {
  Clock,
  CheckCircle2,
  ShieldCheck,
  GraduationCap,
  Lock,
  User as UserIcon,
  Sparkles,
  Target,
  BookOpen,
  TrendingUp,
} from 'lucide-react';
import { apiFetch } from '../api';
import type { AuthConfig, User } from '../types';

interface LoginPageProps {
  authConfig: AuthConfig;
  onLoginSuccess: (user: User) => void;
  oauthError?: string | null;
}

const CTFL_CHAPTERS = [
  { num: '01', name: 'Fundamentals of Testing' },
  { num: '02', name: 'Testing Throughout the SDLC' },
  { num: '03', name: 'Static Testing' },
  { num: '04', name: 'Test Analysis & Design' },
  { num: '05', name: 'Managing Test Activities' },
  { num: '06', name: 'Test Tools' },
];

export function LoginPage({ authConfig, onLoginSuccess, oauthError }: LoginPageProps) {
  const [tab, setTab] = useState<'student' | 'admin'>('student');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(oauthError || null);

  const handleGoogleLogin = () => {
    window.location.href = '/api/auth/google';
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const data = await apiFetch<{ user: User }>('/api/auth/admin-login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      onLoginSuccess(data.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid credentials');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-slate-50 flex flex-col lg:flex-row">
      {/* Left Hero Showcase */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#00284B] via-[#003764] to-[#001E3A] text-white lg:w-[56%] xl:w-[58%] flex flex-col justify-between p-6 sm:p-8 lg:p-10 xl:p-12">
        {/* Subtle decorative background */}
        <div
          className="pointer-events-none absolute -right-28 -top-28 h-96 w-96 rounded-full bg-[#C10230]/25 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute -left-24 bottom-0 h-80 w-80 rounded-full bg-sky-400/10 blur-3xl"
          aria-hidden="true"
        />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.04]"
          style={{
            backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)',
            backgroundSize: '28px 28px',
          }}
          aria-hidden="true"
        />

        {/* Top Bar */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-3 rounded-2xl bg-white px-4 py-2 shadow-lg">
            <img src="/istqb-logo.svg" alt="ISTQB Official Logo" className="h-8 w-auto" />
            <span className="h-5 w-px bg-slate-200" />
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#003764]">
              CTFL v4.0
            </span>
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs font-semibold text-sky-100 backdrop-blur-sm">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            Updated for 2026 Syllabus
          </div>
        </div>

        {/* Main Headline & Exam Blueprint */}
        <div className="relative z-10 my-6 lg:my-0">
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl xl:text-[44px] leading-[1.12]">
            Pass Your <span className="text-sky-300">ISTQB® CTFL v4.0</span>
            <span className="block mt-1">Exam on the First Attempt.</span>
          </h1>
          <p className="mt-3 max-w-xl text-sm sm:text-base text-slate-200/90 leading-relaxed">
            Build real exam confidence with chapter-wise timed mock tests, K1–K3 cognitive-level
            questions, and clear explanations for every single answer.
          </p>

          {/* Official Exam Benchmark Strip */}
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-white/15 bg-white/[0.07] px-3.5 py-2.5 backdrop-blur-sm">
              <p className="text-lg sm:text-xl font-extrabold text-white">6 Chapters</p>
              <p className="text-[11px] text-slate-300">Full CTFL v4.0 Scope</p>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/[0.07] px-3.5 py-2.5 backdrop-blur-sm">
              <p className="text-lg sm:text-xl font-extrabold text-emerald-300">65% Pass</p>
              <p className="text-[11px] text-slate-300">Official Benchmark</p>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/[0.07] px-3.5 py-2.5 backdrop-blur-sm">
              <p className="text-lg sm:text-xl font-extrabold text-rose-300">Timed</p>
              <p className="text-[11px] text-slate-300">Real Exam Pressure</p>
            </div>
            <div className="rounded-xl border border-white/15 bg-white/[0.07] px-3.5 py-2.5 backdrop-blur-sm">
              <p className="text-lg sm:text-xl font-extrabold text-amber-300">K1 – K3</p>
              <p className="text-[11px] text-slate-300">Question Levels</p>
            </div>
          </div>

          {/* 6 Syllabus Chapters Preview */}
          <div className="mt-5">
            <p className="text-[11px] font-bold uppercase tracking-widest text-sky-200/80 mb-2.5">
              Syllabus Chapters Included
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CTFL_CHAPTERS.map((ch) => (
                <div
                  key={ch.num}
                  className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-xs"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#C10230] text-[11px] font-extrabold text-white">
                    {ch.num}
                  </span>
                  <span className="truncate font-semibold text-slate-100">{ch.name}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom Value Props */}
        <div className="relative z-10 hidden sm:grid grid-cols-3 gap-4 border-t border-white/10 pt-4 text-xs text-slate-200">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 shrink-0 text-sky-300" />
            <span>Pinpoint weak chapters</span>
          </div>
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 shrink-0 text-amber-300" />
            <span>Instant answer rationales</span>
          </div>
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 shrink-0 text-emerald-300" />
            <span>Track score progression</span>
          </div>
        </div>
      </div>

      {/* Right Sign-In Panel */}
      <div className="flex flex-1 items-center justify-center p-5 sm:p-8 lg:p-10">
        <div className="w-full max-w-md rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-7 shadow-xl shadow-slate-200/70">
          <div className="flex items-center justify-between">
            <img src="/istqb-logo.svg" alt="ISTQB Logo" className="h-9 w-auto" />
            <span className="rounded-full bg-[#003764]/10 px-3 py-1 text-[11px] font-bold text-[#003764]">
              CTFL v4.0 Portal
            </span>
          </div>

          <h2 className="mt-5 text-2xl font-extrabold text-slate-900">
            {tab === 'student' ? 'Start Your Mock Test' : 'Admin Studio Login'}
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            {tab === 'student'
              ? 'Sign in with Google to practice chapters and track your readiness.'
              : 'Manage chapters, configure timers, and upload questions.'}
          </p>

          {/* Role Switcher */}
          <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => {
                setTab('student');
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                tab === 'student'
                  ? 'bg-white text-[#003764] shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <GraduationCap className="h-4 w-4" />
              Candidate
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('admin');
                setError(null);
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                tab === 'admin'
                  ? 'bg-white text-[#C10230] shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <ShieldCheck className="h-4 w-4" />
              Admin
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs sm:text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          {tab === 'student' ? (
            <div className="mt-5 space-y-4">
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={!authConfig.googleEnabled}
                className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3.5 text-sm font-bold text-slate-800 shadow-sm transition hover:bg-slate-50 hover:border-[#003764]/40 active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <GoogleIcon />
                Continue with Google
              </button>

              {!authConfig.googleEnabled && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900">
                  <p className="font-bold">Google OAuth credentials required</p>
                  <p className="mt-0.5 text-amber-800/90 leading-relaxed">
                    Add <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">GOOGLE_CLIENT_ID</code> and{' '}
                    <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">GOOGLE_CLIENT_SECRET</code> in{' '}
                    <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">.env</code> to enable Google sign-in.
                  </p>
                </div>
              )}

              <div className="space-y-2 rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>All 6 CTFL v4.0 chapters unlocked immediately</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <Clock className="h-4 w-4 shrink-0 text-[#003764]" />
                  <span>Real-time countdown timer & auto-save progress</span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-600">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>Works seamlessly on mobile, tablet, and desktop</span>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleAdminLogin} className="mt-5 space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Admin Username</label>
                <div className="relative">
                  <UserIcon className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Enter admin username"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2.5 text-sm outline-none focus:border-[#003764] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Password</label>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2.5 text-sm outline-none focus:border-[#003764] focus:bg-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#003764] px-4 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#002647] disabled:opacity-60 cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4" />
                {submitting ? 'Signing in...' : 'Sign in as Admin'}
              </button>
            </form>
          )}

          <p className="mt-5 text-center text-[11px] text-slate-400">
            ISTQB® is a registered trademark of the International Software Testing Qualifications Board.
          </p>
        </div>
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}
