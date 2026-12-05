import { useState } from 'react';
import { PieChart, Users, X, ArrowUpRight } from 'lucide-react';
import { apiFetch } from '../api';
import type { ChapterParticipationItem, ChapterStudentScoresResponse } from '../types';

const SLICE_COLORS = [
  '#003764', // Ch 1 - ISTQB Navy
  '#C10230', // Ch 2 - ISTQB Crimson
  '#0284C7', // Ch 3 - Sky Blue
  '#059669', // Ch 4 - Emerald
  '#D97706', // Ch 5 - Amber
  '#4F46E5', // Ch 6 - Indigo
];

interface ChapterParticipationPieProps {
  items: ChapterParticipationItem[];
}

function polarToCartesian(cx: number, cy: number, r: number, angleRad: number) {
  return {
    x: cx + r * Math.cos(angleRad),
    y: cy + r * Math.sin(angleRad),
  };
}

function createPieSlicePath(
  cx: number,
  cy: number,
  r: number,
  startAngle: number,
  endAngle: number
): string {
  // Handle full circle case cleanly
  if (endAngle - startAngle >= Math.PI * 2 - 0.001) {
    return [
      `M ${cx} ${cy - r}`,
      `A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r}`,
      'Z',
    ].join(' ');
  }
  const start = polarToCartesian(cx, cy, r, startAngle);
  const end = polarToCartesian(cx, cy, r, endAngle);
  const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;
  return [
    `M ${cx} ${cy}`,
    `L ${start.x} ${start.y}`,
    `A ${r} ${r} 0 ${largeArc} 1 ${end.x} ${end.y}`,
    'Z',
  ].join(' ');
}

