import { useMemo, useState } from 'react';
import { PotentialMarkCarouselModal } from '../components/PotentialMarkCarouselModal';
import { PotentialMarkChartDetailModal } from '../components/PotentialMarkChartDetailModal';
import { UNIVERSAL_ACADEMIC_DATA } from '../data/universalData';
import {
  formatWeekLabel,
  persistBatchPotentialMarks,
  persistFourthSubject,
} from '../services/studyWorldStore';
import type {
  FourthSubjectKey,
  PotentialMarkBreakdown,
  PotentialMarkHistoryEntry,
  PotentialMarkPaperRecord,
  StudentWorkspaceData,
} from '../types/studyWorld';
import {
  formatFullAdmissionDate,
  getSaturdayCycleInfo,
  sanitizeText,
} from '../utils/calculations';
import {
  type GrowthSortMode,
  PRACTICAL_MAX,
  UNIVERSAL_PRACTICAL,
  computeGrowthAnalytics,
  computeOverallHSC,
  formatPaperBreakdown,
  getPaperDef,
  getPaperTotal,
  getPartSeries,
  gradeBadgeClass,
  hasEnteredBreakdown,
} from '../utils/potentialMark';

type PmTabId = 'assessment' | 'growth' | 'charts' | 'history';
type OverallChartMode = 'overall' | 'cq' | 'mcq';
type ChartGroupFilter = 'All' | 'Languages' | 'Computing' | 'Science';
type HistoryFilter = 'all' | 'assessed' | 'pending';

interface PotentialMarkPageProps {
  workspace: StudentWorkspaceData;
  onUpdateWorkspace: (next: StudentWorkspaceData) => void;
  onSyncPublicProfile?: (nextWorkspace?: StudentWorkspaceData) => Promise<boolean>;
  isDemoMode?: boolean;
}

