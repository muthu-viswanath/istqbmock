import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Clock,
  Play,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Trophy,
  BookOpen,
  FileText,
  ArrowRight,
  Sparkles,
  Video,
  ExternalLink,
  TrendingUp,
  AlertCircle,
  ShieldCheck,
  Target,
  Menu,
  X,
  ClipboardList,
  Phone,
} from 'lucide-react';
import { apiFetch } from '../api';
import { PerformanceChart, type ChapterChartGroup } from '../components/PerformanceChart';
import { CTFL_V4_SYLLABUS } from '../data/ctflSyllabus';
import type { Chapter, ChapterBreakdownItem, SimulatorInfo, TestAttempt, User } from '../types';

interface StudentDashboardProps {
  user: User;
  onUserUpdated?: (user: User) => void;
}

type ChapterViewTab = 'tests' | 'syllabus' | 'materials' | 'videos';

export function StudentDashboard({ user, onUserUpdated }: StudentDashboardProps) {
  const navigate = useNavigate();
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [simulators, setSimulators] = useState<SimulatorInfo[]>([]);
  const [simAnalysis, setSimAnalysis] = useState<ChapterBreakdownItem[]>([]);
  const [history, setHistory] = useState<TestAttempt[]>([]);
  const [activeNav, setActiveNav] = useState<'dashboard' | 'simulators' | number>('dashboard');
  const [chapterTab, setChapterTab] = useState<ChapterViewTab>('tests');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [startingTestId, setStartingTestId] = useState<number | null>(null);
  const [startingSimNum, setStartingSimNum] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [phoneInput, setPhoneInput] = useState(user.phone || '');
  const [phoneSaving, setPhoneSaving] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [phonePromptDismissed, setPhonePromptDismissed] = useState(false);

  const handleSavePhone = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = phoneInput.trim();
    if (!/^[+\d\s()-]{7,20}$/.test(trimmed)) {
      setPhoneError('Please enter a valid mobile number (7–20 digits).');
      return;
    }
    setPhoneSaving(true);
    setPhoneError(null);
    try {
      const res = await apiFetch<{ user: User }>('/api/student/profile', {
        method: 'PUT',
        body: JSON.stringify({ phone: trimmed }),
      });
      onUserUpdated?.(res.user);
      setPhonePromptDismissed(true);
    } catch (err) {
      setPhoneError(err instanceof Error ? err.message : 'Failed to save mobile number.');
    } finally {
      setPhoneSaving(false);
    }
  };

  useEffect(() => {
    Promise.all([
      apiFetch<{ chapters: Chapter[] }>('/api/student/chapters'),
      apiFetch<{ simulators: SimulatorInfo[]; chapterAnalysis?: ChapterBreakdownItem[] }>('/api/student/simulators'),
      apiFetch<{ history: TestAttempt[] }>('/api/student/history'),
    ])
      .then(([chRes, simRes, histRes]) => {
        setChapters(chRes.chapters);
        setSimulators(simRes.simulators);
        setSimAnalysis(simRes.chapterAnalysis || []);
        setHistory(histRes.history);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load dashboard'))
      .finally(() => setLoading(false));
  }, []);

  const handleStartSimulator = async (simNum: number) => {
    setStartingSimNum(simNum);
    setError(null);
    try {
      const res = await apiFetch<{ attemptId: number }>(`/api/student/simulators/${simNum}/start`, {
        method: 'POST',
      });
      navigate(`/exam/${res.attemptId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start simulator');
      setStartingSimNum(null);
    }
  };

  const handleStartTest = async (testId: number) => {
    setStartingTestId(testId);
    setError(null);
    try {
      const res = await apiFetch<{ attemptId: number }>(`/api/student/tests/${testId}/start`, {
        method: 'POST',
      });
      navigate(`/exam/${res.attemptId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start test');
      setStartingTestId(null);
    }
  };

  // Compute per-chapter mastery from chapter tests
  const chapterStats = chapters.map((ch) => {
    const tests = ch.tests || [];
    const attemptedTests = tests.filter((t) => t.best_score !== null && t.best_score !== undefined);
    const bestScore =
      attemptedTests.length > 0
        ? Math.round(
            (attemptedTests.reduce((sum, t) => sum + (t.best_score || 0), 0) / attemptedTests.length) *
              10
          ) / 10
        : null;
    const totalAttempts = tests.reduce((sum, t) => sum + (t.attempts_count || 0), 0);
    return {
      chapter: ch,
      bestScore,
      attemptedCount: attemptedTests.length,
      totalTests: tests.length,
      totalAttempts,
      isStrong: bestScore !== null && bestScore >= 65,
      needsStudy: bestScore !== null && bestScore < 65,
    };
  });

  const practicedChapters = chapterStats.filter((c) => c.bestScore !== null);
  const overallScore =
    practicedChapters.length > 0
      ? Math.round(
          (practicedChapters.reduce((sum, c) => sum + (c.bestScore || 0), 0) /
            practicedChapters.length) *
            10
        ) / 10
      : 0;

  const strongAreas = chapterStats
    .filter((c) => c.isStrong)
    .sort((a, b) => (b.bestScore || 0) - (a.bestScore || 0));

  const studyBetterAreas = chapterStats
    .filter((c) => c.needsStudy || (c.bestScore === null && c.totalTests > 0))
    .sort((a, b) => (a.bestScore ?? -1) - (b.bestScore ?? -1));

  const readinessStatus =
    practicedChapters.length === 0
      ? { label: 'Not Assessed Yet', color: 'text-slate-200', badge: 'bg-white/15 text-white', desc: 'Complete your first chapter mock test to generate your main exam readiness prediction.' }
      : overallScore >= 75 && practicedChapters.length >= Math.min(4, chapters.length)
      ? { label: 'Exam Ready', color: 'text-emerald-300', badge: 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30', desc: 'Your chapter scores exceed the 65% ISTQB pass mark with a solid safety margin!' }
      : overallScore >= 65
      ? { label: 'On Track to Pass', color: 'text-sky-200', badge: 'bg-sky-500/20 text-sky-100 border border-sky-400/30', desc: 'You are above the 65% pass threshold. Practice remaining chapters to lock in your score.' }
      : { label: 'Needs Focused Practice', color: 'text-amber-300', badge: 'bg-amber-500/20 text-amber-200 border border-amber-400/30', desc: 'Focus on the weak chapters highlighted below to push your predicted score above 65%.' };

  const selectedChapter =
    typeof activeNav === 'number' ? chapters.find((c) => c.id === activeNav) || null : null;

  if (loading) {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-10 sm:px-6 lg:px-8">
        <div className="animate-pulse grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-3 h-96 rounded-2xl bg-slate-200" />
          <div className="lg:col-span-9 h-96 rounded-2xl bg-slate-200" />
        </div>
      </div>
    );
  }

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-5">
        <div>
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
            Performance
          </p>
          <button
            onClick={() => {
              setActiveNav('dashboard');
              setMobileSidebarOpen(false);
            }}
            className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-bold transition cursor-pointer ${
              activeNav === 'dashboard'
                ? 'bg-[#003764] text-white shadow-sm'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            <span>Readiness Dashboard</span>
          </button>

          <button
            onClick={() => {
              setActiveNav('simulators');
              setMobileSidebarOpen(false);
            }}
            className={`mt-1 flex w-full items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold transition cursor-pointer ${
              activeNav === 'simulators'
                ? 'bg-[#C10230] text-white shadow-sm'
                : 'text-[#C10230] hover:bg-[#C10230]/10'
            }`}
          >
            <span className="flex items-center gap-3">
              <Trophy className="h-4 w-4 shrink-0" />
              <span>Final Simulators</span>
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                activeNav === 'simulators' ? 'bg-white/20 text-white' : 'bg-[#C10230]/10 text-[#C10230]'
              }`}
            >
              3
            </span>
          </button>
        </div>

        <div>
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
            CTFL v4.0 Chapters
          </p>
          <div className="space-y-1">
            {chapterStats.map(({ chapter: ch, bestScore }) => {
              const active = activeNav === ch.id;
              return (
                <button
                  key={ch.id}
                  onClick={() => {
                    setActiveNav(ch.id);
                    setChapterTab('tests');
                    setMobileSidebarOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-[#003764]/10 text-[#003764] font-bold'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-extrabold ${
                        active ? 'bg-[#003764] text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {ch.chapter_number}
                    </span>
                    <span className="truncate">{ch.title}</span>
                  </div>
                  {bestScore !== null && (
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        bestScore >= 65
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {bestScore}%
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="mt-6 rounded-xl bg-slate-50 p-3.5 border border-slate-100 text-xs">
        <p className="font-bold text-[#003764]">ISTQB Pass Target</p>
        <p className="mt-0.5 text-slate-500 leading-relaxed">
          Score <strong>65% or higher</strong> across all 6 chapters to be confident for the main exam.
        </p>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8">
      {/* Mobile Sidebar Trigger */}
      <div className="mb-4 flex items-center justify-between lg:hidden">
        <button
          onClick={() => setMobileSidebarOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-xs"
        >
          <Menu className="h-4 w-4 text-[#003764]" />
                  {selectedChapter
                    ? `Ch ${selectedChapter.chapter_number}: ${selectedChapter.title}`
                    : activeNav === 'simulators'
                    ? 'Final Exam Simulators'
                    : 'Readiness Dashboard'}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden bg-slate-900/50 backdrop-blur-xs">
          <div className="w-72 bg-white h-full shadow-2xl overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <span className="text-sm font-extrabold text-[#003764]">Student Menu</span>
              <button onClick={() => setMobileSidebarOpen(false)} className="p-1 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            {SidebarContent}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block lg:col-span-3 sticky top-20 rounded-2xl border border-slate-200 bg-white shadow-sm">
          {SidebarContent}
        </aside>

        {/* Main Content */}
        <main className="lg:col-span-9 space-y-6">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
              {error}
            </div>
          )}

          {activeNav === 'dashboard' ? (
            /* ---------------- STUDENT READINESS DASHBOARD ---------------- */
            <div className="space-y-6">
              {/* Main Exam Readiness Hero */}
              <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#00284B] via-[#003764] to-[#001E3A] p-6 sm:p-8 text-white shadow-lg">
                <div className="pointer-events-none absolute -right-14 -top-14 h-64 w-64 rounded-full bg-[#C10230]/25 blur-3xl" />
                <div className="relative z-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
                  <div className="space-y-2.5 max-w-xl">
                    <div className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold ${readinessStatus.badge}`}>
                      <Sparkles className="h-3.5 w-3.5" />
                      Main Exam Readiness: {readinessStatus.label}
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold">
                      Welcome back, {user.name.split(' ')[0]}
                    </h1>
                    <p className="text-sm text-slate-200/90 leading-relaxed">{readinessStatus.desc}</p>
                  </div>

                  {/* Predicted Score Gauge Card */}
                  <div className="flex items-center gap-5 rounded-2xl border border-white/15 bg-white/10 px-6 py-4 backdrop-blur-sm shrink-0">
                    <div className="text-center">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-sky-200">
                        Predicted Exam Score
                      </p>
                      <p className={`mt-1 text-4xl font-extrabold ${readinessStatus.color}`}>
                        {practicedChapters.length > 0 ? `${overallScore}%` : '--'}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-300">Pass mark: 65%</p>
                    </div>
                    <div className="h-12 w-px bg-white/15" />
                    <div className="space-y-1 text-xs">
                      <p className="text-slate-200">
                        <strong className="text-white">{practicedChapters.length}/{chapters.length}</strong> Chapters
                      </p>
                      <p className="text-slate-200">
                        <strong className="text-white">{history.length}</strong> Tests Done
                      </p>
                      <p className="text-slate-200">
                        <strong className="text-emerald-300">{strongAreas.length}</strong> Strong
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* Strengths vs Areas to Study Better */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {/* Strong Areas */}
                <section className="rounded-2xl border border-emerald-200/80 bg-white p-5 sm:p-6 shadow-sm">
                  <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                      <ShieldCheck className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-extrabold text-slate-900">Your Strong Areas</h2>
                      <p className="text-xs text-slate-500">Chapters scoring 65% or above</p>
                    </div>
                  </div>

                  {strongAreas.length === 0 ? (
                    <div className="py-8 text-center">
                      <TrendingUp className="mx-auto h-8 w-8 text-slate-300" />
                      <p className="mt-2 text-xs font-semibold text-slate-500">
                        Score 65%+ in any chapter mock test to unlock your strong areas.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-2.5">
                      {strongAreas.map(({ chapter: ch, bestScore }) => (
                        <div
                          key={ch.id}
                          onClick={() => setActiveNav(ch.id)}
                          className="flex items-center justify-between rounded-xl border border-emerald-100 bg-emerald-50/40 px-3.5 py-2.5 hover:bg-emerald-50 transition cursor-pointer"
                        >
                          <div className="min-w-0 pr-2">
                            <p className="truncate text-xs sm:text-sm font-bold text-slate-900">
                              Ch {ch.chapter_number}: {ch.title}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-extrabold text-white">
                            {bestScore}%
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Areas to Study Better */}
                <section className="rounded-2xl border border-amber-200/80 bg-white p-5 sm:p-6 shadow-sm">
                  <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                      <AlertCircle className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-base font-extrabold text-slate-900">Areas to Study Better</h2>
                      <p className="text-xs text-slate-500">Chapters below 65% or not yet practiced</p>
                    </div>
                  </div>

                  {studyBetterAreas.length === 0 ? (
                    <div className="py-8 text-center">
                      <Trophy className="mx-auto h-8 w-8 text-emerald-500" />
                      <p className="mt-2 text-xs font-bold text-emerald-700">
                        Awesome! All available chapters are above the 65% pass threshold.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-2.5">
                      {studyBetterAreas.map(({ chapter: ch, bestScore }) => (
                        <div
                          key={ch.id}
                          onClick={() => setActiveNav(ch.id)}
                          className="flex items-center justify-between rounded-xl border border-amber-100 bg-amber-50/40 px-3.5 py-2.5 hover:bg-amber-50 transition cursor-pointer"
                        >
                          <div className="min-w-0 pr-2">
                            <p className="truncate text-xs sm:text-sm font-bold text-slate-900">
                              Ch {ch.chapter_number}: {ch.title}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {bestScore === null ? 'Not attempted yet' : `Current avg: ${bestScore}% (Target: 65%)`}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-[#003764] px-2.5 py-1 text-[11px] font-bold text-white shrink-0">
                            Practice
                            <ArrowRight className="h-3 w-3" />
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </div>

              {/* Chapter-Wise Mastery Breakdown */}
              <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Target className="h-5 w-5 text-[#003764]" />
                    <h2 className="text-base font-extrabold text-slate-900">Chapter-Wise Score Breakdown</h2>
                  </div>
                  <span className="text-xs font-semibold text-slate-500">65% Pass Benchmark</span>
                </div>

                <div className="space-y-3.5">
                  {chapterStats.map(({ chapter: ch, bestScore, attemptedCount, totalTests }) => (
                    <div
                      key={ch.id}
                      onClick={() => setActiveNav(ch.id)}
                      className="group cursor-pointer rounded-xl border border-slate-100 p-3.5 hover:border-[#003764]/30 hover:bg-slate-50/60 transition"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                        <span className="font-bold text-slate-900 group-hover:text-[#003764]">
                          Ch {ch.chapter_number}: {ch.title}
                        </span>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-xs text-slate-400">
                            {attemptedCount}/{totalTests} tests
                          </span>
                          <span
                            className={`font-extrabold ${
                              bestScore === null
                                ? 'text-slate-400'
                                : bestScore >= 65
                                ? 'text-emerald-600'
                                : 'text-[#C10230]'
                            }`}
                          >
                            {bestScore !== null ? `${bestScore}%` : '—'}
                          </span>
                        </div>
                      </div>
                      <div className="relative mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        {/* 65% marker */}
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-slate-400/70 z-10"
                          style={{ left: '65%' }}
                          title="65% Pass Mark"
                        />
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            bestScore === null
                              ? 'bg-transparent'
                              : bestScore >= 65
                              ? 'bg-emerald-500'
                              : 'bg-[#C10230]'
                          }`}
                          style={{ width: `${bestScore ?? 0}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Interactive Chapter & Mock-Test Performance Graph */}
              <PerformanceChart
                title="Chapter & Mock-Test Performance Graph"
                subtitle="Compare your scores across all 6 chapters or select a chapter to inspect each mock test"
                metricLabel="Best Score %"
                groups={chapterStats.map(
                  ({ chapter: ch, bestScore, totalAttempts }): ChapterChartGroup => ({
                    chapterNumber: ch.chapter_number,
                    chapterTitle: ch.title,
                    averageValue: bestScore,
                    totalAttempts,
                    tests: (ch.tests || []).map((t) => ({
                      id: t.id,
                      label: t.title.replace('Mock Test ', 'Test '),
                      sublabel: `${t.attempts_count || 0} att`,
                      value: t.best_score ?? null,
                      attemptsCount: t.attempts_count || 0,
                    })),
                  })
                )}
              />

              {/* 3 Full 40-Question Final Exam Simulators */}
              <section className="rounded-2xl border border-[#003764]/20 bg-white p-5 sm:p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="inline-block rounded-md bg-[#C10230]/10 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#C10230]">
                      Real ISTQB Exam Simulation
                    </span>
                    <h2 className="mt-1 text-lg font-extrabold text-slate-900">
                      40-Question Final Exam Simulators (60 Minutes)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Weighted across all 6 chapters (Ch1: 8, Ch2: 6, Ch3: 4, Ch4: 11, Ch5: 9, Ch6: 2) with no hints until submission.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {simulators.map((sim) => {
                    const hasActive = Boolean(sim.active_attempt_id);
                    const passed = sim.best_score !== null && sim.best_score >= 65;
                    return (
                      <div
                        key={sim.simulator_number}
                        className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-4 hover:border-[#003764]/40 hover:bg-white transition"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-lg bg-[#003764] px-2.5 py-1 text-xs font-extrabold text-white">
                              Simulator {sim.simulator_number}
                            </span>
                            {sim.best_score !== null && (
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                                  passed ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                                }`}
                              >
                                Best: {sim.best_score}%
                              </span>
                            )}
                          </div>
                          <h3 className="mt-3 text-sm font-extrabold text-slate-900">{sim.title}</h3>
                          <div className="mt-2.5 flex items-center gap-3 text-xs font-semibold text-slate-600">
                            <span>40 Qs</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5 text-[#C10230]" />
                              60m
                            </span>
                            <span>Pass 65%</span>
                          </div>
                        </div>

                        <button
                          onClick={() =>
                            hasActive
                              ? navigate(`/exam/${sim.active_attempt_id}`)
                              : handleStartSimulator(sim.simulator_number)
                          }
                          disabled={startingSimNum === sim.simulator_number}
                          className={`mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold text-white shadow-xs transition cursor-pointer disabled:opacity-60 ${
                            hasActive ? 'bg-amber-600 hover:bg-amber-700' : 'bg-[#C10230] hover:bg-[#9B0226]'
                          }`}
                        >
                          {hasActive ? (
                            <>
                              <RotateCcw className="h-3.5 w-3.5" />
                              Resume Simulator
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5" />
                              {startingSimNum === sim.simulator_number ? 'Starting...' : 'Start Final Exam'}
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Recent Attempts */}
              {history.length > 0 && (
                <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="border-b border-slate-100 px-5 py-4">
                    <h2 className="text-base font-extrabold text-slate-900">Recent Attempt History</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                        <tr>
                          <th className="px-5 py-3">Chapter & Test</th>
                          <th className="px-5 py-3">Score</th>
                          <th className="px-5 py-3">Status</th>
                          <th className="px-5 py-3 hidden sm:table-cell">Date</th>
                          <th className="px-5 py-3 text-right">Review</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {history.map((item) => (
                          <tr key={item.id} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3">
                              <p className="font-bold text-slate-900">
                                {item.exam_mode === 'simulator'
                                  ? item.chapter_title
                                  : `Ch ${item.chapter_number}: ${item.chapter_title}`}
                              </p>
                              <p className="text-xs text-slate-500">
                                {item.test_title ? `${item.test_title} • ` : ''}
                                {item.correct_count}/{item.total_questions} correct
                              </p>
                            </td>
                            <td className="px-5 py-3 font-extrabold text-slate-900">
                              {item.score_percentage}%
                            </td>
                            <td className="px-5 py-3">
                              {item.passed ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Passed
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">
                                  <XCircle className="h-3.5 w-3.5" />
                                  Needs Review
                                </span>
                              )}
                            </td>
                            <td className="px-5 py-3 text-xs text-slate-500 hidden sm:table-cell">
                              {item.completed_at ? new Date(item.completed_at).toLocaleString() : '-'}
                            </td>
                            <td className="px-5 py-3 text-right">
                              <button
                                onClick={() => navigate(`/results/${item.id}`)}
                                className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold text-[#003764] hover:bg-[#003764]/10 cursor-pointer"
                              >
                                Review
                                <ArrowRight className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>
          ) : activeNav === 'simulators' ? (
            <div className="space-y-5">
              <div className="rounded-2xl bg-gradient-to-br from-[#00284B] via-[#003764] to-[#001E3A] p-6 sm:p-8 text-white shadow-lg">
                <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-sky-200">
                  Official CTFL v4.0 Exam Blueprint
                </span>
                <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold">
                  40-Question Final Exam Simulators
                </h1>
                <p className="mt-1.5 max-w-2xl text-sm text-slate-200/90">
                  Each simulator presents 40 unique questions (8 from Ch1, 6 from Ch2, 4 from Ch3, 11 from Ch4, 9 from Ch5, 2 from Ch6) in 60 minutes with no immediate hints—mirroring the real ISTQB exam. Score 80%+ across all three to lock in exam-day confidence!
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {simulators.map((sim) => {
                  const hasActive = Boolean(sim.active_attempt_id);
                  const passed = sim.best_score !== null && sim.best_score >= 65;
                  return (
                    <div
                      key={sim.simulator_number}
                      className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded-lg bg-[#003764] px-2.5 py-1 text-xs font-extrabold text-white">
                            Simulator {sim.simulator_number}
                          </span>
                          {sim.best_score !== null && (
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                                passed ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                              }`}
                            >
                              Best: {sim.best_score}%
                            </span>
                          )}
                        </div>
                        <h3 className="mt-4 text-lg font-extrabold text-slate-900">{sim.title}</h3>
                        <p className="mt-1.5 text-xs sm:text-sm text-slate-500 leading-relaxed">
                          {sim.description}
                        </p>
                        <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs">
                          <div>
                            <p className="font-extrabold text-slate-900">40</p>
                            <p className="text-[11px] text-slate-500">Questions</p>
                          </div>
                          <div>
                            <p className="font-extrabold text-[#C10230]">60m</p>
                            <p className="text-[11px] text-slate-500">Timer</p>
                          </div>
                          <div>
                            <p className="font-extrabold text-slate-900">65%</p>
                            <p className="text-[11px] text-slate-500">Pass Mark</p>
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() =>
                          hasActive
                            ? navigate(`/exam/${sim.active_attempt_id}`)
                            : handleStartSimulator(sim.simulator_number)
                        }
                        disabled={startingSimNum === sim.simulator_number}
                        className={`mt-5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-bold text-white shadow-sm transition cursor-pointer disabled:opacity-60 ${
                          hasActive ? 'bg-amber-600 hover:bg-amber-700' : 'bg-[#C10230] hover:bg-[#9B0226]'
                        }`}
                      >
                        {hasActive ? (
                          <>
                            <RotateCcw className="h-4 w-4" />
                            Resume Simulator
                          </>
                        ) : (
                          <>
                            <Play className="h-4 w-4" />
                            {startingSimNum === sim.simulator_number ? 'Starting...' : 'Start Final Exam'}
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Final Exam Chapter-Wise Strength Analysis */}
              {simAnalysis.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                    <div>
                      <h2 className="text-base font-extrabold text-slate-900">
                        Final Exam Chapter-Wise Strength Analysis
                      </h2>
                      <p className="text-xs text-slate-500">
                        Aggregated performance across your completed Final Exam Simulators
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-slate-500">65% Pass Benchmark</span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-4">
                      <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-800 mb-2">
                        <ShieldCheck className="h-4 w-4" />
                        Strong Chapters in Final Exams (65%+)
                      </p>
                      {simAnalysis.filter((c) => c.percentage >= 65).length === 0 ? (
                        <p className="text-xs text-slate-500">No chapters at 65%+ yet in Final Simulators.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {simAnalysis
                            .filter((c) => c.percentage >= 65)
                            .sort((a, b) => b.percentage - a.percentage)
                            .map((c) => (
                              <div key={c.chapter_number} className="flex items-center justify-between text-xs">
                                <span className="font-bold text-slate-800">
                                  Ch {c.chapter_number}: {c.chapter_title}
                                </span>
                                <span className="font-extrabold text-emerald-700">
                                  {c.correct_count}/{c.total_questions} ({c.percentage}%)
                                </span>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>

                    <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-4">
                      <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-amber-800 mb-2">
                        <AlertCircle className="h-4 w-4" />
                        Needs More Study (&lt; 65%)
                      </p>
                      {simAnalysis.filter((c) => c.percentage < 65).length === 0 ? (
                        <p className="text-xs font-semibold text-emerald-700">
                          Great job! You are passing all chapters in the Final Simulators.
                        </p>
                      ) : (
                        <div className="space-y-1.5">
                          {simAnalysis
                            .filter((c) => c.percentage < 65)
                            .sort((a, b) => a.percentage - b.percentage)
                            .map((c) => (
                              <div key={c.chapter_number} className="flex items-center justify-between text-xs">
                                <span className="font-bold text-slate-800">
                                  Ch {c.chapter_number}: {c.chapter_title}
                                </span>
                                <span className="font-extrabold text-[#C10230]">
                                  {c.correct_count}/{c.total_questions} ({c.percentage}%)
                                </span>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="space-y-3 pt-1">
                    {simAnalysis.map((c) => {
                      const strong = c.percentage >= 65;
                      return (
                        <div key={c.chapter_number} className="rounded-xl border border-slate-100 p-3">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-900">
                              Ch {c.chapter_number}: {c.chapter_title}
                            </span>
                            <span className={`font-extrabold ${strong ? 'text-emerald-600' : 'text-[#C10230]'}`}>
                              {c.correct_count}/{c.total_questions} ({c.percentage}%)
                            </span>
                          </div>
                          <div className="relative mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="absolute top-0 bottom-0 w-0.5 bg-slate-400/70 z-10"
                              style={{ left: '65%' }}
                            />
                            <div
                              className={`h-full rounded-full ${strong ? 'bg-emerald-500' : 'bg-[#C10230]'}`}
                              style={{ width: `${c.percentage}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          ) : selectedChapter ? (
            /* ---------------- SELECTED CHAPTER WORKSPACE ---------------- */
            <ChapterWorkspace
              chapter={selectedChapter}
              chapterTab={chapterTab}
              setChapterTab={setChapterTab}
              startingTestId={startingTestId}
              onStartTest={handleStartTest}
              onResumeTest={(attemptId) => navigate(`/exam/${attemptId}`)}
            />
          ) : null}
        </main>
      </div>

      {user.role === 'student' && !user.phone && !phonePromptDismissed && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#003764]/10 text-[#003764]">
                  <Phone className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-slate-900">
                    Complete Your Contact Details
                  </h2>
                  <p className="text-xs text-slate-500">
                    Add your mobile number so instructors can reach you if needed.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPhonePromptDismissed(true)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSavePhone} className="mt-5 space-y-4">
              <div>
                <label htmlFor="student-phone" className="block text-xs font-bold text-slate-700">
                  Mobile Number
                </label>
                <input
                  id="student-phone"
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-[#003764] focus:ring-2 focus:ring-[#003764]/20"
                  autoFocus
                />
                {phoneError && (
                  <p className="mt-1.5 text-xs font-semibold text-[#C10230]">{phoneError}</p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setPhonePromptDismissed(true)}
                  className="rounded-xl px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Skip for now
                </button>
                <button
                  type="submit"
                  disabled={phoneSaving}
                  className="rounded-xl bg-[#003764] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#00284a] disabled:opacity-60 cursor-pointer"
                >
                  {phoneSaving ? 'Saving...' : 'Save Mobile Number'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function ChapterWorkspace({
  chapter,
  chapterTab,
  setChapterTab,
  startingTestId,
  onStartTest,
  onResumeTest,
}: {
  chapter: Chapter;
  chapterTab: ChapterViewTab;
  setChapterTab: (t: ChapterViewTab) => void;
  startingTestId: number | null;
  onStartTest: (testId: number) => void;
  onResumeTest: (attemptId: number) => void;
}) {
  const tests = chapter.tests || [];
  const resources = chapter.resources || [];
  const materials = resources.filter((r) => r.type === 'material');
  const videos = resources.filter((r) => r.type === 'video');
  const syllabus = CTFL_V4_SYLLABUS[chapter.chapter_number];

  return (
    <div className="space-y-5">
      {/* Chapter Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg bg-[#003764] px-2.5 py-1 text-xs font-extrabold text-white">
            Chapter {chapter.chapter_number}
          </span>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
            {chapter.syllabus_version}
          </span>
        </div>
        <h1 className="mt-2.5 text-xl sm:text-2xl font-extrabold text-slate-900">{chapter.title}</h1>
        {chapter.description && <p className="mt-1 text-sm text-slate-500">{chapter.description}</p>}

        {/* Chapter Tabs */}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
          <TabPill
            active={chapterTab === 'tests'}
            onClick={() => setChapterTab('tests')}
            icon={ClipboardList}
            label="Mock Tests"
            count={tests.length}
          />
          <TabPill
            active={chapterTab === 'syllabus'}
            onClick={() => setChapterTab('syllabus')}
            icon={BookOpen}
            label="Syllabus"
            count={syllabus?.sections.length ?? 0}
          />
          <TabPill
            active={chapterTab === 'materials'}
            onClick={() => setChapterTab('materials')}
            icon={FileText}
            label="Materials"
            count={materials.length}
          />
          <TabPill
            active={chapterTab === 'videos'}
            onClick={() => setChapterTab('videos')}
            icon={Video}
            label="Reference Videos"
            count={videos.length}
          />
        </div>
      </div>

      {/* Tab Content */}
      {chapterTab === 'tests' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {tests.length === 0 ? (
            <div className="md:col-span-2 rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center">
              <p className="text-sm font-semibold text-slate-600">No mock tests published in this chapter yet.</p>
            </div>
          ) : (
            tests.map((test) => {
              const hasActive = Boolean(test.active_attempt_id);
              const passedBefore =
                test.best_score !== null &&
                test.best_score !== undefined &&
                test.best_score >= test.pass_percentage;

              return (
                <div
                  key={test.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm hover:border-[#003764]/40 transition"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-extrabold text-slate-900">{test.title}</h3>
                      {test.best_score !== null && test.best_score !== undefined && (
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                            passedBefore ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          Best: {test.best_score}%
                        </span>
                      )}
                    </div>
                    {test.description && (
                      <p className="mt-1.5 text-xs sm:text-sm text-slate-500">{test.description}</p>
                    )}

                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs">
                      <div>
                        <p className="font-extrabold text-slate-900">{test.question_count}</p>
                        <p className="text-[11px] text-slate-500">Questions</p>
                      </div>
                      <div>
                        <p className="font-extrabold text-[#C10230]">{test.duration_minutes}m</p>
                        <p className="text-[11px] text-slate-500">Timer</p>
                      </div>
                      <div>
                        <p className="font-extrabold text-slate-900">{test.pass_percentage}%</p>
                        <p className="text-[11px] text-slate-500">Pass Mark</p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-xs text-slate-400">
                      {test.attempts_count ? `${test.attempts_count} attempt(s)` : 'Not attempted yet'}
                    </span>
                    <button
                      onClick={() =>
                        hasActive ? onResumeTest(test.active_attempt_id!) : onStartTest(test.id)
                      }
                      disabled={startingTestId === test.id}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs transition cursor-pointer disabled:opacity-60 ${
                        hasActive ? 'bg-amber-600 hover:bg-amber-700' : 'bg-[#003764] hover:bg-[#002647]'
                      }`}
                    >
                      {hasActive ? (
                        <>
                          <RotateCcw className="h-3.5 w-3.5" />
                          Resume Test
                        </>
                      ) : (
                        <>
                          <Play className="h-3.5 w-3.5" />
                          {startingTestId === test.id ? 'Starting...' : 'Start Test'}
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {chapterTab === 'syllabus' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
          {!syllabus ? (
            <p className="text-sm text-slate-500 text-center py-8">
              Official syllabus structure for Chapter {chapter.chapter_number} will be available soon.
            </p>
          ) : (
            syllabus.sections.map((section) => (
              <div key={section.code} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex items-center gap-2.5">
                  <span className="rounded-lg bg-[#003764] px-2.5 py-1 text-xs font-extrabold text-white">
                    {section.code}
                  </span>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">{section.title}</h3>
                </div>
                {section.subtopics && (
                  <ul className="mt-3 ml-3 sm:ml-6 space-y-2 border-l-2 border-slate-200 pl-4">
                    {section.subtopics.map((sub) => (
                      <li key={sub.code} className="flex items-center gap-2.5 text-xs sm:text-sm">
                        <span className="rounded bg-white border border-slate-200 px-2 py-0.5 text-[11px] font-extrabold text-[#C10230]">
                          {sub.code}
                        </span>
                        <span className="font-medium text-slate-700">{sub.title}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {chapterTab === 'materials' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
          {materials.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-8">No study materials uploaded for this chapter yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {materials.map((m) => (
                <div key={m.id} className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#003764]">
                    <FileText className="h-4 w-4" />
                    <span>Study Material</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{m.title}</h3>
                  {m.content && <p className="text-xs text-slate-600">{m.content}</p>}
                  {m.url && (
                    <a
                      href={m.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 pt-1 text-xs font-bold text-[#C10230] hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Open Material
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {chapterTab === 'videos' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
          {videos.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-8">No reference videos added for this chapter yet.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {videos.map((v) => (
                <div key={v.id} className="rounded-xl border border-slate-200 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold text-[#C10230]">
                    <Video className="h-4 w-4" />
                    <span>Reference Video</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">{v.title}</h3>
                  {v.content && <p className="text-xs text-slate-600">{v.content}</p>}
                  {v.url && (
                    <a
                      href={v.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 pt-1 text-xs font-bold text-[#003764] hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Watch Video
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function TabPill({
  active,
  onClick,
  icon: Icon,
  label,
  count,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  count: number;
}) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
        active
          ? 'bg-[#003764] text-white shadow-xs'
          : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
      }`}
    >
      <Icon className="h-3.5 w-3.5" />
      <span>{label}</span>
      <span
        className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
          active ? 'bg-white/20 text-white' : 'bg-white text-slate-700'
        }`}
      >
        {count}
      </span>
    </button>
  );
}