export function ChapterParticipationPie({ items }: ChapterParticipationPieProps) {
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [modalData, setModalData] = useState<ChapterStudentScoresResponse | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [onlyAttempted, setOnlyAttempted] = useState(false);

  const totalAttemptsSum = items.reduce((sum, it) => sum + it.attempted_students, 0);

  // Build slice weights (equal when 0 attempts, proportional with small floor when > 0 so every chapter is clickable)
  const weights = items.map((it) =>
    totalAttemptsSum === 0 ? 1 : Math.max(it.attempted_students, 0.35)
  );
  const totalWeight = weights.reduce((s, w) => s + w, 0) || 1;

  let currentAngle = -Math.PI / 2;
  const slices = items.map((item, idx) => {
    const angleSpan = (weights[idx] / totalWeight) * Math.PI * 2;
    const startAngle = currentAngle;
    const endAngle = currentAngle + angleSpan;
    const midAngle = (startAngle + endAngle) / 2;
    currentAngle = endAngle;

    return {
      item,
      color: SLICE_COLORS[idx % SLICE_COLORS.length],
      startAngle,
      endAngle,
      midAngle,
    };
  });

  const hoveredItem = items.find((i) => i.chapter_id === hoveredId) || null;

  const openChapterModal = async (chapterId: number) => {
    setModalOpen(true);
    setModalLoading(true);
    setModalError(null);
    setOnlyAttempted(false);
    try {
      const data = await apiFetch<ChapterStudentScoresResponse>(
        `/api/admin/chapters/${chapterId}/student-scores`
      );
      setModalData(data);
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Failed to load student scores');
    } finally {
      setModalLoading(false);
    }
  };

  const displayedStudents =
    modalData?.students.filter((st) => (onlyAttempted ? st.attempted_tests > 0 : true)) || [];

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#003764]/10 text-[#003764]">
            <PieChart className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Chapter-Wise Student Participation (6 Chapters)
            </h2>
            <p className="text-xs text-slate-500">
              Hover over a slice to explode it; click any chapter slice to view student mock test scores
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
          <Users className="h-3.5 w-3.5 text-[#003764]" />
          {items[0]?.total_students ?? 0} Registered Students
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
        {/* Exploding Pie Chart */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center">
          <svg
            viewBox="0 0 300 300"
            className="w-full max-w-[280px] overflow-visible select-none"
            role="img"
            aria-label="Chapter-wise student participation pie chart"
          >
            {slices.map((s) => {
              const isHovered = hoveredId === s.item.chapter_id;
              const offset = isHovered ? 14 : 0;
              const dx = Math.cos(s.midAngle) * offset;
              const dy = Math.sin(s.midAngle) * offset;
              const labelPos = polarToCartesian(150, 150, 74, s.midAngle);

              return (
                <g
                  key={s.item.chapter_id}
                  onMouseEnter={() => setHoveredId(s.item.chapter_id)}
                  onMouseLeave={() => setHoveredId(null)}
                  onClick={() => openChapterModal(s.item.chapter_id)}
                  style={{
                    transform: `translate(${dx}px, ${dy}px)`,
                    transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                    filter: isHovered ? 'drop-shadow(0 8px 14px rgba(15, 23, 42, 0.22))' : 'none',
                  }}
                  className="cursor-pointer"
                >
                  <path
                    d={createPieSlicePath(150, 150, 112, s.startAngle, s.endAngle)}
                    fill={s.color}
                    stroke="#ffffff"
                    strokeWidth={2.5}
                    opacity={hoveredId && !isHovered ? 0.78 : 1}
                  />
                  <text
                    x={labelPos.x}
                    y={labelPos.y}
                    textAnchor="middle"
                    dominantBaseline="central"
                    className="fill-white text-[11px] font-extrabold pointer-events-none"
                  >
                    Ch {s.item.chapter_number}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Hover Callout */}
          <div className="mt-2 min-h-[44px] w-full max-w-xs rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2 text-center">
            {hoveredItem ? (
              <div>
                <p className="truncate text-xs font-extrabold text-slate-900">
                  Ch {hoveredItem.chapter_number}: {hoveredItem.chapter_title}
                </p>
                <p className="text-[11px] font-semibold text-[#003764]">
                  {hoveredItem.attempted_students} / {hoveredItem.total_students} students (
                  {hoveredItem.participation_percentage}%) • Click to inspect scores
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-400 pt-1.5">
                Hover or click any chapter slice for details
              </p>
            )}
          </div>
        </div>

        {/* Interactive Legend */}
        <div className="lg:col-span-7 space-y-2.5">
          {slices.map(({ item, color }) => {
            const isHovered = hoveredId === item.chapter_id;
            return (
              <button
                key={item.chapter_id}
                type="button"
                onMouseEnter={() => setHoveredId(item.chapter_id)}
                onMouseLeave={() => setHoveredId(null)}
                onClick={() => openChapterModal(item.chapter_id)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition cursor-pointer ${
                  isHovered
                    ? 'border-[#003764] bg-[#003764]/[0.04] shadow-xs'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full"
                    style={{ backgroundColor: color }}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs sm:text-sm font-bold text-slate-900">
                      Chapter {item.chapter_number}: {item.chapter_title}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {item.attempted_students} of {item.total_students} students attempted
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-extrabold text-slate-800">
                    {item.participation_percentage}%
                  </span>
                  <ArrowUpRight className="h-4 w-4 text-slate-400" />
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Chapter Student Scores Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="flex max-h-[88vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-4">
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#003764]">
                  Chapter Student Performance
                </span>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {modalData
                    ? `Chapter ${modalData.chapter.chapter_number}: ${modalData.chapter.title}`
                    : 'Loading...'}
                </h3>
              </div>

              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={onlyAttempted}
                    onChange={(e) => setOnlyAttempted(e.target.checked)}
                    className="rounded border-slate-300 text-[#003764]"
                  />
                  Show attempted only
                </label>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-200 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-5 sm:p-6">
              {modalLoading ? (
                <div className="py-12 text-center text-sm font-semibold text-slate-500">
                  Loading student mock test scores...
                </div>
              ) : modalError ? (
                <div className="rounded-xl bg-rose-50 p-4 text-sm font-semibold text-rose-700">
                  {modalError}
                </div>
              ) : !modalData || displayedStudents.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 py-12 text-center text-sm text-slate-500">
                  No matching students found for this chapter.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-500">
                      <tr>
                        <th className="px-4 py-3 sticky left-0 bg-slate-50">Student</th>
                        {modalData.tests.map((t) => (
                          <th key={t.id} className="px-4 py-3 text-center whitespace-nowrap">
                            {t.title}
                          </th>
                        ))}
                        <th className="px-4 py-3 text-center whitespace-nowrap">Chapter Avg</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {displayedStudents.map((st) => (
                        <tr key={st.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 sticky left-0 bg-white">
                            <p className="font-bold text-slate-900">{st.name}</p>
                            <p className="text-xs text-slate-500">{st.email}</p>
                          </td>
                          {modalData.tests.map((t) => {
                            const score = st.scores[t.id];
                            return (
                              <td key={t.id} className="px-4 py-3 text-center">
                                {score === null || score === undefined ? (
                                  <span className="text-xs text-slate-300">—</span>
                                ) : (
                                  <span
                                    className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                                      score >= 65
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : 'bg-rose-50 text-[#C10230]'
                                    }`}
                                  >
                                    {score}%
                                  </span>
                                )}
                              </td>
                            );
                          })}
                          <td className="px-4 py-3 text-center font-extrabold">
                            {st.average_score === null ? (
                              <span className="text-xs text-slate-300">—</span>
                            ) : (
                              <span
                                className={
                                  st.average_score >= 65 ? 'text-emerald-700' : 'text-[#C10230]'
                                }
                              >
                                {st.average_score}%
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