export function PotentialMarkPage({
  workspace,
  onUpdateWorkspace,
  onSyncPublicProfile,
  isDemoMode = false,
}: PotentialMarkPageProps) {
  const [activeTab, setActiveTab] = useState<PmTabId>('assessment');
  const [showDetails, setShowDetails] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [savingMarks, setSavingMarks] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [chartDetailPaperId, setChartDetailPaperId] = useState<string | null>(null);
  const [overallChartMode, setOverallChartMode] = useState<OverallChartMode>('overall');
  const [chartGroup, setChartGroup] = useState<ChartGroupFilter>('All');
  const [growthSort, setGrowthSort] = useState<GrowthSortMode>('sixWeek');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');
  const [toast, setToast] = useState<string | null>(null);

  const satInfo = getSaturdayCycleInfo();
  const isSaturday = isDemoMode || satInfo.isSaturday;
  const papers = workspace.potentialMarks.papers;
  const historyLog = workspace.potentialMarks.historyLog;
  const fourthSubjectKey: FourthSubjectKey =
    workspace.fourthSubjectKey === 'higher-math' ? 'higher-math' : 'biology';

  const overall = useMemo(
    () => computeOverallHSC(papers, fourthSubjectKey),
    [papers, fourthSubjectKey]
  );

  const growth = useMemo(
    () => computeGrowthAnalytics(papers, fourthSubjectKey, growthSort),
    [papers, fourthSubjectKey, growthSort]
  );

  const paperById = useMemo(() => {
    const map = new Map<string, PotentialMarkPaperRecord>();
    for (const p of papers) map.set(p.subjectId, p);
    return map;
  }, [papers]);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 2600);
  };

  const handleFourthSubjectChange = async (nextKey: FourthSubjectKey) => {
    const prevKey = fourthSubjectKey;
    const nextWorkspace = { ...workspace, fourthSubjectKey: nextKey };
    onUpdateWorkspace(nextWorkspace);
    try {
      await persistFourthSubject(workspace.userId, nextKey);
      if (onSyncPublicProfile) {
        void onSyncPublicProfile(nextWorkspace);
      }
      showToast(`4th subject updated to ${nextKey === 'higher-math' ? 'Higher Math' : 'Biology'}`);
    } catch (err) {
      onUpdateWorkspace({ ...workspace, fourthSubjectKey: prevKey });
      showToast(err instanceof Error ? err.message : 'Could not update 4th subject.');
    }
  };

  const handleSaveBatch = async (draftBreakdowns: Record<string, PotentialMarkBreakdown>) => {
    if (!isSaturday) {
      setSaveError('Marks can only be added or updated on Saturdays.');
      return;
    }

    const weekIso = satInfo.mostRecentSatIso;
    const weekLabel = formatWeekLabel(weekIso);
    const dateLabel = formatFullAdmissionDate(weekIso);

    const updates: Array<{
      paper: PotentialMarkPaperRecord;
      historyEntry: PotentialMarkHistoryEntry;
    }> = [];
    const nextPapersMap = new Map<string, PotentialMarkPaperRecord>();

    for (const paper of papers) {
      const def = getPaperDef(paper.subjectId);
      const nextMarks = draftBreakdowns[paper.subjectId];
      if (!def || !nextMarks) {
        nextPapersMap.set(paper.subjectId, paper);
        continue;
      }

      const entered = hasEnteredBreakdown(paper.subjectId, nextMarks);
      if (!entered) {
        nextPapersMap.set(paper.subjectId, paper);
        continue;
      }

      const candidatePaper: PotentialMarkPaperRecord = {
        ...paper,
        marks: nextMarks,
      };
      const newTotal = getPaperTotal(candidatePaper);
      if (newTotal === null) {
        nextPapersMap.set(paper.subjectId, paper);
        continue;
      }

      const isNewWeek = paper.lastAssessedWeekIso !== weekIso;
      const previousMark = isNewWeek ? paper.currentMark : paper.previousMark;
      const prevMarks = isNewWeek
        ? paper.marks
          ? { ...paper.marks }
          : paper.prevMarks ?? null
        : paper.prevMarks ?? null;

      const nextHistory = isNewWeek
        ? [...paper.history, newTotal].slice(-260)
        : paper.history.length > 0
          ? [...paper.history.slice(0, -1), newTotal]
          : [newTotal];

      const updatedPaper: PotentialMarkPaperRecord = {
        ...paper,
        previousMark,
        currentMark: newTotal,
        marks: nextMarks,
        prevMarks,
        status: 'assessed',
        history: nextHistory,
        lastAssessedWeekIso: weekIso,
      };

      const breakdownText = formatPaperBreakdown(updatedPaper);
      const historyEntry: PotentialMarkHistoryEntry = {
        entryId: `wk-${weekIso}-${paper.subjectId}`,
        week: weekLabel,
        date: dateLabel,
        weekIso,
        subjectId: paper.subjectId,
        prev: previousMark,
        mark: newTotal,
        marks: nextMarks,
        breakdown: breakdownText ? sanitizeText(breakdownText, 160) : null,
        status: 'assessed',
      };

      updates.push({ paper: updatedPaper, historyEntry });
      nextPapersMap.set(paper.subjectId, updatedPaper);
    }

    if (!updates.length) {
      setModalOpen(false);
      showToast('No marks entered to save');
      return;
    }

    setSavingMarks(true);
    setSaveError(null);
    try {
      await persistBatchPotentialMarks(workspace.userId, updates);
      const nextPapers = UNIVERSAL_ACADEMIC_DATA.subjects.map(
        (sub) => nextPapersMap.get(sub.subjectId) || paperById.get(sub.subjectId)!
      );
      const newEntryIds = new Set(updates.map((u) => u.historyEntry.entryId));
      const nextHistoryLog = [
        ...updates.map((u) => u.historyEntry),
        ...historyLog.filter((h) => !newEntryIds.has(h.entryId)),
      ].sort((a, b) => b.weekIso.localeCompare(a.weekIso));

      const nextWorkspace: StudentWorkspaceData = {
        ...workspace,
        potentialMarks: {
          papers: nextPapers,
          historyLog: nextHistoryLog,
        },
      };
      onUpdateWorkspace(nextWorkspace);
      if (onSyncPublicProfile) {
        void onSyncPublicProfile(nextWorkspace);
      }
      setModalOpen(false);
      showToast(
        isDemoMode
          ? `Saved ${updates.length} ${updates.length === 1 ? 'paper' : 'papers'} (Demo)`
          : `Saved ${updates.length} ${updates.length === 1 ? 'paper' : 'papers'}`
      );
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save marks. Please try again.');
    } finally {
      setSavingMarks(false);
    }
  };

  // Period labels for charts (last 6 points from history log or generic W1..Wn)
  const chartLabels = useMemo(() => {
    const uniqueWeeks = Array.from(new Set(historyLog.map((h) => h.weekIso)))
      .sort((a, b) => a.localeCompare(b))
      .slice(-6);
    if (uniqueWeeks.length >= 2) {
      return uniqueWeeks.map((iso) => {
        const [, m, d] = iso.split('-');
        return `${m}/${d}`;
      });
    }
    const maxLen = Math.min(6, Math.max(1, ...papers.map((p) => p.history.length)));
    return Array.from({ length: maxLen }, (_, i) => `W${i + 1}`);
  }, [historyLog, papers]);

  // Progress Charts trajectory series
  const chartData = useMemo(() => {
    const withHistory = papers.filter((p) => p.history.length > 0);
    const pointCount = Math.min(6, Math.max(0, ...withHistory.map((p) => p.history.length)));
    if (pointCount < 2) {
      return { ready: false as const, totals: [] as number[], labels: [] as string[], maxOverall: 1300, countLabel: 0 };
    }

    const mcqPapers = withHistory.filter((p) =>
      getPaperDef(p.subjectId)?.parts.some((pt) => pt.key === 'mcq')
    );
    const cqPapers = withHistory.filter((p) =>
      getPaperDef(p.subjectId)?.parts.some((pt) => pt.key === 'cq')
    );

    const maxOverall =
      overallChartMode === 'mcq'
        ? mcqPapers.reduce(
            (s, p) => s + (getPaperDef(p.subjectId)?.parts.find((pt) => pt.key === 'mcq')?.max ?? 0),
            0
          )
        : overallChartMode === 'cq'
          ? cqPapers.reduce(
              (s, p) => s + (getPaperDef(p.subjectId)?.parts.find((pt) => pt.key === 'cq')?.max ?? 0),
              0
            )
          : 1300;

    const alignedVal = (series: number[], idx: number) => {
      const sliced = series.slice(-pointCount);
      const offset = pointCount - sliced.length;
      if (idx < offset) return sliced[0] ?? 0;
      return sliced[idx - offset] ?? 0;
    };

    const totals = Array.from({ length: pointCount }, (_, i) => {
      if (overallChartMode === 'mcq') {
        return mcqPapers.reduce((s, p) => s + alignedVal(getPartSeries(p, 'mcq'), i), 0);
      }
      if (overallChartMode === 'cq') {
        return cqPapers.reduce((s, p) => s + alignedVal(getPartSeries(p, 'cq'), i), 0);
      }
      return withHistory.reduce((s, p) => s + alignedVal(p.history, i), 0);
    });

    const labels =
      chartLabels.length >= pointCount
        ? chartLabels.slice(-pointCount)
        : Array.from({ length: pointCount }, (_, i) => `W${i + 1}`);

    const countLabel =
      overallChartMode === 'mcq'
        ? mcqPapers.length
        : overallChartMode === 'cq'
          ? cqPapers.length
          : withHistory.length;

    return {
      ready: true as const,
      totals,
      labels,
      maxOverall: Math.max(1, maxOverall),
      countLabel,
    };
  }, [papers, overallChartMode, chartLabels]);

  const filteredHistory = useMemo(() => {
    const liveFallback: PotentialMarkHistoryEntry[] = papers
      .filter((p) => getPaperTotal(p) !== null)
      .map((p) => ({
        entryId: `live-${p.subjectId}`,
        week: p.lastAssessedWeekIso ? formatWeekLabel(p.lastAssessedWeekIso) : 'Latest',
        date: p.lastAssessedWeekIso ? formatFullAdmissionDate(p.lastAssessedWeekIso) : 'Latest',
        weekIso: p.lastAssessedWeekIso || '',
        subjectId: p.subjectId,
        prev: p.previousMark,
        mark: getPaperTotal(p),
        marks: p.marks ?? null,
        breakdown: formatPaperBreakdown(p) || null,
        status: p.status,
      }));
    const source = historyLog.length > 0 ? historyLog : liveFallback;
    if (historyFilter === 'all') return source;
    return source.filter((e) => e.status === historyFilter);
  }, [historyLog, papers, historyFilter]);

  const detailPaper = chartDetailPaperId ? paperById.get(chartDetailPaperId) ?? null : null;
  const completionPct = Math.round((overall.assessedPaperCount / 13) * 100);

  const renderDeltaBadge = (delta: number | null) => {
    if (delta === null) {
      return <span className="text-xs font-bold text-slate-400">—</span>;
    }
    if (delta > 0) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-bold tabular-nums">
          +{delta}
        </span>
      );
    }
    if (delta < 0) {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-bold tabular-nums">
          {delta}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-slate-100 text-slate-500 text-xs font-bold tabular-nums">
        0
      </span>
    );
  };

  return (
    <main className="flex-1 space-y-5 animate-m3-enter">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-slate-900 leading-tight">
            Potential Mark
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Weekly self-estimated HSC performance across all 13 subject papers (7 HSC subjects)
          </p>
        </div>
      </div>

      {/* Minimal Dark Navy Hero Card */}
      <section
        className={`pm-hero rounded-2xl px-6 py-6 sm:px-8 sm:py-7 text-white shadow-lg border border-slate-800/60 ${
          overall.examFailed ? 'is-failed' : ''
        }`}
      >
        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-sky-300">
              <svg
                className="w-4 h-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 17l6-6 4 4 8-8m0 0h-5m5 0v5"
                />
              </svg>
              <span>Expected HSC Total</span>
            </div>

            <div className="flex items-baseline gap-2.5 flex-wrap">
              <span className="text-4xl sm:text-5xl font-extrabold tracking-tight tabular-nums text-white">
                {overall.assessedPaperCount > 0 ? overall.grandTotal.toLocaleString() : '—'}
              </span>
              <span className="text-lg sm:text-xl font-semibold text-slate-400 tabular-nums">
                / 1,300
              </span>

              {overall.assessedPaperCount > 0 && overall.examFailed && (
                <span className="ml-1 px-2.5 py-0.5 rounded-lg text-xs font-bold border bg-rose-500/20 text-rose-200 border-rose-400/40 tabular-nums">
                  FAIL · GPA 0.00
                </span>
              )}

              {overall.assessedPaperCount > 0 && !overall.examFailed && overall.finalGpa !== null && (
                <span className="ml-1 px-2.5 py-0.5 rounded-lg text-xs font-bold border bg-emerald-400/20 text-emerald-200 border-emerald-400/30 tabular-nums">
                  {overall.finalGrade} · GPA {overall.finalGpa}
                </span>
              )}

              {overall.assessedPaperCount > 0 && !overall.examFailed && overall.finalGpa === null && (
                <span className="ml-1 px-2.5 py-0.5 rounded-lg text-xs font-bold border bg-slate-500/20 text-slate-200 border-slate-400/30 tabular-nums">
                  Incomplete
                </span>
              )}

              {overall.isGolden && (
                <span className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-amber-400/20 text-amber-200 border border-amber-300/40">
                  Golden A+
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2 shrink-0">
            <div className="rounded-xl bg-white/5 border border-white/10 px-4 py-2.5 min-w-[196px]">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                Status
              </p>
              <p className="text-sm font-bold text-white mt-0.5 tabular-nums">
                {overall.assessedPaperCount} / 13 papers assessed
              </p>
            </div>

            <label className="rounded-xl bg-white/5 border border-white/10 px-4 py-2 min-w-[196px] flex items-center justify-between gap-2 text-xs text-slate-300">
              <span className="font-semibold">4th Sub:</span>
              <select
                value={fourthSubjectKey}
                onChange={(e) => {
                  const val = e.target.value === 'higher-math' ? 'higher-math' : 'biology';
                  void handleFourthSubjectChange(val);
                }}
                aria-label="Select optional 4th HSC subject"
                className="bg-slate-900/80 text-white border border-white/20 rounded-lg px-2 py-0.5 text-xs font-bold focus:outline-none cursor-pointer"
              >
                <option value="biology">Biology</option>
                <option value="higher-math">Higher Math</option>
              </select>
            </label>

            <button
              type="button"
              onClick={() => setShowDetails((prev) => !prev)}
              aria-expanded={showDetails}
              className="rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 px-4 py-2 min-w-[196px] flex items-center justify-between gap-2 text-xs font-bold text-white cursor-pointer transition"
            >
              <span>Details</span>
              <svg
                className={`w-4 h-4 transition-transform ${showDetails ? 'rotate-180' : ''}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
              </svg>
            </button>
          </div>
        </div>

        {/* Collapsible Details Panel */}
        {showDetails && (
          <div className="relative z-10 mt-5 pt-5 border-t border-white/10 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs tabular-nums">
              <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2">
                <p className="text-slate-400">Main 6 GP</p>
                <p className="font-bold text-white mt-0.5">
                  {overall.main6Sum !== null ? `${overall.main6Sum.toFixed(2)} / 30` : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2">
                <p className="text-slate-400">4th Bonus</p>
                <p className="font-bold text-emerald-300 mt-0.5">
                  {overall.main6Sum !== null ? `+${overall.bonus.toFixed(2)}` : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2">
                <p className="text-slate-400">MCQ Avg</p>
                <p className="font-bold text-white mt-0.5">
                  {growth.components.mcq !== null ? `${growth.components.mcq}%` : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2">
                <p className="text-slate-400">CQ / Written</p>
                <p className="font-bold text-white mt-0.5">
                  {growth.components.cq !== null ? `${growth.components.cq}%` : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2">
                <p className="text-slate-400">Practical</p>
                <p className="font-bold text-emerald-300 mt-0.5">
                  {UNIVERSAL_PRACTICAL} / {PRACTICAL_MAX}
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-white/10 bg-white/[0.03]">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="text-[11px] uppercase tracking-wider text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="px-3.5 py-2 font-semibold">Subject</th>
                    <th className="px-3.5 py-2 font-semibold text-right">Marks</th>
                    <th className="px-3.5 py-2 font-semibold text-center">Grade</th>
                    <th className="px-3.5 py-2 font-semibold text-right">GP</th>
                    <th className="px-3.5 py-2 font-semibold">Status / Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {overall.results.map((r) => (
                    <tr key={r.key}>
                      <td className="px-3.5 py-2 font-semibold text-white">
                        {r.name}
                        {r.key === fourthSubjectKey && (
                          <span className="text-[10px] text-amber-300 ml-1">(4th)</span>
                        )}
                      </td>
                      <td className="px-3.5 py-2 text-right text-slate-200">
                        {r.total !== null ? `${r.total}/${r.maxMarks}` : `—/${r.maxMarks}`}
                      </td>
                      <td
                        className={`px-3.5 py-2 text-center font-bold ${
                          r.grade === 'F'
                            ? 'text-rose-300'
                            : r.grade === 'A+'
                              ? 'text-emerald-300'
                              : 'text-sky-200'
                        }`}
                      >
                        {r.grade}
                      </td>
                      <td className="px-3.5 py-2 text-right text-slate-200">
                        {r.gp !== null ? r.gp.toFixed(2) : '—'}
                      </td>
                      <td
                        className={`px-3.5 py-2 ${
                          r.failReasons.length > 0
                            ? 'text-rose-300 font-semibold'
                            : 'text-slate-300'
                        }`}
                      >
                        {r.failReasons.length > 0
                          ? r.failReasons.join(', ')
                          : r.status === 'pass'
                            ? 'Passed'
                            : 'Pending'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* 4 Section Tabs */}
      <div className="inline-flex items-center gap-1 p-1.5 rounded-2xl pm-card overflow-x-auto max-w-full no-scrollbar">
        {(
          [
            { id: 'assessment', label: 'Weekly Assessment' },
            { id: 'growth', label: 'Growth' },
            { id: 'charts', label: 'Progress Charts' },
            { id: 'history', label: 'History' },
          ] as Array<{ id: PmTabId; label: string }>
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`pm-tab-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs sm:text-sm cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-slate-900 text-white font-bold shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 font-semibold'
              }`}
            >
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Read-only Weekly Assessment */}
      {activeTab === 'assessment' && (
        <div className="space-y-4">
          <div className="pm-card rounded-2xl px-5 py-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-blue-700">
                  Weekly Assessment
                </p>
                <h3 className="text-base sm:text-lg font-extrabold text-slate-900 mt-0.5">
                  {isDemoMode
                    ? 'Unlocked (Demo Sandbox)'
                    : isSaturday
                      ? 'Open Today (Saturday)'
                      : `Next: ${satInfo.nextSatLabel}`}
                </h3>
              </div>
              <div className="h-8 w-px bg-slate-200 hidden sm:block" />
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                  {isDemoMode ? 'Access Mode' : 'Saturday Cycle'}
                </p>
                <p
                  className={`text-xs sm:text-sm font-bold mt-0.5 ${
                    isSaturday ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {isDemoMode
                    ? 'No rules · Edit anytime'
                    : isSaturday
                      ? 'Unlocked · Ready to update'
                      : `Locked · Opens Saturday (${satInfo.daysUntilSaturday}d)`}
                </p>
              </div>
              <div className="h-8 w-px bg-slate-200 hidden sm:block" />
              <div className="min-w-[160px]">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-slate-500">Completion</span>
                  <span className="font-bold text-slate-900 tabular-nums">
                    {overall.assessedPaperCount} / 13 papers
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all duration-300"
                    style={{ width: `${completionPct}%` }}
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              disabled={!isSaturday}
              onClick={() => {
                setSaveError(null);
                setModalOpen(true);
              }}
              className={`px-5 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white shrink-0 transition ${
                isSaturday
                  ? 'bg-slate-900 hover:bg-slate-800 cursor-pointer shadow-sm'
                  : 'bg-slate-400 cursor-not-allowed'
              }`}
            >
              {isSaturday ? 'Add / Update Marks' : 'Locked Until Saturday'}
            </button>
          </div>

          {!isSaturday && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 font-medium">
              This table is read-only. Marks can only be added or updated on{' '}
              <strong>Saturdays</strong> using the <strong>Add / Update Marks</strong> button above.
            </div>
          )}

          <div className="space-y-3">
            {overall.results.map((subRes) => {
              const isFourth = subRes.key === fourthSubjectKey;
              return (
                <div key={subRes.key} className="pm-card rounded-2xl overflow-hidden">
                  <div className="px-4 sm:px-5 py-2.5 bg-slate-50/80 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-extrabold text-slate-900">{subRes.name}</span>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                          isFourth
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-200/70 text-slate-600'
                        }`}
                      >
                        {isFourth ? '4th Subject' : 'Main'}
                      </span>
                      {subRes.failReasons.length > 0 && (
                        <span className="text-[11px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-md">
                          Failed: {subRes.failReasons.join(' · ')}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5 tabular-nums">
                      <span className="text-xs font-bold text-slate-600">
                        {subRes.total !== null
                          ? `${subRes.total} / ${subRes.maxMarks}`
                          : `— / ${subRes.maxMarks}`}
                      </span>
                      <span
                        className={`text-xs font-extrabold px-2 py-0.5 rounded-md border ${gradeBadgeClass(subRes.grade)}`}
                      >
                        {subRes.grade}
                        {subRes.gp !== null ? ` (${subRes.gp.toFixed(2)})` : ''}
                      </span>
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100">
                    {subRes.paperIds.map((paperId) => {
                      const def = getPaperDef(paperId);
                      const paper = paperById.get(paperId);
                      if (!def || !paper) return null;
                      const total = getPaperTotal(paper);
                      const breakdown = formatPaperBreakdown(paper);

                      return (
                        <div
                          key={paperId}
                          className="px-4 sm:px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-1.5 h-6 rounded-full shrink-0"
                              style={{ backgroundColor: def.accent }}
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm sm:text-[15px] font-bold text-slate-900">
                                  {def.title}
                                </span>
                                {def.paper && (
                                  <span
                                    className="text-xs font-semibold"
                                    style={{ color: def.accent }}
                                  >
                                    {def.paper}
                                  </span>
                                )}
                                {def.hasPractical && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                                    Prac {UNIVERSAL_PRACTICAL}/{PRACTICAL_MAX}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                                {breakdown || 'Not assessed yet'}
                              </p>
                            </div>
                          </div>
                          <div className="pl-4 sm:pl-0 flex items-center justify-end gap-3 shrink-0 tabular-nums">
                            <span className="text-xs font-medium text-slate-400">
                              Prev: {paper.previousMark !== null ? paper.previousMark : '—'}
                            </span>
                            <div className="text-right min-w-[66px]">
                              <span className="text-lg font-extrabold text-slate-900">
                                {total !== null ? total : '—'}
                              </span>
                              <span className="text-xs font-semibold text-slate-400">/100</span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: Growth Analytics */}
      {activeTab === 'growth' && (
        <div className="space-y-4">
          {!growth.paperMetrics.length ? (
            <div className="pm-card rounded-2xl p-10 text-center">
              <h3 className="text-base font-extrabold text-slate-900">No growth data yet</h3>
              <p className="text-sm text-slate-500 mt-1">
                Record your first Saturday marks to unlock growth momentum, component balance, and
                quick wins.
              </p>
            </div>
          ) : (
            <>
              {(growth.weakestComp || growth.nearAPlus.length > 0) && (
                <div className="rounded-2xl bg-slate-900 text-white px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm shadow-sm">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="px-2 py-0.5 rounded-md bg-amber-400/20 text-amber-300 border border-amber-300/30 text-[11px] font-bold uppercase tracking-wider">
                      Focus Now
                    </span>
                    <span>
                      {growth.nearAPlus.length > 0 && (
                        <>
                          Highest-ROI win: <strong>{growth.nearAPlus[0].name}</strong> (+
                          {growth.nearAPlus[0].gap} marks for A+)
                        </>
                      )}
                      {growth.nearAPlus.length > 0 && growth.weakestComp ? ' · ' : ''}
                      {growth.weakestComp && (
                        <>
                          Lowest component:{' '}
                          <strong>
                            {growth.weakestComp.name} ({growth.weakestComp.pct}%)
                          </strong>
                        </>
                      )}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400 font-semibold whitespace-nowrap">
                    Auto-updated from your marks
                  </span>
                </div>
              )}

              {/* KPI Momentum Row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="pm-card rounded-2xl p-4 sm:p-5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                    6-Week Net Gain
                  </p>
                  <p
                    className={`text-2xl sm:text-3xl font-extrabold tracking-tight mt-1.5 tabular-nums ${
                      growth.netGain > 0
                        ? 'text-emerald-700'
                        : growth.netGain < 0
                          ? 'text-rose-700'
                          : 'text-slate-700'
                    }`}
                  >
                    {growth.netGain > 0 ? '+' : ''}
                    {growth.netGain}
                    <span className="text-xs font-semibold text-slate-400 ml-1">marks</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-1 tabular-nums">
                    {growth.totalStart.toLocaleString()} → {growth.totalNow.toLocaleString()}
                  </p>
                </div>

                <div className="pm-card rounded-2xl p-4 sm:p-5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                    Weekly Velocity
                  </p>
                  <p className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 mt-1.5 tabular-nums">
                    {Number(growth.avgWeekly) > 0 ? '+' : ''}
                    {growth.avgWeekly}
                    <span className="text-xs font-semibold text-slate-400 ml-1">/ wk</span>
                  </p>
                  <p className="text-xs text-slate-500 mt-1">Average total gain</p>
                </div>

                <div className="pm-card rounded-2xl p-4 sm:p-5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                    Strongest Climber
                  </p>
                  <p className="text-base font-extrabold text-slate-900 mt-1.5 leading-snug">
                    {growth.topClimber
                      ? `${growth.topClimber.def.title}${growth.topClimber.def.paper ? ` ${growth.topClimber.def.paper}` : ''}`
                      : '—'}
                  </p>
                  <p className="text-xs font-bold text-emerald-700 mt-1 tabular-nums">
                    {growth.topClimber
                      ? `${growth.topClimber.sixWeekGain >= 0 ? '+' : ''}${growth.topClimber.sixWeekGain} marks overall`
                      : '—'}
                  </p>
                </div>

                <div className="pm-card rounded-2xl p-4 sm:p-5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-400">
                    Weekly Movement
                  </p>
                  <div className="flex items-baseline gap-3 mt-1.5 tabular-nums">
                    <span className="text-xl font-extrabold text-emerald-700">
                      {growth.upCount}
                      <span className="text-[11px] font-semibold text-slate-500 ml-0.5">up</span>
                    </span>
                    <span className="text-xl font-extrabold text-rose-700">
                      {growth.downCount}
                      <span className="text-[11px] font-semibold text-slate-500 ml-0.5">dn</span>
                    </span>
                    <span className="text-xl font-extrabold text-slate-500">
                      {growth.flatCount}
                      <span className="text-[11px] font-semibold text-slate-400 ml-0.5">flat</span>
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Across {growth.paperMetrics.length} assessed papers
                  </p>
                </div>
              </div>

              {/* Component Strength + Quick Wins */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                <div className="pm-card rounded-2xl p-5 space-y-3.5">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Component Strength vs A+ (80%)
                    </h3>
                    <p className="text-xs text-slate-500">
                      {growth.weakestComp
                        ? `Biggest room to gain: ${growth.weakestComp.name} (${growth.weakestComp.pct}%)`
                        : 'Enter marks to compare parts'}
                    </p>
                  </div>
                  <div className="space-y-3 text-xs tabular-nums">
                    <div>
                      <div className="flex justify-between font-bold mb-1">
                        <span className="text-slate-700">MCQ Accuracy</span>
                        <span
                          className={
                            (growth.components.mcq ?? 0) >= 80
                              ? 'text-emerald-700'
                              : 'text-blue-700'
                          }
                        >
                          {growth.components.mcq !== null ? `${growth.components.mcq}%` : '—'}
                        </span>
                      </div>
                      <div className="relative h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-blue-600 transition-all duration-300"
                          style={{ width: `${growth.components.mcq ?? 0}%` }}
                        />
                        <span
                          className="absolute top-0 bottom-0 left-[80%] w-0.5 bg-slate-900/40"
                          title="80% A+ line"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between font-bold mb-1">
                        <span className="text-slate-700">CQ / Written Accuracy</span>
                        <span
                          className={
                            (growth.components.cq ?? 0) >= 80
                              ? 'text-emerald-700'
                              : 'text-violet-700'
                          }
                        >
                          {growth.components.cq !== null ? `${growth.components.cq}%` : '—'}
                        </span>
                      </div>
                      <div className="relative h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-violet-600 transition-all duration-300"
                          style={{ width: `${growth.components.cq ?? 0}%` }}
                        />
                        <span
                          className="absolute top-0 bottom-0 left-[80%] w-0.5 bg-slate-900/40"
                          title="80% A+ line"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex justify-between font-bold mb-1">
                        <span className="text-slate-700">Practical (Universal)</span>
                        <span className="text-emerald-700">
                          80% ({UNIVERSAL_PRACTICAL}/{PRACTICAL_MAX})
                        </span>
                      </div>
                      <div className="relative h-2.5 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full rounded-full bg-emerald-500" style={{ width: '80%' }} />
                        <span
                          className="absolute top-0 bottom-0 left-[80%] w-0.5 bg-slate-900/40"
                          title="80% A+ line"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pm-card rounded-2xl p-5 flex flex-col justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">
                      Closest to A+ (Quick Wins)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Subjects within 24 marks of the 80% A+ threshold
                    </p>
                  </div>
                  {growth.nearAPlus.length > 0 ? (
                    <div className="space-y-2">
                      {growth.nearAPlus.map((r) => (
                        <div
                          key={r.key}
                          className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5 tabular-nums"
                        >
                          <div>
                            <p className="text-xs sm:text-sm font-bold text-slate-900">
                              {r.name}{' '}
                              <span className="text-[11px] font-semibold text-slate-400">
                                ({r.grade})
                              </span>
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {r.total} / {r.maxMarks}
                            </p>
                          </div>
                          <span className="text-xs font-extrabold text-amber-800 bg-amber-100/90 border border-amber-200 px-2.5 py-1 rounded-lg">
                            +{r.gap} to A+
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl bg-emerald-50 border border-emerald-200/80 px-4 py-5 text-center">
                      <p className="text-sm font-extrabold text-emerald-800">
                        No subjects just shy of A+
                      </p>
                      <p className="text-xs text-emerald-700 mt-0.5">
                        Either already at A+ or need more than 24 marks to reach it.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Paper-Wise Growth Ranking */}
              <div className="pm-card rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <h3 className="text-base font-extrabold text-slate-900">
                      Paper-Wise Growth Ranking
                    </h3>
                    <p className="text-xs text-slate-500">
                      Cumulative change from your first recorded week to now, plus this week&apos;s
                      shift
                    </p>
                  </div>
                  <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200 self-start sm:self-auto">
                    {(
                      [
                        { id: 'sixWeek', label: '6-Week Gain' },
                        { id: 'weekly', label: 'This Week' },
                        { id: 'lowest', label: 'Lowest First' },
                      ] as Array<{ id: GrowthSortMode; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setGrowthSort(opt.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                          growthSort === opt.id
                            ? 'bg-slate-900 text-white shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {growth.sortedPapers.map((item) => {
                    const barPct =
                      item.sixWeekGain === 0
                        ? 4
                        : Math.max(
                            8,
                            Math.round((Math.abs(item.sixWeekGain) / growth.maxAbsGain) * 100)
                          );
                    const isPos = item.sixWeekGain > 0;
                    const isNeg = item.sixWeekGain < 0;

                    return (
                      <div
                        key={item.subjectId}
                        className="px-5 py-3.5 flex flex-col md:flex-row md:items-center gap-3"
                      >
                        <div className="md:w-[34%] flex items-start gap-3">
                          <span
                            className="w-1.5 h-9 rounded-full shrink-0 mt-0.5"
                            style={{ backgroundColor: item.def.accent }}
                          />
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              {item.def.title}{' '}
                              {item.def.paper && (
                                <span
                                  className="text-xs font-semibold"
                                  style={{ color: item.def.accent }}
                                >
                                  {item.def.paper}
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-slate-500 tabular-nums">
                              Start: {item.start} → Now:{' '}
                              <strong className="text-slate-900">{item.total}/100</strong>
                            </p>
                          </div>
                        </div>

                        <div className="flex-1">
                          <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${barPct}%`,
                                backgroundColor: isPos
                                  ? item.def.accent
                                  : isNeg
                                    ? '#e11d48'
                                    : '#cbd5e1',
                              }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-between md:justify-end gap-5 md:w-[24%] shrink-0 tabular-nums">
                          <div className="text-left md:text-right">
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              6-Week
                            </span>
                            <span
                              className={`text-sm font-extrabold ${
                                isPos
                                  ? 'text-emerald-700'
                                  : isNeg
                                    ? 'text-rose-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              {isPos ? '+' : ''}
                              {item.sixWeekGain} pts
                            </span>
                          </div>
                          <div className="text-right min-w-[58px]">
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-0.5">
                              Week
                            </span>
                            {renderDeltaBadge(item.weekDelta)}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: Progress Charts */}
      {activeTab === 'charts' && (
        <div className="space-y-4">
          {!chartData.ready ? (
            <div className="pm-card rounded-2xl p-10 text-center">
              <h3 className="text-base font-extrabold text-slate-900">
                Not enough history for trend lines yet
              </h3>
              <p className="text-sm text-slate-500 mt-1">
                Log marks across at least two Saturday cycles to render your overall trajectory and
                paper sparklines.
              </p>
            </div>
          ) : (
            (() => {
              const strokeColor =
                overallChartMode === 'mcq'
                  ? '#2563eb'
                  : overallChartMode === 'cq'
                    ? '#7c3aed'
                    : '#1d4ed8';
              const modeTitle =
                overallChartMode === 'mcq'
                  ? 'Overall MCQ Trajectory'
                  : overallChartMode === 'cq'
                    ? 'Overall CQ Trajectory'
                    : 'Overall Potential Marks Trajectory';
              const modeSub =
                overallChartMode === 'mcq'
                  ? `Across all ${chartData.countLabel} papers with MCQ (max ${chartData.maxOverall})`
                  : overallChartMode === 'cq'
                    ? `Across all ${chartData.countLabel} papers with CQ (max ${chartData.maxOverall})`
                    : `Out of 1,300 · includes universal ${UNIVERSAL_PRACTICAL}/${PRACTICAL_MAX} practical`;

              const w = 780;
              const h = 190;
              const padL = 48;
              const padR = 24;
              const padT = 22;
              const padB = 34;
              const minValRaw = Math.min(...chartData.totals);
              const maxValRaw = Math.max(...chartData.totals);
              const minV = Math.max(
                0,
                Math.floor((minValRaw - Math.max(15, chartData.maxOverall * 0.04)) / 10) * 10
              );
              const maxV = Math.min(
                chartData.maxOverall,
                Math.ceil((maxValRaw + Math.max(15, chartData.maxOverall * 0.04)) / 10) * 10
              );
              const range = Math.max(20, maxV - minV);
              const pts = chartData.totals.map((val, i) => ({
                x:
                  padL +
                  (i / Math.max(1, chartData.totals.length - 1)) * (w - padL - padR),
                y: padT + (1 - (val - minV) / range) * (h - padT - padB),
                val,
                lbl: chartData.labels[i] || `W${i + 1}`,
              }));
              const linePath = pts
                .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                .join(' ');
              const areaPath = `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${h - padB} L ${pts[0].x.toFixed(1)} ${h - padB} Z`;
              const latestTotal = chartData.totals[chartData.totals.length - 1] ?? 0;

              return (
                <div className="pm-card rounded-2xl p-5 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900">{modeTitle}</h3>
                      <p className="text-xs text-slate-500">{modeSub}</p>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200">
                        {(
                          [
                            { id: 'overall', label: 'Overall' },
                            { id: 'cq', label: 'CQ' },
                            { id: 'mcq', label: 'MCQ' },
                          ] as Array<{ id: OverallChartMode; label: string }>
                        ).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setOverallChartMode(m.id)}
                            className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                              overallChartMode === m.id
                                ? 'bg-slate-900 text-white shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                      <span className="text-xs font-bold text-blue-700 bg-blue-50 px-3 py-1 rounded-full tabular-nums">
                        {latestTotal.toLocaleString()} / {chartData.maxOverall.toLocaleString()}
                      </span>
                    </div>
                  </div>

                  <div className="w-full overflow-x-auto">
                    <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[500px] h-[190px] block">
                      <defs>
                        <linearGradient id="pm-overall-area" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.18" />
                          <stop offset="100%" stopColor={strokeColor} stopOpacity="0" />
                        </linearGradient>
                      </defs>
                      <path d={areaPath} fill="url(#pm-overall-area)" />
                      <path
                        d={linePath}
                        fill="none"
                        stroke={strokeColor}
                        strokeWidth="2.6"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      {pts.map((p, idx) => (
                        <g key={`${p.lbl}-${idx}`}>
                          <circle
                            cx={p.x}
                            cy={p.y}
                            r="4.5"
                            fill={strokeColor}
                            stroke="#fff"
                            strokeWidth="2"
                          />
                          <text
                            x={p.x}
                            y={p.y - 10}
                            textAnchor="middle"
                            fill="#0f172a"
                            fontSize="11"
                            fontWeight="700"
                          >
                            {p.val}
                          </text>
                          <text
                            x={p.x}
                            y={h - 10}
                            textAnchor="middle"
                            fill="#64748b"
                            fontSize="11"
                            fontWeight="600"
                          >
                            {p.lbl}
                          </text>
                        </g>
                      ))}
                    </svg>
                  </div>
                </div>
              );
            })()
          )}

          {/* Group Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(['All', 'Languages', 'Computing', 'Science'] as ChartGroupFilter[]).map((grp) => (
              <button
                key={grp}
                type="button"
                onClick={() => setChartGroup(grp)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition ${
                  chartGroup === grp
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                }`}
              >
                {grp}
              </button>
            ))}
          </div>

          {/* 13 Paper Sparkline Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {UNIVERSAL_ACADEMIC_DATA.potentialMarkDefs
              .filter((def) => chartGroup === 'All' || def.group === chartGroup)
              .map((def) => {
                const paper = paperById.get(def.subjectId);
                if (!paper) return null;
                const total = getPaperTotal(paper);
                const hasSplit =
                  def.parts.some((pt) => pt.key === 'mcq') &&
                  def.parts.some((pt) => pt.key === 'cq');
                const series = paper.history.slice(-6);
                const sw = 220;
                const sh = 64;
                const minS = series.length ? Math.max(0, Math.min(...series) - 8) : 0;
                const maxS = series.length ? Math.min(100, Math.max(...series) + 8) : 100;
                const span = Math.max(20, maxS - minS);
                const sPts = series.map((v, i) => ({
                  x:
                    series.length === 1
                      ? sw / 2
                      : 10 + (i / Math.max(1, series.length - 1)) * (sw - 20),
                  y: 10 + (1 - (Math.min(100, Math.max(0, v)) - minS) / span) * (sh - 20),
                }));
                const sLine = sPts
                  .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
                  .join(' ');

                return (
                  <div key={def.subjectId} className="pm-card rounded-2xl p-4 space-y-2">
                    <div className="flex justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{def.title}</p>
                        <p className="text-[11px] font-semibold" style={{ color: def.accent }}>
                          {def.paper || 'Full Paper'}
                        </p>
                      </div>
                      <span className="text-xl font-extrabold tabular-nums text-slate-900">
                        {total ?? '—'}
                        <span className="text-xs text-slate-400 font-semibold">/100</span>
                      </span>
                    </div>

                    <div className="h-[64px] flex items-center">
                      {series.length > 0 ? (
                        <svg viewBox={`0 0 ${sw} ${sh}`} className="w-full h-[64px]">
                          {series.length > 1 && (
                            <path
                              d={sLine}
                              fill="none"
                              stroke={def.accent}
                              strokeWidth="2.2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            />
                          )}
                          {sPts.map((p, idx) => (
                            <circle
                              key={idx}
                              cx={p.x}
                              cy={p.y}
                              r={idx === sPts.length - 1 ? 3.5 : 2}
                              fill={def.accent}
                            />
                          ))}
                        </svg>
                      ) : (
                        <p className="text-xs text-slate-400 w-full text-center">No entries yet</p>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-2">
                      <p className="text-[11px] text-slate-500 tabular-nums truncate">
                        {formatPaperBreakdown(paper) || 'No marks'}
                      </p>
                      {hasSplit && total !== null && (
                        <button
                          type="button"
                          onClick={() => setChartDetailPaperId(def.subjectId)}
                          className="text-[11px] font-bold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2.5 py-0.5 rounded-lg cursor-pointer whitespace-nowrap transition shrink-0"
                        >
                          Details
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* TAB 4: History Log */}
      {activeTab === 'history' && (
        <div className="pm-card rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900">Assessment History Log</h3>
              <p className="text-xs text-slate-500">
                Auto-saved snapshots with exact MCQ, CQ / Written &amp; universal{' '}
                {UNIVERSAL_PRACTICAL}/{PRACTICAL_MAX} Practical
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'assessed', label: 'Assessed' },
                    { id: 'pending', label: 'Carried' },
                  ] as Array<{ id: HistoryFilter; label: string }>
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setHistoryFilter(f.id)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition ${
                      historyFilter === f.id
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
              <span className="text-xs font-bold text-slate-500 tabular-nums">
                {filteredHistory.length} {filteredHistory.length === 1 ? 'record' : 'records'}
              </span>
            </div>
          </div>

          {filteredHistory.length > 0 ? (
            <div className="divide-y divide-slate-100">
              {filteredHistory.map((entry) => {
                const def = getPaperDef(entry.subjectId);
                const breakdownLabel =
                  entry.breakdown ||
                  (entry.marks
                    ? formatPaperBreakdown({
                        subjectId: entry.subjectId,
                        previousMark: entry.prev,
                        currentMark: entry.mark,
                        targetMark: null,
                        marks: entry.marks,
                        status: entry.status,
                        history: [],
                        lastAssessedWeekIso: entry.weekIso || null,
                      })
                    : entry.mark !== null
                      ? `Total ${entry.mark}/100`
                      : 'No marks');

                return (
                  <div
                    key={entry.entryId}
                    className="px-5 py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-1.5 h-8 rounded-full shrink-0"
                        style={{ backgroundColor: def?.accent || '#1d4ed8' }}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {def?.title || entry.subjectId}{' '}
                          {def?.paper && (
                            <span className="text-xs" style={{ color: def.accent }}>
                              {def.paper}
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums truncate">
                          {entry.week} · {entry.date} · {breakdownLabel}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0 tabular-nums">
                      {entry.prev !== null && entry.mark !== null && (
                        <span className="hidden sm:inline-flex">
                          {renderDeltaBadge(entry.mark - entry.prev)}
                        </span>
                      )}
                      <span className="text-lg font-extrabold text-slate-900">
                        {entry.mark ?? '—'}
                        <span className="text-xs text-slate-400 font-semibold">/100</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-10 text-center text-sm text-slate-500">
              No assessment history recorded yet.
            </div>
          )}
        </div>
      )}

      {/* Saturday Entry Carousel Modal */}
      <PotentialMarkCarouselModal
        isOpen={modalOpen}
        papers={papers}
        fourthSubjectKey={fourthSubjectKey}
        saving={savingMarks}
        saveError={saveError}
        onClose={() => {
          if (!savingMarks) setModalOpen(false);
        }}
        onSave={handleSaveBatch}
      />

      {/* 3-Chart Component Detail Modal */}
      <PotentialMarkChartDetailModal
        paper={detailPaper}
        labels={chartLabels}
        onClose={() => setChartDetailPaperId(null)}
      />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-5 right-5 z-[60] px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold shadow-lg"
        >
          {toast}
        </div>
      )}
    </main>
  );
}
