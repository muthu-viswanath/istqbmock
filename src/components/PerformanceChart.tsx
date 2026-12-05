import { useState } from 'react';
import { BarChart3 } from 'lucide-react';

export interface ChartBarPoint {
  id: string | number;
  label: string;
  sublabel?: string;
  value: number | null;
  attemptsCount?: number;
}

export interface ChapterChartGroup {
  chapterNumber: number;
  chapterTitle: string;
  averageValue: number | null;
  totalAttempts: number;
  tests: ChartBarPoint[];
}

interface PerformanceChartProps {
  title: string;
  subtitle: string;
  groups: ChapterChartGroup[];
  metricLabel?: string;
  secondaryGroups?: ChapterChartGroup[];
  secondaryLabel?: string;
}

export function PerformanceChart({
  title,
  subtitle,
  groups,
  metricLabel = 'Score %',
  secondaryGroups,
  secondaryLabel,
}: PerformanceChartProps) {
  const [selectedChapter, setSelectedChapter] = useState<'all' | number>('all');
  const [useSecondary, setUseSecondary] = useState(false);

  const activeGroups = useSecondary && secondaryGroups ? secondaryGroups : groups;
  const activeLabel = useSecondary && secondaryLabel ? secondaryLabel : metricLabel;

  const points: ChartBarPoint[] =
    selectedChapter === 'all'
      ? activeGroups.map((g) => ({
          id: g.chapterNumber,
          label: `Ch ${g.chapterNumber}`,
          sublabel: `${g.totalAttempts} att`,
          value: g.averageValue,
          attemptsCount: g.totalAttempts,
        }))
      : activeGroups.find((g) => g.chapterNumber === selectedChapter)?.tests || [];

  const selectedGroupObj =
    selectedChapter === 'all'
      ? null
      : activeGroups.find((g) => g.chapterNumber === selectedChapter) || null;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
        <div className="flex items-start gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#003764]/10 text-[#003764]">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-slate-900">{title}</h2>
            <p className="text-xs text-slate-500">
              {selectedGroupObj
                ? `Ch ${selectedGroupObj.chapterNumber}: ${selectedGroupObj.chapterTitle} — Mock Test Breakdown`
                : subtitle}
            </p>
          </div>
        </div>

        {secondaryGroups && secondaryLabel && (
          <div className="inline-flex rounded-xl bg-slate-100 p-1 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setUseSecondary(false)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                !useSecondary ? 'bg-white text-[#003764] shadow-xs' : 'text-slate-600'
              }`}
            >
              {metricLabel}
            </button>
            <button
              type="button"
              onClick={() => setUseSecondary(true)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                useSecondary ? 'bg-white text-[#003764] shadow-xs' : 'text-slate-600'
              }`}
            >
              {secondaryLabel}
            </button>
          </div>
        )}
      </div>

      {/* Chapter Filter Pills */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => setSelectedChapter('all')}
          className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
            selectedChapter === 'all'
              ? 'bg-[#003764] text-white shadow-xs'
              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
          }`}
        >
          All Chapters
        </button>
        {activeGroups.map((g) => (
          <button
            key={g.chapterNumber}
            type="button"
            onClick={() => setSelectedChapter(g.chapterNumber)}
            className={`rounded-xl px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
              selectedChapter === g.chapterNumber
                ? 'bg-[#003764] text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Ch {g.chapterNumber}
          </button>
        ))}
      </div>

      {/* Bar Chart Canvas */}
      {points.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center text-xs text-slate-500">
          No mock tests found for this selection.
        </div>
      ) : (
        <div className="pt-3">
          <div className="relative h-56 flex items-end gap-3 sm:gap-5 border-b border-l border-slate-200 pl-9 pr-3 pt-6 pb-1">
            {/* Y-Axis Reference Lines */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 top-6 left-9">
              {[0, 50, 100].map((tick) => (
                <div
                  key={tick}
                  className="absolute left-0 right-0 border-t border-slate-100"
                  style={{ bottom: `${tick}%` }}
                >
                  <span className="absolute -left-9 -translate-y-1/2 text-[10px] font-semibold text-slate-400">
                    {tick}%
                  </span>
                </div>
              ))}

              {/* 65% Pass Benchmark Line */}
              <div
                className="absolute left-0 right-0 border-t-2 border-dashed border-amber-400/80 z-10"
                style={{ bottom: '65%' }}
              >
                <span className="absolute right-1 -top-4 rounded bg-amber-50 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-800">
                  65% Pass
                </span>
              </div>

              {/* 80% Target Line */}
              <div
                className="absolute left-0 right-0 border-t border-dashed border-emerald-400/80 z-10"
                style={{ bottom: '80%' }}
              >
                <span className="absolute right-16 -top-4 rounded bg-emerald-50 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-700">
                  80% Target
                </span>
              </div>
            </div>

            {/* Bars */}
            {points.map((pt) => {
              const val = pt.value ?? 0;
              const hasVal = pt.value !== null && pt.value !== undefined;
              const barColor = !hasVal
                ? 'bg-slate-200/80'
                : val >= 80
                ? 'bg-emerald-500 hover:bg-emerald-600'
                : val >= 65
                ? 'bg-[#003764] hover:bg-[#002647]'
                : 'bg-[#C10230] hover:bg-[#9B0226]';

              return (
                <div
                  key={pt.id}
                  className="relative z-20 flex-1 flex flex-col items-center justify-end h-full min-w-[38px]"
                  title={`${pt.label}: ${hasVal ? `${val}%` : 'No attempts'} (${activeLabel})`}
                >
                  <span
                    className={`mb-1 text-[11px] font-extrabold ${
                      !hasVal
                        ? 'text-slate-400'
                        : val >= 80
                        ? 'text-emerald-700'
                        : val >= 65
                        ? 'text-[#003764]'
                        : 'text-[#C10230]'
                    }`}
                  >
                    {hasVal ? `${val}%` : '—'}
                  </span>
                  <div
                    className={`w-full max-w-[46px] rounded-t-lg transition-all duration-500 ${barColor}`}
                    style={{ height: hasVal ? `${Math.max(4, val)}%` : '4%' }}
                  />
                </div>
              );
            })}
          </div>

          {/* X-Axis Labels */}
          <div className="flex gap-3 sm:gap-5 pl-9 pr-3 pt-2">
            {points.map((pt) => (
              <div key={pt.id} className="flex-1 text-center min-w-[38px]">
                <p className="truncate text-[11px] font-bold text-slate-800">{pt.label}</p>
                {pt.sublabel && (
                  <p className="truncate text-[10px] font-medium text-slate-400">{pt.sublabel}</p>
                )}
              </div>
            ))}
          </div>

          {/* Legend */}
          <div className="mt-4 flex flex-wrap items-center gap-4 text-[11px] text-slate-500 pt-3 border-t border-slate-100">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-emerald-500" />
              80%+ (Exam Ready)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#003764]" />
              65%–79% (Passing)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#C10230]" />
              Below 65% (Needs Study)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-slate-200" />
              Not Attempted
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
