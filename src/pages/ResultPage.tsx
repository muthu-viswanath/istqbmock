import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, XCircle, Award, Clock, RotateCcw, Target } from 'lucide-react';
import { apiFetch } from '../api';
import type { AttemptQuestionItem, ChapterBreakdownItem, TestAttempt } from '../types';

export function ResultPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();

  const [attempt, setAttempt] = useState<TestAttempt | null>(null);
  const [items, setItems] = useState<AttemptQuestionItem[]>([]);
  const [chapterBreakdown, setChapterBreakdown] = useState<ChapterBreakdownItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!attemptId) return;
    apiFetch<{
      attempt: TestAttempt;
      items: AttemptQuestionItem[];
      chapterBreakdown?: ChapterBreakdownItem[];
    }>(`/api/student/attempts/${attemptId}`)
      .then((res) => {
        if (res.attempt.status === 'in_progress') {
          navigate(`/exam/${attemptId}`, { replace: true });
          return;
        }
        setAttempt(res.attempt);
        setItems(res.items);
        setChapterBreakdown(res.chapterBreakdown || []);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load results'))
      .finally(() => setLoading(false));
  }, [attemptId, navigate]);

  const handleRetake = async () => {
    if (!attempt) return;
    const endpoint =
      attempt.exam_mode === 'simulator' && attempt.simulator_number
        ? `/api/student/simulators/${attempt.simulator_number}/start`
        : attempt.test_id
        ? `/api/student/tests/${attempt.test_id}/start`
        : `/api/student/chapters/${attempt.chapter_id}/start`;
    const res = await apiFetch<{ attemptId: number }>(endpoint, {
      method: 'POST',
    });
    navigate(`/exam/${res.attemptId}`);
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="animate-pulse space-y-6">
          <div className="h-44 rounded-2xl bg-slate-200" />
          <div className="h-64 rounded-2xl bg-slate-200" />
        </div>
      </div>
    );
  }

  if (error || !attempt) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center">
        <p className="font-bold text-rose-600">{error || 'Results not found'}</p>
        <button
          onClick={() => navigate('/dashboard')}
          className="mt-4 rounded-xl bg-[#003764] px-4 py-2.5 text-sm font-bold text-white"
        >
          Back to Dashboard
        </button>
      </div>
    );
  }

  const passed = attempt.passed === 1;

  return (
    <main className="mx-auto max-w-4xl px-4 py-6 sm:px-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          onClick={() => navigate('/dashboard')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Mock Tests
        </button>

        <button
          onClick={handleRetake}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#003764] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#002647] cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Retake Chapter Test
        </button>
      </div>

      {/* Score Summary Card */}
      <section
        className={`relative overflow-hidden rounded-2xl p-6 sm:p-8 text-white shadow-lg ${
          passed
            ? 'bg-gradient-to-br from-emerald-700 via-emerald-800 to-[#003764]'
            : 'bg-gradient-to-br from-[#C10230] via-[#9B0226] to-[#003764]'
        }`}
      >
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
              <Award className="h-4 w-4" />
              {passed ? 'PASSED' : 'NEEDS REVIEW'} • Pass Mark {attempt.pass_percentage}%
            </div>
            <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold">
              {attempt.exam_mode === 'simulator'
                ? attempt.chapter_title
                : `Chapter ${attempt.chapter_number}: ${attempt.chapter_title}`}
            </h1>
            {attempt.status === 'timed_out' && (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-amber-200">
                <Clock className="h-3.5 w-3.5" />
                Auto-submitted when timer expired
              </p>
            )}
          </div>

          <div className="flex items-center gap-4 rounded-2xl bg-white/15 px-6 py-4 backdrop-blur-sm">
            <div className="text-center">
              <p className="text-3xl sm:text-4xl font-extrabold">{attempt.score_percentage}%</p>
              <p className="text-xs font-medium text-white/80">
                {attempt.correct_count} / {attempt.total_questions} Correct
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Chapter-by-Chapter Breakdown (for Final Exam Simulators) */}
      {chapterBreakdown.length > 1 && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Target className="h-5 w-5 text-[#003764]" />
              <h2 className="text-base font-extrabold text-slate-900">
                Chapter-by-Chapter Performance Breakdown
              </h2>
            </div>
            <span className="text-xs font-semibold text-slate-500">65% Pass Target</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {chapterBreakdown.map((ch) => {
              const strong = ch.percentage >= 65;
              return (
                <div key={ch.chapter_number} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-slate-900 truncate">
                      Ch {ch.chapter_number}: {ch.chapter_title}
                    </span>
                    <span
                      className={`shrink-0 font-extrabold ${
                        strong ? 'text-emerald-700' : 'text-[#C10230]'
                      }`}
                    >
                      {ch.correct_count}/{ch.total_questions} ({ch.percentage}%)
                    </span>
                  </div>
                  <div className="relative mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-slate-500/70 z-10"
                      style={{ left: '65%' }}
                    />
                    <div
                      className={`h-full rounded-full ${strong ? 'bg-emerald-500' : 'bg-[#C10230]'}`}
                      style={{ width: `${ch.percentage}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Detailed Answer Review */}
      <section className="space-y-4">
        <h2 className="text-lg font-extrabold text-slate-900">Detailed Question Review</h2>

        {items.map((q, idx) => {
          const isCorrect = q.is_correct === 1;
          const options: Array<{ key: 'A' | 'B' | 'C' | 'D'; text: string }> = [
            { key: 'A', text: q.option_a },
            { key: 'B', text: q.option_b },
            { key: 'C', text: q.option_c },
            { key: 'D', text: q.option_d },
          ];

          return (
            <article
              key={q.question_id}
              className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-extrabold text-slate-800">
                    Q{idx + 1}
                  </span>
                  <span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-500">
                    {q.k_level}
                  </span>
                </div>

                {isCorrect ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Correct
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">
                    <XCircle className="h-3.5 w-3.5" />
                    {q.selected_option ? 'Incorrect' : 'Unanswered'}
                  </span>
                )}
              </div>

              <h3 className="mt-4 text-sm sm:text-base font-bold text-slate-900 leading-relaxed">
                {q.question_text}
              </h3>

              <div className="mt-4 space-y-2">
                {options.map((opt) => {
                  const isRight = q.correct_option === opt.key;
                  const isPicked = q.selected_option === opt.key;

                  let style = 'border-slate-200 bg-white text-slate-700';
                  if (isRight) {
                    style = 'border-emerald-300 bg-emerald-50/80 text-emerald-950 font-semibold';
                  } else if (isPicked && !isRight) {
                    style = 'border-rose-300 bg-rose-50/80 text-rose-950';
                  }

                  return (
                    <div
                      key={opt.key}
                      className={`flex items-start gap-3 rounded-xl border px-3.5 py-2.5 text-sm ${style}`}
                    >
                      <span className="font-extrabold">{opt.key}.</span>
                      <span className="flex-1">{opt.text}</span>
                      {isRight && (
                        <span className="text-[11px] font-extrabold uppercase text-emerald-700">
                          Correct
                        </span>
                      )}
                      {isPicked && !isRight && (
                        <span className="text-[11px] font-extrabold uppercase text-rose-700">
                          Your Choice
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {q.explanation && (
                <div className="mt-4 rounded-xl bg-slate-50 p-3.5 text-xs sm:text-sm text-slate-700 border border-slate-100">
                  <span className="font-extrabold text-[#003764]">Explanation: </span>
                  {q.explanation}
                </div>
              )}
            </article>
          );
        })}
      </section>
    </main>
  );
}
