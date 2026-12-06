import { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Plus,
  Upload,
  Download,
  Trash2,
  Edit3,
  Clock,
  BookOpen,
  Users,
  FileSpreadsheet,
  CheckCircle2,
  Eye,
  EyeOff,
  X,
  Search,
  FileText,
  Video,
  ClipboardList,
  ExternalLink,
  Menu,
  ChevronRight,
  Phone,
} from 'lucide-react';
import { apiFetch } from '../api';
import { ChapterParticipationPie } from '../components/ChapterParticipationPie';
import { CTFL_V4_SYLLABUS } from '../data/ctflSyllabus';
import type {
  AdminOverview,
  Chapter,
  ChapterResource,
  MockTest,
  Question,
} from '../types';

type ChapterSectionTab = 'tests' | 'syllabus' | 'materials' | 'videos';

export function AdminDashboard() {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [activeNav, setActiveNav] = useState<'dashboard' | number>('dashboard');
  const [chapterTab, setChapterTab] = useState<ChapterSectionTab>('tests');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [studentSearch, setStudentSearch] = useState('');

  // Chapter-scoped data
  const [tests, setTests] = useState<MockTest[]>([]);
  const [selectedTestId, setSelectedTestId] = useState<number | null>(null);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [resources, setResources] = useState<ChapterResource[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  const [loading, setLoading] = useState(true);
  const [bannerMsg, setBannerMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Modals
  const [chapterModal, setChapterModal] = useState<{ open: boolean; editing: Chapter | null }>({
    open: false,
    editing: null,
  });
  const [testModal, setTestModal] = useState<{ open: boolean; editing: MockTest | null }>({
    open: false,
    editing: null,
  });
  const [questionManagerTest, setQuestionManagerTest] = useState<MockTest | null>(null);
  const [questionModal, setQuestionModal] = useState<{ open: boolean; editing: Question | null }>({
    open: false,
    editing: null,
  });
  const [resourceModal, setResourceModal] = useState<{
    open: boolean;
    type: 'material' | 'video';
    editing: ChapterResource | null;
  }>({ open: false, type: 'material', editing: null });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);

  const loadOverviewAndChapters = async () => {
    try {
      const [ov, ch] = await Promise.all([
        apiFetch<AdminOverview>('/api/admin/overview'),
        apiFetch<{ chapters: Chapter[] }>('/api/admin/chapters'),
      ]);
      setOverview(ov);
      setChapters(ch.chapters);
    } catch (err) {
      setBannerMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load admin data',
      });
    } finally {
      setLoading(false);
    }
  };

  const loadChapterDetails = async (chapterId: number, preserveSelectedTest = true) => {
    const [tRes, rRes] = await Promise.all([
      apiFetch<{ tests: MockTest[] }>(`/api/admin/chapters/${chapterId}/tests`),
      apiFetch<{ resources: ChapterResource[] }>(`/api/admin/chapters/${chapterId}/resources`),
    ]);
    setTests(tRes.tests);
    setResources(rRes.resources);

    if (tRes.tests.length > 0) {
      const nextTestId =
        preserveSelectedTest && selectedTestId && tRes.tests.some((t) => t.id === selectedTestId)
          ? selectedTestId
          : tRes.tests[0].id;
      setSelectedTestId(nextTestId);
    } else {
      setSelectedTestId(null);
      setQuestions([]);
    }
  };

  useEffect(() => {
    loadOverviewAndChapters();
  }, []);

  useEffect(() => {
    if (typeof activeNav === 'number') {
      loadChapterDetails(activeNav, false);
    }
  }, [activeNav]);

  useEffect(() => {
    if (!selectedTestId) {
      setQuestions([]);
      return;
    }
    apiFetch<{ questions: Question[] }>(`/api/admin/tests/${selectedTestId}/questions`)
      .then((res) => setQuestions(res.questions))
      .catch(() => setQuestions([]));
  }, [selectedTestId]);

  const selectedChapter =
    typeof activeNav === 'number' ? chapters.find((c) => c.id === activeNav) || null : null;
  const selectedTest = tests.find((t) => t.id === selectedTestId) || null;

  const handleBulkUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedTestId) return;

    setUploading(true);
    setBannerMsg(null);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await apiFetch<{ importedCount: number; skippedCount: number }>(
        `/api/admin/tests/${selectedTestId}/upload`,
        { method: 'POST', body: formData }
      );
      setBannerMsg({
        type: 'success',
        text: `Imported ${res.importedCount} question(s) into "${selectedTest?.title}"${
          res.skippedCount > 0 ? ` (${res.skippedCount} skipped)` : ''
        }.`,
      });
      await loadOverviewAndChapters();
      if (selectedChapter) await loadChapterDetails(selectedChapter.id, true);
      const qRes = await apiFetch<{ questions: Question[] }>(
        `/api/admin/tests/${selectedTestId}/questions`
      );
      setQuestions(qRes.questions);
    } catch (err) {
      setBannerMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Upload failed',
      });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleToggleChapterPublish = async (ch: Chapter) => {
    await apiFetch(`/api/admin/chapters/${ch.id}`, {
      method: 'PUT',
      body: JSON.stringify({ is_published: ch.is_published ? 0 : 1 }),
    });
    await loadOverviewAndChapters();
  };

  const handleDeleteChapter = async (ch: Chapter) => {
    if (!window.confirm(`Delete Chapter ${ch.chapter_number}: "${ch.title}" and all its tests/resources?`)) {
      return;
    }
    await apiFetch(`/api/admin/chapters/${ch.id}`, { method: 'DELETE' });
    setActiveNav('dashboard');
    setBannerMsg({ type: 'success', text: `Deleted Chapter ${ch.chapter_number}.` });
    await loadOverviewAndChapters();
  };

  const handleToggleTestPublish = async (t: MockTest) => {
    await apiFetch(`/api/admin/tests/${t.id}`, {
      method: 'PUT',
      body: JSON.stringify({ is_published: t.is_published ? 0 : 1 }),
    });
    if (selectedChapter) await loadChapterDetails(selectedChapter.id, true);
  };

  const handleDeleteTest = async (t: MockTest) => {
    if (!window.confirm(`Delete test "${t.title}" and all its questions?`)) return;
    await apiFetch(`/api/admin/tests/${t.id}`, { method: 'DELETE' });
    setBannerMsg({ type: 'success', text: `Deleted test "${t.title}".` });
    await loadOverviewAndChapters();
    if (selectedChapter) await loadChapterDetails(selectedChapter.id, false);
  };

  const handleDeleteQuestion = async (qId: number) => {
    if (!window.confirm('Delete this question?')) return;
    await apiFetch(`/api/admin/questions/${qId}`, { method: 'DELETE' });
    setQuestions((prev) => prev.filter((q) => q.id !== qId));
    await loadOverviewAndChapters();
    if (selectedChapter) await loadChapterDetails(selectedChapter.id, true);
  };

  const handleDeleteResource = async (resId: number) => {
    if (!window.confirm('Delete this item?')) return;
    await apiFetch(`/api/admin/resources/${resId}`, { method: 'DELETE' });
    setResources((prev) => prev.filter((r) => r.id !== resId));
    await loadOverviewAndChapters();
  };

  const filteredQuestions = questions.filter(
    (q) =>
      q.question_text.toLowerCase().includes(searchQuery.toLowerCase()) ||
      q.k_level.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const syllabusItems = resources.filter((r) => r.type === 'syllabus');
  const materialItems = resources.filter((r) => r.type === 'material');
  const videoItems = resources.filter((r) => r.type === 'video');

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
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
        {/* Dashboard Link */}
        <div>
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
            Overview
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
            <span>Dashboard</span>
          </button>
        </div>

        {/* Chapters Menu */}
        <div>
          <div className="flex items-center justify-between px-3 mb-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              CTFL v4.0 Chapters
            </p>
            <button
              onClick={() => setChapterModal({ open: true, editing: null })}
              title="Add New Chapter"
              className="rounded-md p-1 text-[#003764] hover:bg-[#003764]/10 cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="space-y-1">
            {chapters.map((ch) => {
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
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                    {ch.test_count ?? 0}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="pt-4 border-t border-slate-100">
        <a
          href="/api/admin/template.csv"
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
        >
          <Download className="h-3.5 w-3.5 text-[#003764]" />
          Sample Questions CSV
        </a>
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
          {selectedChapter ? `Ch ${selectedChapter.chapter_number}: ${selectedChapter.title}` : 'Admin Menu'}
        </button>
        <button
          onClick={() => setChapterModal({ open: true, editing: null })}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#003764] px-3.5 py-2 text-xs font-bold text-white"
        >
          <Plus className="h-3.5 w-3.5" />
          New Chapter
        </button>
      </div>

      {/* Mobile Sidebar Drawer */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden bg-slate-900/50 backdrop-blur-xs">
          <div className="w-72 bg-white h-full shadow-2xl overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <span className="text-sm font-extrabold text-[#003764]">Admin Navigation</span>
              <button onClick={() => setMobileSidebarOpen(false)} className="p-1 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            {SidebarContent}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Desktop Left Sidebar */}
        <aside className="hidden lg:block lg:col-span-3 sticky top-20 rounded-2xl border border-slate-200 bg-white shadow-sm">
          {SidebarContent}
        </aside>

        {/* Right Workspace */}
        <main className="lg:col-span-9 space-y-6">
          {bannerMsg && (
            <div
              className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-semibold ${
                bannerMsg.type === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-rose-200 bg-rose-50 text-rose-800'
              }`}
            >
              <span>{bannerMsg.text}</span>
              <button onClick={() => setBannerMsg(null)} className="ml-4 opacity-70 hover:opacity-100">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {activeNav === 'dashboard' ? (
            /* ---------------- DASHBOARD VIEW ---------------- */
            <div className="space-y-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h1 className="text-2xl font-extrabold text-slate-900">Admin Dashboard</h1>
                  <p className="text-sm text-slate-500">
                    Select any chapter from the left menu to manage syllabus, materials, videos, and tests.
                  </p>
                </div>
                <button
                  onClick={() => setChapterModal({ open: true, editing: null })}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#003764] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#002647] cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  New Chapter
                </button>
              </div>

              {overview && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <StatCard icon={BookOpen} label="Chapters" value={overview.stats.total_chapters} accent="navy" />
                  <StatCard icon={ClipboardList} label="Mock Tests" value={overview.stats.total_tests} accent="red" />
                  <StatCard icon={FileSpreadsheet} label="Questions" value={overview.stats.total_questions} accent="emerald" />
                  <StatCard icon={Users} label="Students" value={overview.stats.total_students} accent="amber" />
                </div>
              )}

              {/* Chapters Quick Grid */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
                <h2 className="text-base font-extrabold text-slate-900 mb-4">Chapters Overview</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {chapters.map((ch) => (
                    <div
                      key={ch.id}
                      onClick={() => {
                        setActiveNav(ch.id);
                        setChapterTab('tests');
                      }}
                      className="group flex items-center justify-between rounded-xl border border-slate-200 p-4 hover:border-[#003764]/50 hover:bg-slate-50/70 transition cursor-pointer"
                    >
                      <div className="min-w-0 pr-3">
                        <div className="flex items-center gap-2">
                          <span className="rounded-md bg-[#003764]/10 px-2 py-0.5 text-[11px] font-extrabold text-[#003764]">
                            Chapter {ch.chapter_number}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              ch.is_published ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {ch.is_published ? 'Published' : 'Draft'}
                          </span>
                        </div>
                        <p className="mt-1.5 truncate text-sm font-bold text-slate-900 group-hover:text-[#003764]">
                          {ch.title}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {ch.test_count ?? 0} tests • {ch.question_count} questions •{' '}
                          {(ch.material_count ?? 0) + (ch.video_count ?? 0) + (ch.syllabus_count ?? 0)} resources
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-[#003764]" />
                    </div>
                  ))}
                </div>
              </div>

              {/* Chapter-Wise Student Participation Exploding Pie Chart */}
              {overview?.chapterParticipation && overview.chapterParticipation.length > 0 && (
                <ChapterParticipationPie items={overview.chapterParticipation} />
              )}

              {/* Registered Students */}
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-base font-extrabold text-slate-900">Registered Students</h2>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
                      {overview?.registeredStudents?.length ?? 0}
                    </span>
                  </div>
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      placeholder="Search name, email, or phone..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-3 text-xs text-slate-900 outline-none transition focus:border-[#003764] focus:bg-white focus:ring-2 focus:ring-[#003764]/15"
                    />
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Student</th>
                        <th className="px-5 py-3">Email ID</th>
                        <th className="px-5 py-3">Mobile Number</th>
                        <th className="px-5 py-3 hidden md:table-cell">Joined</th>
                        <th className="px-5 py-3 text-center">Tests</th>
                        <th className="px-5 py-3 text-right">Avg Score</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {(() => {
                        const q = studentSearch.trim().toLowerCase();
                        const filtered = (overview?.registeredStudents ?? []).filter(
                          (st) =>
                            !q ||
                            st.name.toLowerCase().includes(q) ||
                            st.email.toLowerCase().includes(q) ||
                            (st.phone && st.phone.toLowerCase().includes(q))
                        );
                        if (filtered.length === 0) {
                          return (
                            <tr>
                              <td colSpan={6} className="px-5 py-8 text-center text-sm text-slate-500">
                                {studentSearch.trim()
                                  ? 'No registered students match your search.'
                                  : 'No registered students yet.'}
                              </td>
                            </tr>
                          );
                        }
                        return filtered.map((st) => (
                          <tr key={st.id} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3">
                              <div className="flex items-center gap-2.5">
                                {st.avatar_url ? (
                                  <img
                                    src={st.avatar_url}
                                    alt={st.name}
                                    className="h-8 w-8 rounded-full object-cover border border-slate-200"
                                  />
                                ) : (
                                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#003764]/10 text-xs font-extrabold text-[#003764]">
                                    {st.name.charAt(0).toUpperCase()}
                                  </div>
                                )}
                                <span className="font-bold text-slate-900">{st.name}</span>
                              </div>
                            </td>
                            <td className="px-5 py-3 text-xs text-slate-600">{st.email}</td>
                            <td className="px-5 py-3 text-xs">
                              {st.phone ? (
                                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
                                  <Phone className="h-3.5 w-3.5 text-emerald-600" />
                                  {st.phone}
                                </span>
                              ) : (
                                <span className="text-slate-400 italic">Not provided</span>
                              )}
                            </td>
                            <td className="px-5 py-3 text-xs text-slate-500 hidden md:table-cell">
                              {st.created_at ? new Date(st.created_at).toLocaleDateString() : '-'}
                            </td>
                            <td className="px-5 py-3 text-center font-bold text-slate-800">
                              {st.attempts_count}
                            </td>
                            <td className="px-5 py-3 text-right font-extrabold text-slate-900">
                              {st.avg_score !== null ? `${st.avg_score}%` : '-'}
                            </td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Recent Student Attempts */}
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="border-b border-slate-100 px-5 py-4">
                  <h2 className="text-base font-extrabold text-slate-900">Recent Student Attempts</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-5 py-3">Student</th>
                        <th className="px-5 py-3">Chapter & Test</th>
                        <th className="px-5 py-3">Score</th>
                        <th className="px-5 py-3">Result</th>
                        <th className="px-5 py-3 hidden sm:table-cell">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {overview?.recentAttempts.length ? (
                        overview.recentAttempts.map((att) => (
                          <tr key={att.id} className="hover:bg-slate-50/70">
                            <td className="px-5 py-3">
                              <p className="font-bold text-slate-900">{att.student_name}</p>
                              <p className="text-xs text-slate-500">{att.student_email}</p>
                            </td>
                            <td className="px-5 py-3">
                              <p className="font-semibold text-slate-800">
                                {att.chapter_number === 0
                                  ? att.chapter_title
                                  : `Ch ${att.chapter_number}: ${att.chapter_title}`}
                              </p>
                              {att.test_title && (
                                <p className="text-xs text-slate-500">{att.test_title}</p>
                              )}
                            </td>
                            <td className="px-5 py-3 font-extrabold text-slate-900">
                              {att.score_percentage}% ({att.correct_count}/{att.total_questions})
                            </td>
                            <td className="px-5 py-3">
                              <span
                                className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                                  att.passed ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                                }`}
                              >
                                {att.passed ? 'Passed' : 'Failed'}
                              </span>
                            </td>
                            <td className="px-5 py-3 text-xs text-slate-500 hidden sm:table-cell">
                              {att.completed_at ? new Date(att.completed_at).toLocaleString() : '-'}
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan={5} className="px-5 py-8 text-center text-sm text-slate-500">
                            No completed student attempts yet.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : selectedChapter ? (
            /* ---------------- CHAPTER STUDIO VIEW ---------------- */
            <div className="space-y-5">
              {/* Chapter Header */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-lg bg-[#003764] px-2.5 py-1 text-xs font-extrabold text-white">
                        Chapter {selectedChapter.chapter_number}
                      </span>
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                        {selectedChapter.syllabus_version}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          selectedChapter.is_published
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {selectedChapter.is_published ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <h1 className="mt-2.5 text-xl sm:text-2xl font-extrabold text-slate-900">
                      {selectedChapter.title}
                    </h1>
                    {selectedChapter.description && (
                      <p className="mt-1 text-sm text-slate-500">{selectedChapter.description}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleToggleChapterPublish(selectedChapter)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      {selectedChapter.is_published ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      {selectedChapter.is_published ? 'Unpublish' : 'Publish'}
                    </button>
                    <button
                      onClick={() => setChapterModal({ open: true, editing: selectedChapter })}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteChapter(selectedChapter)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Chapter Section Tabs */}
                <div className="mt-5 flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                  <ChapterTabButton
                    active={chapterTab === 'tests'}
                    onClick={() => setChapterTab('tests')}
                    icon={ClipboardList}
                    label="Mock Tests"
                    count={tests.length}
                  />
                  <ChapterTabButton
                    active={chapterTab === 'syllabus'}
                    onClick={() => setChapterTab('syllabus')}
                    icon={BookOpen}
                    label="Syllabus"
                    count={CTFL_V4_SYLLABUS[selectedChapter.chapter_number]?.sections.length ?? 0}
                  />
                  <ChapterTabButton
                    active={chapterTab === 'materials'}
                    onClick={() => setChapterTab('materials')}
                    icon={FileText}
                    label="Materials"
                    count={materialItems.length}
                  />
                  <ChapterTabButton
                    active={chapterTab === 'videos'}
                    onClick={() => setChapterTab('videos')}
                    icon={Video}
                    label="Reference Videos"
                    count={videoItems.length}
                  />
                </div>
              </div>

              {/* Tab Content */}
              {chapterTab === 'tests' && (
                <div className="space-y-5">
                  {/* Tests List Header */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                      <div>
                        <h2 className="text-base font-extrabold text-slate-900">
                          Tests in Chapter {selectedChapter.chapter_number}
                        </h2>
                        <p className="text-xs text-slate-500">
                          Create as many mock tests as needed under this chapter and manage each test's questions.
                        </p>
                      </div>
                      <button
                        onClick={() => setTestModal({ open: true, editing: null })}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#003764] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#002647] cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                        Create Test
                      </button>
                    </div>

                    {tests.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center">
                        <p className="text-sm font-semibold text-slate-600">No tests created under this chapter yet.</p>
                        <button
                          onClick={() => setTestModal({ open: true, editing: null })}
                          className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#003764] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Create First Test
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {tests.map((t) => (
                          <div
                            key={t.id}
                            className="rounded-xl border border-slate-200 p-4 transition hover:border-slate-300"
                          >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <span
                                    className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                      t.is_published
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'bg-slate-100 text-slate-500'
                                    }`}
                                  >
                                    {t.is_published ? 'Published' : 'Draft'}
                                  </span>
                                  <h3 className="mt-1.5 truncate text-sm font-bold text-slate-900">
                                    {t.title}
                                  </h3>
                                </div>
                                <div className="flex items-center gap-0.5" onClick={(e) => e.stopPropagation()}>
                                  <button
                                    onClick={() => handleToggleTestPublish(t)}
                                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                                    title={t.is_published ? 'Unpublish' : 'Publish'}
                                  >
                                    {t.is_published ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                                  </button>
                                  <button
                                    onClick={() => setTestModal({ open: true, editing: t })}
                                    className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-[#003764]"
                                    title="Edit Test"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteTest(t)}
                                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                    title="Delete Test"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>
                              <div className="mt-2.5 flex items-center gap-3 text-xs text-slate-500 font-medium">
                                <span>{t.question_count} Qs</span>
                                <span className="inline-flex items-center gap-1">
                                  <Clock className="h-3 w-3 text-[#C10230]" />
                                  {t.duration_minutes}m
                                </span>
                                <span>Pass {t.pass_percentage}%</span>
                              </div>

                              <div className="mt-3.5 pt-3 border-t border-slate-100">
                                <button
                                  onClick={() => setQuestionManagerTest(t)}
                                  className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#003764]/10 px-3 py-2 text-xs font-bold text-[#003764] hover:bg-[#003764] hover:text-white transition cursor-pointer"
                                >
                                  <ClipboardList className="h-3.5 w-3.5" />
                                  Question Management
                                </button>
                              </div>
                            </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {chapterTab === 'syllabus' && (
                <SyllabusTreeView
                  chapterNumber={selectedChapter.chapter_number}
                  chapterTitle={selectedChapter.title}
                />
              )}

              {chapterTab === 'materials' && (
                <ResourceSection
                  title="Study Materials & Notes"
                  subtitle="Attach PDF guides, cheat sheets, or external reading links for this chapter."
                  addLabel="Add Material"
                  items={materialItems}
                  emptyText="No study materials added for this chapter yet."
                  onAdd={() => setResourceModal({ open: true, type: 'material', editing: null })}
                  onEdit={(item) => setResourceModal({ open: true, type: 'material', editing: item })}
                  onDelete={handleDeleteResource}
                />
              )}

              {chapterTab === 'videos' && (
                <ResourceSection
                  title="Reference Videos"
                  subtitle="Add YouTube or video lecture links to help students master this chapter."
                  addLabel="Add Video"
                  items={videoItems}
                  emptyText="No reference videos added for this chapter yet."
                  onAdd={() => setResourceModal({ open: true, type: 'video', editing: null })}
                  onEdit={(item) => setResourceModal({ open: true, type: 'video', editing: item })}
                  onDelete={handleDeleteResource}
                />
              )}
            </div>
          ) : null}
        </main>
      </div>

      {/* Modals */}
      {chapterModal.open && (
        <ChapterModal
          editing={chapterModal.editing}
          nextChapterNumber={chapters.length + 1}
          onClose={() => setChapterModal({ open: false, editing: null })}
          onSaved={async () => {
            setChapterModal({ open: false, editing: null });
            await loadOverviewAndChapters();
          }}
        />
      )}

      {testModal.open && selectedChapter && (
        <TestModal
          chapterId={selectedChapter.id}
          nextTestNumber={tests.length + 1}
          editing={testModal.editing}
          onClose={() => setTestModal({ open: false, editing: null })}
          onSaved={async () => {
            setTestModal({ open: false, editing: null });
            await loadOverviewAndChapters();
            await loadChapterDetails(selectedChapter.id, true);
          }}
        />
      )}

      {questionModal.open && selectedTestId && selectedChapter && (
        <QuestionModal
          testId={selectedTestId}
          editing={questionModal.editing}
          onClose={() => setQuestionModal({ open: false, editing: null })}
          onSaved={async () => {
            setQuestionModal({ open: false, editing: null });
            const qRes = await apiFetch<{ questions: Question[] }>(
              `/api/admin/tests/${selectedTestId}/questions`
            );
            setQuestions(qRes.questions);
            await loadOverviewAndChapters();
            await loadChapterDetails(selectedChapter.id, true);
          }}
        />
      )}

      {questionManagerTest && selectedChapter && (
        <QuestionManagementModal
          test={questionManagerTest}
          onClose={() => setQuestionManagerTest(null)}
          onUpdated={async () => {
            await loadOverviewAndChapters();
            await loadChapterDetails(selectedChapter.id, true);
          }}
        />
      )}

      {resourceModal.open && selectedChapter && (
        <ResourceModal
          chapterId={selectedChapter.id}
          type={resourceModal.type}
          editing={resourceModal.editing}
          onClose={() => setResourceModal({ open: false, type: 'material', editing: null })}
          onSaved={async () => {
            setResourceModal({ open: false, type: 'material', editing: null });
            await loadOverviewAndChapters();
            await loadChapterDetails(selectedChapter.id, true);
          }}
        />
      )}
    </div>
  );
}

function ChapterTabButton({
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

function SyllabusTreeView({
  chapterNumber,
  chapterTitle,
}: {
  chapterNumber: number;
  chapterTitle: string;
}) {
  const syllabus = CTFL_V4_SYLLABUS[chapterNumber];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <span className="inline-block rounded-md bg-[#003764]/10 px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[#003764]">
            Official ISTQB® CTFL v4.0 Syllabus
          </span>
          <h2 className="mt-1.5 text-lg font-extrabold text-slate-900">
            {chapterNumber}. {syllabus?.title || chapterTitle}
          </h2>
        </div>
      </div>

      {!syllabus ? (
        <div className="rounded-xl border border-dashed border-slate-200 p-8 text-center">
          <p className="text-sm font-semibold text-slate-600">
            Official syllabus structure for Chapter {chapterNumber} has not been added yet.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {syllabus.sections.map((section) => (
            <div
              key={section.code}
              className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
            >
              <div className="flex items-center gap-2.5">
                <span className="rounded-lg bg-[#003764] px-2.5 py-1 text-xs font-extrabold text-white">
                  {section.code}
                </span>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">{section.title}</h3>
              </div>

              {section.subtopics && section.subtopics.length > 0 && (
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
          ))}
        </div>
      )}
    </div>
  );
}

function ResourceSection({
  title,
  subtitle,
  addLabel,
  items,
  emptyText,
  onAdd,
  onEdit,
  onDelete,
}: {
  title: string;
  subtitle: string;
  addLabel: string;
  items: ChapterResource[];
  emptyText: string;
  onAdd: () => void;
  onEdit: (item: ChapterResource) => void;
  onDelete: (id: number) => void;
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-base font-extrabold text-slate-900">{title}</h2>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        <button
          onClick={onAdd}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#003764] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#002647] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          {addLabel}
        </button>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 p-10 text-center">
          <p className="text-sm font-semibold text-slate-600">{emptyText}</p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-start justify-between gap-4 rounded-xl border border-slate-200 p-4 hover:border-slate-300"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
                {item.content && (
                  <p className="whitespace-pre-line text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {item.content}
                  </p>
                )}
                {item.url && (
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 pt-1 text-xs font-bold text-[#003764] hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    {item.url}
                  </a>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => onEdit(item)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#003764]"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                <button
                  onClick={() => onDelete(item.id)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  accent,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
  accent: 'navy' | 'red' | 'emerald' | 'amber';
}) {
  const colors = {
    navy: 'bg-[#003764]/10 text-[#003764]',
    red: 'bg-[#C10230]/10 text-[#C10230]',
    emerald: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
  }[accent];

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex items-center gap-3.5">
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${colors}`}>
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <p className="text-xl font-extrabold text-slate-900">{value}</p>
        <p className="text-xs font-medium text-slate-500">{label}</p>
      </div>
    </div>
  );
}

function ChapterModal({
  editing,
  nextChapterNumber,
  onClose,
  onSaved,
}: {
  editing: Chapter | null;
  nextChapterNumber: number;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [chapterNumber, setChapterNumber] = useState(editing?.chapter_number ?? nextChapterNumber);
  const [title, setTitle] = useState(editing?.title ?? '');
  const [description, setDescription] = useState(editing?.description ?? '');
  const [syllabusVersion, setSyllabusVersion] = useState(editing?.syllabus_version ?? 'CTFL v4.0');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        chapter_number: Number(chapterNumber),
        title,
        description,
        syllabus_version: syllabusVersion,
      };
      if (editing) {
        await apiFetch(`/api/admin/chapters/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch('/api/admin/chapters', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save chapter');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <h3 className="text-lg font-extrabold text-slate-900">
            {editing ? 'Edit Chapter' : 'Create New Chapter'}
          </h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">{error}</div>}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Chapter #</label>
              <input
                type="number"
                min={1}
                required
                value={chapterNumber}
                onChange={(e) => setChapterNumber(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003764]"
              />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-bold text-slate-700 mb-1">Syllabus</label>
              <input
                type="text"
                required
                value={syllabusVersion}
                onChange={(e) => setSyllabusVersion(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003764]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Chapter Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003764]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003764]"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-xl bg-[#003764] px-5 py-2 text-xs font-bold text-white cursor-pointer">
              {saving ? 'Saving...' : 'Save Chapter'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function TestModal({
  chapterId,
  nextTestNumber,
  editing,
  onClose,
  onSaved,
}: {
  chapterId: number;
  nextTestNumber: number;
  editing: MockTest | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(editing?.title ?? `Mock Test ${nextTestNumber}`);
  const [description, setDescription] = useState(editing?.description ?? '');
  const [durationMinutes, setDurationMinutes] = useState(editing?.duration_minutes ?? 15);
  const [passPercentage, setPassPercentage] = useState(editing?.pass_percentage ?? 65);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        title,
        description,
        duration_minutes: Number(durationMinutes),
        pass_percentage: Number(passPercentage),
      };
      if (editing) {
        await apiFetch(`/api/admin/tests/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
      } else {
        await apiFetch(`/api/admin/chapters/${chapterId}/tests`, { method: 'POST', body: JSON.stringify(payload) });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save test');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <h3 className="text-lg font-extrabold text-slate-900">{editing ? 'Edit Mock Test' : 'Create Mock Test'}</h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">{error}</div>}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Test Title</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003764]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003764]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Timer (Minutes)</label>
              <input
                type="number"
                min={1}
                max={180}
                required
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003764]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Pass Mark (%)</label>
              <input
                type="number"
                min={1}
                max={100}
                required
                value={passPercentage}
                onChange={(e) => setPassPercentage(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003764]"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-xl bg-[#003764] px-5 py-2 text-xs font-bold text-white cursor-pointer">
              {saving ? 'Saving...' : 'Save Test'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ResourceModal({
  chapterId,
  type,
  editing,
  onClose,
  onSaved,
}: {
  chapterId: number;
  type: 'material' | 'video';
  editing: ChapterResource | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [title, setTitle] = useState(editing?.title ?? '');
  const [content, setContent] = useState(editing?.content ?? '');
  const [url, setUrl] = useState(editing?.url ?? '');
  const [sourceMode, setSourceMode] = useState<'file' | 'url'>(
    type === 'material' && !editing ? 'file' : 'url'
  );
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const labelMap = {
    material: 'Study Material',
    video: 'Reference Video',
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (type === 'material' && sourceMode === 'file' && !editing) {
        if (!selectedFile) {
          setError('Please choose a local file to upload.');
          setSaving(false);
          return;
        }
        const formData = new FormData();
        formData.append('file', selectedFile);
        formData.append('title', title.trim() || selectedFile.name);
        formData.append('content', content);
        await apiFetch(`/api/admin/chapters/${chapterId}/materials/upload`, {
          method: 'POST',
          body: formData,
        });
      } else {
        const payload = { type, title, content, url };
        if (editing) {
          await apiFetch(`/api/admin/resources/${editing.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        } else {
          await apiFetch(`/api/admin/chapters/${chapterId}/resources`, { method: 'POST', body: JSON.stringify(payload) });
        }
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save resource');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <h3 className="text-lg font-extrabold text-slate-900">
            {editing ? `Edit ${labelMap[type]}` : `Add ${labelMap[type]}`}
          </h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">{error}</div>}

          {type === 'material' && !editing && (
            <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setSourceMode('file')}
                className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                  sourceMode === 'file' ? 'bg-white text-[#003764] shadow-xs' : 'text-slate-600'
                }`}
              >
                Upload Local File
              </button>
              <button
                type="button"
                onClick={() => setSourceMode('url')}
                className={`rounded-lg py-2 text-xs font-bold transition cursor-pointer ${
                  sourceMode === 'url' ? 'bg-white text-[#003764] shadow-xs' : 'text-slate-600'
                }`}
              >
                External Link (URL)
              </button>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Title</label>
            <input
              type="text"
              required={sourceMode === 'url' || Boolean(editing)}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                type === 'video'
                  ? 'e.g., 7 Testing Principles Explained'
                  : 'e.g., Chapter 1 Quick Revision PDF (optional if uploading file)'
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003764]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Description / Notes</label>
            <textarea
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003764]"
            />
          </div>

          {type === 'material' && sourceMode === 'file' && !editing ? (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Select Local File (PDF, DOCX, PPTX, TXT, Images — max 25MB)
              </label>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-center hover:border-[#003764]/60 hover:bg-slate-100/70 transition">
                <Upload className="h-6 w-6 text-[#003764]" />
                <span className="mt-2 text-xs font-bold text-slate-700">
                  {selectedFile ? selectedFile.name : 'Click to browse a file from your computer'}
                </span>
                {selectedFile && (
                  <span className="mt-0.5 text-[11px] text-slate-500">
                    {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                  </span>
                )}
                <input
                  type="file"
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.txt,.md,.csv,.xlsx,.png,.jpg,.jpeg,.webp"
                  onChange={(e) => {
                    const f = e.target.files?.[0] || null;
                    setSelectedFile(f);
                    if (f && !title) setTitle(f.name);
                  }}
                  className="hidden"
                />
              </label>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {type === 'video' ? 'Video URL (YouTube / Vimeo / Drive)' : 'Material Link (PDF / Docs / URL)'}
              </label>
              <input
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003764]"
              />
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-xl bg-[#003764] px-5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-60">
              {saving ? 'Uploading...' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function QuestionModal({
  testId,
  editing,
  onClose,
  onSaved,
}: {
  testId: number;
  editing: Question | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [questionText, setQuestionText] = useState(editing?.question_text ?? '');
  const [optionA, setOptionA] = useState(editing?.option_a ?? '');
  const [optionB, setOptionB] = useState(editing?.option_b ?? '');
  const [optionC, setOptionC] = useState(editing?.option_c ?? '');
  const [optionD, setOptionD] = useState(editing?.option_d ?? '');
  const [correctOption, setCorrectOption] = useState<'A' | 'B' | 'C' | 'D'>(
    editing?.correct_option ?? 'A'
  );
  const [kLevel, setKLevel] = useState(editing?.k_level ?? 'K2');
  const [explanation, setExplanation] = useState(editing?.explanation ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload = {
        question_text: questionText,
        option_a: optionA,
        option_b: optionB,
        option_c: optionC,
        option_d: optionD,
        correct_option: correctOption,
        k_level: kLevel,
        explanation,
      };
      if (editing) {
        await apiFetch(`/api/admin/questions/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiFetch(`/api/admin/tests/${testId}/questions`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save question');
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <h3 className="text-lg font-extrabold text-slate-900">
            {editing ? 'Edit Question' : 'Add New Question'}
          </h3>
          <button onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && <div className="rounded-xl bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700">{error}</div>}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Question Text</label>
            <textarea
              rows={3}
              required
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003764]"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['A', 'B', 'C', 'D'] as const).map((opt) => {
              const val = opt === 'A' ? optionA : opt === 'B' ? optionB : opt === 'C' ? optionC : optionD;
              const setter =
                opt === 'A' ? setOptionA : opt === 'B' ? setOptionB : opt === 'C' ? setOptionC : setOptionD;
              return (
                <div key={opt}>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Option {opt}</label>
                  <input
                    type="text"
                    required
                    value={val}
                    onChange={(e) => setter(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003764]"
                  />
                </div>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Correct Option</label>
              <select
                value={correctOption}
                onChange={(e) => setCorrectOption(e.target.value as 'A' | 'B' | 'C' | 'D')}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003764]"
              >
                <option value="A">Option A</option>
                <option value="B">Option B</option>
                <option value="C">Option C</option>
                <option value="D">Option D</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Cognitive Level</label>
              <select
                value={kLevel}
                onChange={(e) => setKLevel(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003764]"
              >
                <option value="K1">K1 (Remember)</option>
                <option value="K2">K2 (Understand)</option>
                <option value="K3">K3 (Apply)</option>
                <option value="K4">K4 (Analyze)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Explanation</label>
            <textarea
              rows={2}
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003764]"
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-xl bg-[#003764] px-5 py-2 text-xs font-bold text-white cursor-pointer">
              {saving ? 'Saving...' : 'Save Question'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function QuestionManagementModal({
  test,
  onClose,
  onUpdated,
}: {
  test: MockTest;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}) {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [selectedId, setSelectedId] = useState<number | 'new' | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [questionText, setQuestionText] = useState('');
  const [optionA, setOptionA] = useState('');
  const [optionB, setOptionB] = useState('');
  const [optionC, setOptionC] = useState('');
  const [optionD, setOptionD] = useState('');
  const [correctOption, setCorrectOption] = useState<'A' | 'B' | 'C' | 'D'>('A');
  const [kLevel, setKLevel] = useState('K2');
  const [explanation, setExplanation] = useState('');

  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const loadQuestions = async (keepSelection = true) => {
    try {
      const res = await apiFetch<{ questions: Question[] }>(`/api/admin/tests/${test.id}/questions`);
      const ordered = [...res.questions].reverse();
      setQuestions(ordered);

      if (ordered.length > 0) {
        if (keepSelection && typeof selectedId === 'number' && ordered.some((q) => q.id === selectedId)) {
          return;
        }
        setSelectedId(ordered[0].id);
      } else {
        setSelectedId('new');
      }
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load questions',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQuestions(false);
  }, [test.id]);

  useEffect(() => {
    if (selectedId === 'new') {
      setQuestionText('');
      setOptionA('');
      setOptionB('');
      setOptionC('');
      setOptionD('');
      setCorrectOption('A');
      setKLevel('K2');
      setExplanation('');
      return;
    }
    const q = questions.find((item) => item.id === selectedId);
    if (q) {
      setQuestionText(q.question_text);
      setOptionA(q.option_a);
      setOptionB(q.option_b);
      setOptionC(q.option_c);
      setOptionD(q.option_d);
      setCorrectOption(q.correct_option);
      setKLevel(q.k_level);
      setExplanation(q.explanation || '');
    }
  }, [selectedId, questions]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    const payload = {
      question_text: questionText,
      option_a: optionA,
      option_b: optionB,
      option_c: optionC,
      option_d: optionD,
      correct_option: correctOption,
      k_level: kLevel,
      explanation,
    };

    try {
      if (selectedId === 'new') {
        const res = await apiFetch<{ question: Question }>(`/api/admin/tests/${test.id}/questions`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        await loadQuestions(false);
        setSelectedId(res.question.id);
        setStatusMsg({ type: 'success', text: 'New question added.' });
      } else if (typeof selectedId === 'number') {
        await apiFetch(`/api/admin/questions/${selectedId}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        await loadQuestions(true);
        setStatusMsg({ type: 'success', text: 'Question updated successfully.' });
      }
      await onUpdated();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'Save failed' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (typeof selectedId !== 'number') return;
    if (!window.confirm('Delete this question?')) return;
    setStatusMsg(null);
    try {
      await apiFetch(`/api/admin/questions/${selectedId}`, { method: 'DELETE' });
      const remaining = questions.filter((q) => q.id !== selectedId);
      setQuestions(remaining);
      setSelectedId(remaining.length > 0 ? remaining[0].id : 'new');
      setStatusMsg({ type: 'success', text: 'Question deleted.' });
      await onUpdated();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'Delete failed' });
    }
  };

  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setStatusMsg(null);
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await apiFetch<{ importedCount: number; skippedCount: number }>(
        `/api/admin/tests/${test.id}/upload`,
        { method: 'POST', body: formData }
      );
      await loadQuestions(true);
      await onUpdated();
      setStatusMsg({
        type: 'success',
        text: `Imported ${res.importedCount} question(s)${res.skippedCount ? ` (${res.skippedCount} skipped)` : ''}.`,
      });
    } catch (err) {
      setStatusMsg({ type: 'error', text: err instanceof Error ? err.message : 'Upload failed' });
    } finally {
      setUploading(false);
      if (csvInputRef.current) csvInputRef.current.value = '';
    }
  };

  const filtered = questions.filter(
    (q) =>
      q.question_text.toLowerCase().includes(search.toLowerCase()) ||
      q.k_level.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-5 backdrop-blur-xs">
      <div className="flex h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3.5">
          <div>
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#003764]">
              Question Management
            </span>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              {test.title} ({questions.length} Questions)
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,.json"
              onChange={handleCsvUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#003764] bg-white px-3 py-1.5 text-xs font-bold text-[#003764] hover:bg-[#003764]/5 cursor-pointer disabled:opacity-60"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploading ? 'Uploading...' : 'Upload CSV / JSON'}
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedId('new');
                setStatusMsg(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C10230] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#9B0226] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              New Question
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body: Left Side Nav + Right Editor */}
        <div className="flex flex-1 flex-col md:flex-row overflow-hidden">
          {/* Left Side Nav */}
          <aside className="w-full md:w-80 shrink-0 border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50/70 flex flex-col max-h-56 md:max-h-none">
            <div className="p-3 border-b border-slate-200">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter questions..."
                  className="w-full rounded-lg border border-slate-200 bg-white pl-8 pr-3 py-1.5 text-xs outline-none focus:border-[#003764]"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
              {loading ? (
                <p className="p-4 text-center text-xs text-slate-400">Loading questions...</p>
              ) : filtered.length === 0 ? (
                <p className="p-4 text-center text-xs text-slate-400">No questions found.</p>
              ) : (
                filtered.map((q) => {
                  const num = questions.findIndex((item) => item.id === q.id) + 1;
                  const active = selectedId === q.id;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(q.id);
                        setStatusMsg(null);
                      }}
                      className={`w-full rounded-xl border p-2.5 text-left transition cursor-pointer ${
                        active
                          ? 'border-[#003764] bg-white shadow-xs ring-1 ring-[#003764]/20'
                          : 'border-transparent hover:bg-white hover:border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${
                            active ? 'bg-[#003764] text-white' : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          Q{num}
                        </span>
                        <div className="flex items-center gap-1">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
                            {q.k_level}
                          </span>
                          <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                            Ans: {q.correct_option}
                          </span>
                        </div>
                      </div>
                      <p className="mt-1.5 line-clamp-2 text-xs font-medium text-slate-800">
                        {q.question_text}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* Right Editor */}
          <div className="flex-1 overflow-y-auto p-5 sm:p-6">
            {statusMsg && (
              <div
                className={`mb-4 flex items-center justify-between rounded-xl border px-4 py-2.5 text-xs font-semibold ${
                  statusMsg.type === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                <span>{statusMsg.text}</span>
                <button type="button" onClick={() => setStatusMsg(null)}>
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-extrabold text-[#003764]">
                  {selectedId === 'new'
                    ? 'Create New Question'
                    : `Editing Question #${questions.findIndex((q) => q.id === selectedId) + 1}`}
                </h4>
                {typeof selectedId === 'number' && (
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Question
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Question Text</label>
                <textarea
                  rows={3}
                  required
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#003764]"
                />
              </div>

              {/* Options + Direct Correct Answer Marking */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-2">
                  Answer Options (click the badge to mark the right answer)
                </label>
                <div className="space-y-2.5">
                  {(['A', 'B', 'C', 'D'] as const).map((opt) => {
                    const val =
                      opt === 'A' ? optionA : opt === 'B' ? optionB : opt === 'C' ? optionC : optionD;
                    const setter =
                      opt === 'A'
                        ? setOptionA
                        : opt === 'B'
                        ? setOptionB
                        : opt === 'C'
                        ? setOptionC
                        : setOptionD;
                    const isRight = correctOption === opt;

                    return (
                      <div
                        key={opt}
                        className={`flex items-center gap-2.5 rounded-xl border p-2 transition ${
                          isRight ? 'border-emerald-300 bg-emerald-50/40' : 'border-slate-200 bg-white'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setCorrectOption(opt)}
                          title={`Mark Option ${opt} as correct answer`}
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold transition cursor-pointer ${
                            isRight
                              ? 'bg-emerald-600 text-white shadow-xs'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          {opt}
                        </button>
                        <input
                          type="text"
                          required
                          value={val}
                          onChange={(e) => setter(e.target.value)}
                          placeholder={`Option ${opt}`}
                          className="flex-1 bg-transparent text-sm outline-none"
                        />
                        {isRight && (
                          <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-emerald-800">
                            Correct Answer
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Cognitive Level</label>
                  <select
                    value={kLevel}
                    onChange={(e) => setKLevel(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-[#003764]"
                  >
                    <option value="K1">K1 (Remember)</option>
                    <option value="K2">K2 (Understand)</option>
                    <option value="K3">K3 (Apply)</option>
                    <option value="K4">K4 (Analyze)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Explanation (shown to students immediately after answering)
                </label>
                <textarea
                  rows={3}
                  value={explanation}
                  onChange={(e) => setExplanation(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-[#003764]"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#003764] px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#002647] disabled:opacity-60 cursor-pointer"
                >
                  {saving ? 'Saving...' : selectedId === 'new' ? 'Create Question' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
