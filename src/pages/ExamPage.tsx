import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Clock,
  Flag,
  ChevronLeft,
  ChevronRight,
  Send,
  LayoutGrid,
  X,
  AlertTriangle,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { apiFetch } from '../api';
import type { AttemptQuestionItem, TestAttempt } from '../types';

function formatTime(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${String(hrs).padStart(2, '0')}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function ExamPage() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const navigate = useNavigate();

  const [attempt, setAttempt] = useState<TestAttempt | null>(null);
  const [items, setItems] = useState<AttemptQuestionItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [showMobilePalette, setShowMobilePalette] = useState(false);
  const [answerFeedback, setAnswerFeedback] = useState<{
    selectedOption: 'A' | 'B' | 'C' | 'D';
    isCorrect: boolean;
    correctOption: 'A' | 'B' | 'C' | 'D';
    explanation: string;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const autoSubmittedRef = useRef(false);

  const handleSubmit = useCallback(async () => {
    if (!attemptId || submitting) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/student/attempts/${attemptId}/submit`, { method: 'POST' });
      navigate(`/results/${attemptId}`, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit test');
      setSubmitting(false);
    }
  }, [attemptId, navigate, submitting]);

  useEffect(() => {
    if (!attemptId) return;
    apiFetch<{ attempt: TestAttempt; remainingSeconds: number; items: AttemptQuestionItem[] }>(
      `/api/student/attempts/${attemptId}`
    )
      .then((res) => {
        if (res.attempt.status !== 'in_progress') {
          navigate(`/results/${attemptId}`, { replace: true });
          return;
        }
        setAttempt(res.attempt);
        setItems(res.items);
        setSecondsLeft(res.remainingSeconds);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Could not load test'))
      .finally(() => setLoading(false));
  }, [attemptId, navigate]);

  useEffect(() => {
    if (loading || !attempt || attempt.status !== 'in_progress') return;

    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            handleSubmit();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [loading, attempt, handleSubmit]);

  const currentQuestion = items[currentIndex];

  const handleSelectOption = async (option: 'A' | 'B' | 'C' | 'D') => {
    if (!currentQuestion || !attemptId) return;
    const prevOption = currentQuestion.selected_option;

    setItems((prev) =>
      prev.map((q, idx) => (idx === currentIndex ? { ...q, selected_option: option } : q))
    );

    try {
      const res = await apiFetch<{
        ok: boolean;
        feedback?: {
          isCorrect: boolean;
          correctOption: 'A' | 'B' | 'C' | 'D';
          explanation: string;
        } | null;
      }>(`/api/student/attempts/${attemptId}/answer`, {
        method: 'PUT',
        body: JSON.stringify({
          questionId: currentQuestion.question_id,
          selectedOption: option,
        }),
      });
      if (res.feedback) {
        setAnswerFeedback({
          selectedOption: option,
          isCorrect: res.feedback.isCorrect,
          correctOption: res.feedback.correctOption,
          explanation: res.feedback.explanation,
        });
      }
    } catch {
      setItems((prev) =>
        prev.map((q, idx) => (idx === currentIndex ? { ...q, selected_option: prevOption } : q))
      );
    }
  };

  const handleToggleFlag = async () => {
    if (!currentQuestion || !attemptId) return;
    const nextFlag = currentQuestion.is_flagged ? 0 : 1;

    setItems((prev) =>
      prev.map((q, idx) => (idx === currentIndex ? { ...q, is_flagged: nextFlag } : q))
    );

    try {
      await apiFetch(`/api/student/attempts/${attemptId}/answer`, {
        method: 'PUT',
        body: JSON.stringify({
          questionId: currentQuestion.question_id,
          isFlagged: Boolean(nextFlag),
        }),
      });
    } catch {
      // revert silently if failed
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="text-center">
          <img src="/istqb-logo.svg" alt="ISTQB" className="mx-auto h-12 w-auto animate-pulse" />
          <p className="mt-4 text-sm font-semibold text-slate-600">Preparing your mock exam...</p>
        </div>
      </div>
    );
  }

  if (error || !attempt || !currentQuestion) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md w-full rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm">
          <p className="text-base font-bold text-rose-600">{error || 'Exam not found'}</p>
          <button
            onClick={() => navigate('/dashboard')}
            className="mt-4 rounded-xl bg-[#003764] px-4 py-2.5 text-sm font-bold text-white cursor-pointer"
          >
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  const answeredCount = items.filter((i) => i.selected_option !== null).length;
  const unansweredCount = items.length - answeredCount;
  const flaggedCount = items.filter((i) => i.is_flagged === 1).length;

  const isCriticalTime = secondsLeft <= 60;
  const isWarningTime = secondsLeft > 60 && secondsLeft <= 120;

  const options: Array<{ key: 'A' | 'B' | 'C' | 'D'; text: string }> = [
    { key: 'A', text: currentQuestion.option_a },
    { key: 'B', text: currentQuestion.option_b },
    { key: 'C', text: currentQuestion.option_c },
    { key: 'D', text: currentQuestion.option_d },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Sticky Exam Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img src="/istqb-logo.svg" alt="ISTQB Logo" className="h-8 w-auto shrink-0" />
            <div className="min-w-0 border-l border-slate-200 pl-3">
              <p className="truncate text-xs sm:text-sm font-extrabold text-[#003764]">
                {attempt.exam_mode === 'simulator'
                  ? attempt.chapter_title
                  : `Ch ${attempt.chapter_number}: ${attempt.chapter_title}`}
              </p>
              <p className="text-[11px] font-medium text-slate-500">
                Question {currentIndex + 1} of {items.length}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Live Countdown Timer */}
            <div
              className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-extrabold tabular-nums transition-colors ${
                isCriticalTime
                  ? 'bg-[#C10230] text-white animate-pulse shadow-sm'
                  : isWarningTime
                  ? 'bg-amber-100 text-amber-900 border border-amber-300'
                  : 'bg-[#003764]/10 text-[#003764]'
              }`}
            >
              <Clock className="h-4 w-4" />
              <span>{formatTime(secondsLeft)}</span>
            </div>

            <button
              onClick={() => setShowMobilePalette(true)}
              className="inline-flex lg:hidden items-center justify-center rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50"
              aria-label="Open Question Navigator"
            >
              <LayoutGrid className="h-5 w-5" />
            </button>

            <button
              onClick={() => setShowConfirmModal(true)}
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl bg-[#C10230] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-[#9B0226] cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              Finish Test
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-4 sm:px-6 sm:py-5 lg:px-8">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Question Area */}
          <div className="lg:col-span-8 xl:col-span-9 space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <span className="rounded-lg bg-[#003764] px-2.5 py-1 text-xs font-extrabold text-white">
                    Q{currentIndex + 1}
                  </span>
                  <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
                    {currentQuestion.k_level}
                  </span>
                </div>

                <button
                  onClick={handleToggleFlag}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    currentQuestion.is_flagged
                      ? 'bg-amber-100 text-amber-800 border border-amber-300'
                      : 'border border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  {currentQuestion.is_flagged ? 'Flagged' : 'Flag for review'}
                </button>
              </div>

              <h2 className="mt-4 text-base sm:text-lg font-bold text-slate-900 leading-relaxed">
                {currentQuestion.question_text}
              </h2>

              <div className="mt-4 space-y-2.5">
                {options.map((opt) => {
                  const selected = currentQuestion.selected_option === opt.key;
                  return (
                    <button
                      key={opt.key}
                      onClick={() => handleSelectOption(opt.key)}
                      className={`flex w-full items-start gap-3.5 rounded-xl border p-3.5 text-left transition cursor-pointer ${
                        selected
                          ? 'border-[#003764] bg-[#003764]/5 ring-2 ring-[#003764]/20'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold transition ${
                          selected
                            ? 'bg-[#003764] text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {opt.key}
                      </span>
                      <span className="text-sm sm:text-base font-medium text-slate-800 leading-relaxed">
                        {opt.text}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Bottom Navigation Controls */}
            <div className="flex items-center justify-between gap-3">
              <button
                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                disabled={currentIndex === 0}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>

              <button
                onClick={() => setShowConfirmModal(true)}
                className="inline-flex sm:hidden items-center gap-1.5 rounded-xl bg-[#C10230] px-4 py-3 text-sm font-bold text-white shadow-sm"
              >
                Submit
              </button>

              {currentIndex < items.length - 1 ? (
                <button
                  onClick={() => setCurrentIndex((i) => Math.min(items.length - 1, i + 1))}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#003764] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#002647] cursor-pointer"
                >
                  Next
                  <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  onClick={() => setShowConfirmModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C10230] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#9B0226] cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  Submit Exam
                </button>
              )}
            </div>
          </div>

          {/* Desktop Question Palette Sidebar */}
          <aside className="hidden lg:block lg:col-span-4 xl:col-span-3">
            <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-extrabold text-slate-900">Question Navigator</h3>
              <p className="mt-1 text-xs text-slate-500">
                {answeredCount} of {items.length} answered
              </p>

              <div className="mt-4 grid grid-cols-5 gap-2">
                {items.map((item, idx) => {
                  const isCurrent = idx === currentIndex;
                  const isAnswered = item.selected_option !== null;
                  const isFlagged = item.is_flagged === 1;

                  let btnClass = 'bg-slate-100 text-slate-700 hover:bg-slate-200';
                  if (isFlagged) {
                    btnClass = 'bg-amber-100 text-amber-900 border border-amber-300';
                  } else if (isAnswered) {
                    btnClass = 'bg-[#003764] text-white';
                  }

                  return (
                    <button
                      key={item.question_id}
                      onClick={() => setCurrentIndex(idx)}
                      className={`h-10 rounded-xl text-xs font-extrabold transition cursor-pointer ${btnClass} ${
                        isCurrent ? 'ring-2 ring-[#C10230] ring-offset-2' : ''
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded bg-[#003764]" />
                  <span>Answered ({answeredCount})</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded bg-amber-200 border border-amber-400" />
                  <span>Flagged ({flaggedCount})</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded bg-slate-200" />
                  <span>Unanswered ({unansweredCount})</span>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Mobile Palette Drawer */}
      {showMobilePalette && (
        <div className="fixed inset-0 z-50 flex items-end bg-slate-900/50 backdrop-blur-xs lg:hidden">
          <div className="w-full rounded-t-3xl bg-white p-6 shadow-2xl max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-900">
                Question Navigator ({answeredCount}/{items.length})
              </h3>
              <button
                onClick={() => setShowMobilePalette(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-5 gap-2.5">
              {items.map((item, idx) => {
                const isCurrent = idx === currentIndex;
                const isAnswered = item.selected_option !== null;
                const isFlagged = item.is_flagged === 1;

                let btnClass = 'bg-slate-100 text-slate-700';
                if (isFlagged) btnClass = 'bg-amber-100 text-amber-900 border border-amber-300';
                else if (isAnswered) btnClass = 'bg-[#003764] text-white';

                return (
                  <button
                    key={item.question_id}
                    onClick={() => {
                      setCurrentIndex(idx);
                      setShowMobilePalette(false);
                    }}
                    className={`h-11 rounded-xl text-sm font-extrabold ${btnClass} ${
                      isCurrent ? 'ring-2 ring-[#C10230] ring-offset-2' : ''
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Immediate Answer Feedback Modal */}
      {answerFeedback && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${
                    answerFeedback.isCorrect
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-rose-100 text-[#C10230]'
                  }`}
                >
                  {answerFeedback.isCorrect ? (
                    <CheckCircle2 className="h-6 w-6" />
                  ) : (
                    <XCircle className="h-6 w-6" />
                  )}
                </div>
                <div>
                  <h3
                    className={`text-lg font-extrabold ${
                      answerFeedback.isCorrect ? 'text-emerald-800' : 'text-[#C10230]'
                    }`}
                  >
                    {answerFeedback.isCorrect ? 'Correct Answer!' : 'Incorrect Answer'}
                  </h3>
                  <p className="text-xs font-semibold text-slate-500">
                    Your choice: <strong className="text-slate-800">{answerFeedback.selectedOption}</strong> • Correct answer:{' '}
                    <strong className="text-emerald-700">{answerFeedback.correctOption}</strong>
                  </p>
                </div>
              </div>
              <button
                onClick={() => setAnswerFeedback(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 leading-relaxed">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#003764] mb-1">
                Explanation
              </p>
              <p>{answerFeedback.explanation || `Option ${answerFeedback.correctOption} is the correct answer.`}</p>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                onClick={() => setAnswerFeedback(null)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Stay on Question
              </button>
              {currentIndex < items.length - 1 ? (
                <button
                  onClick={() => {
                    setAnswerFeedback(null);
                    setCurrentIndex((i) => Math.min(items.length - 1, i + 1));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#003764] px-4 py-2 text-xs font-bold text-white hover:bg-[#002647] cursor-pointer"
                >
                  Next Question
                  <ChevronRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  onClick={() => {
                    setAnswerFeedback(null);
                    setShowConfirmModal(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C10230] px-4 py-2 text-xs font-bold text-white hover:bg-[#9B0226] cursor-pointer"
                >
                  Finish Test
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {showConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center gap-3 text-[#003764]">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#003764]/10">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900">Submit Mock Exam?</h3>
            </div>

            <p className="mt-3 text-sm text-slate-600">
              Once submitted, you cannot change your answers. You will immediately see your score and explanations.
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center text-xs">
              <div>
                <p className="text-base font-extrabold text-[#003764]">{answeredCount}</p>
                <p className="text-slate-500">Answered</p>
              </div>
              <div>
                <p className="text-base font-extrabold text-amber-600">{flaggedCount}</p>
                <p className="text-slate-500">Flagged</p>
              </div>
              <div>
                <p className="text-base font-extrabold text-rose-600">{unansweredCount}</p>
                <p className="text-slate-500">Unanswered</p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={() => setShowConfirmModal(false)}
                disabled={submitting}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Continue Exam
              </button>
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className="rounded-xl bg-[#C10230] px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-[#9B0226] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Submitting...' : 'Confirm & Submit'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
