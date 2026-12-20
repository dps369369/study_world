import { useRef, useState } from 'react';
import { DeltaBadge } from '../components/Artwork';
import { UNIVERSAL_ACADEMIC_DATA, getSubjectMetaById } from '../data/universalData';
import {
  formatWeekLabel,
  persistPotentialMarkScore,
  persistPotentialMarkTarget,
} from '../services/studyWorldStore';
import type {
  PotentialMarkHistoryEntry,
  PotentialMarkPaperRecord,
  PotentialMarkTab,
  StudentWorkspaceData,
  SubjectGroup,
} from '../types/studyWorld';
import {
  buildOverallTrajectory,
  buildSmoothLinePath,
  clampMark,
  computePotentialMarkSummary,
  formatFullAdmissionDate,
  getSaturdayCycleInfo,
} from '../utils/calculations';

const TABS: Array<{ id: PotentialMarkTab; label: string; icon: string }> = [
  { id: 'assessment', label: 'Weekly Assessment', icon: 'fact_check' },
  { id: 'growth', label: 'Growth', icon: 'trending_up' },
  { id: 'charts', label: 'Progress Charts', icon: 'show_chart' },
  { id: 'history', label: 'History', icon: 'history' },
];

export function PotentialMarkPage({
  workspace,
  onUpdateWorkspace,
}: {
  workspace: StudentWorkspaceData;
  onUpdateWorkspace: React.Dispatch<React.SetStateAction<StudentWorkspaceData | null>>;
}) {
  const [activeTab, setActiveTab] = useState<PotentialMarkTab>('assessment');
  const [chartGroupFilter, setChartGroupFilter] = useState<'All' | SubjectGroup>('All');
  const [historyWeekFilter, setHistoryWeekFilter] = useState('all');
  const [historySubjectFilter, setHistorySubjectFilter] = useState('all');
  const [historyStatusFilter, setHistoryStatusFilter] = useState('all');
  const [markDrafts, setMarkDrafts] = useState<Record<string, string>>({});
  const [targetDrafts, setTargetDrafts] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const papers = workspace.potentialMarks.papers;
  const historyLog = workspace.potentialMarks.historyLog;
  const summary = computePotentialMarkSummary(papers);
  const series = buildOverallTrajectory(historyLog, papers);
  const satCycle = getSaturdayCycleInfo();
  const canEditMarks = satCycle.isSaturday;

  const handleSaveMark = async (subjectId: string, rawValue: string) => {
    setFeedback(null);
    if (!canEditMarks) return;
    if (rawValue.trim() === '') return;
    const parsed = parseInt(rawValue, 10);
    if (Number.isNaN(parsed)) return;

    const nextVal = clampMark(parsed);
    const currentPaper = papers.find((p) => p.subjectId === subjectId);
    if (!currentPaper) return;

    const updatedHistory =
      currentPaper.lastAssessedWeekIso === satCycle.mostRecentSatIso && currentPaper.history.length > 0
        ? [...currentPaper.history.slice(0, -1), nextVal]
        : [...currentPaper.history, nextVal];

    const updatedPaper: PotentialMarkPaperRecord = {
      ...currentPaper,
      currentMark: nextVal,
      status: 'assessed',
      history: updatedHistory,
      lastAssessedWeekIso: satCycle.mostRecentSatIso,
    };

    const entryId = `wk-${satCycle.mostRecentSatIso}-${subjectId}`;
    const historyEntry: PotentialMarkHistoryEntry = {
      entryId,
      week: formatWeekLabel(satCycle.mostRecentSatIso),
      date: formatFullAdmissionDate(satCycle.mostRecentSatIso),
      weekIso: satCycle.mostRecentSatIso,
      subjectId,
      prev: currentPaper.previousMark,
      mark: nextVal,
      status: 'assessed',
    };

    onUpdateWorkspace((prev) => {
      if (!prev) return prev;
      const nextPapers = prev.potentialMarks.papers.map((p) =>
        p.subjectId === subjectId ? updatedPaper : p
      );
      const existingIdx = prev.potentialMarks.historyLog.findIndex((h) => h.entryId === entryId);
      const nextLog =
        existingIdx >= 0
          ? prev.potentialMarks.historyLog.map((h, i) => (i === existingIdx ? historyEntry : h))
          : [historyEntry, ...prev.potentialMarks.historyLog];
      return {
        ...prev,
        potentialMarks: { papers: nextPapers, historyLog: nextLog },
      };
    });

    try {
      await persistPotentialMarkScore(workspace.userId, updatedPaper, historyEntry);
    } catch (err) {
      console.error(err);
      setFeedback('Could not save mark. Potential Marks can only be modified on Saturdays.');
    }
  };

  const handleSaveTarget = async (subjectId: string, rawValue: string) => {
    setFeedback(null);
    const trimmed = rawValue.trim();
    const targetVal = trimmed === '' ? null : clampMark(parseInt(trimmed, 10) || 0);

    onUpdateWorkspace((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        potentialMarks: {
          ...prev.potentialMarks,
          papers: prev.potentialMarks.papers.map((p) =>
            p.subjectId === subjectId ? { ...p, targetMark: targetVal } : p
          ),
        },
      };
    });

    try {
      await persistPotentialMarkTarget(workspace.userId, subjectId, targetVal);
    } catch (err) {
      console.error(err);
      setFeedback('Could not update target mark. Please retry.');
    }
  };

  const handleFocusNextPending = () => {
    const nextPending = papers.find((p) => p.status !== 'assessed');
    if (nextPending) {
      const el = inputRefs.current[nextPending.subjectId];
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el?.focus();
    }
  };

  // Hero SVG geometry
  const renderHero = () => {
    if (!summary.hasAnyMarks || summary.totalCurrent === null || summary.percentage === null) {
      return (
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="material-symbols-rounded text-[18px] text-sky-400" aria-hidden="true">
                insights
              </span>
              <span className="text-[11px] font-bold uppercase tracking-[0.24em] text-slate-300">
                Expected HSC Total
              </span>
            </div>
            <div className="flex items-baseline gap-2.5 tabular-nums">
              <span className="text-5xl sm:text-[58px] font-extrabold tracking-tight text-slate-400 leading-none">
                —
              </span>
              <span className="text-xl sm:text-2xl font-bold text-slate-500">/ 1,300</span>
            </div>
            <p className="text-xs sm:text-sm font-medium text-slate-400">
              No assessments recorded yet. Enter your first self-estimated mark on Saturday to begin tracking.
            </p>
          </div>
          <div className="bg-white/[0.05] border border-white/10 rounded-2xl px-5 py-4 text-xs text-slate-300 shrink-0">
            <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400 mb-1">
              Status
            </span>
            <span className="font-bold text-white">0 / 13 papers assessed</span>
          </div>
        </div>
      );
    }

    const w = 310;
    const h = 104;
    const padX = 16;
    const padTop = 16;
    const padBottom = 22;
    const minVal = Math.max(0, Math.min(...series.map((s) => s.total)) - 60);
    const maxVal = Math.min(1300, Math.max(...series.map((s) => s.total), minVal + 100) + 60);
    const range = Math.max(1, maxVal - minVal);
    const pts = series.map((item, idx) => {
      const clamped = Math.min(maxVal, Math.max(minVal, item.total));
      const x = series.length === 1 ? w / 2 : padX + (idx / (series.length - 1)) * (w - padX * 2);
      const y = padTop + (1 - (clamped - minVal) / range) * (h - padTop - padBottom);
      return { x, y, ...item };
    });
    const linePath = buildSmoothLinePath(pts);
    const areaPath =
      pts.length > 1
        ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(h - padBottom).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(h - padBottom).toFixed(1)} Z`
        : '';
    const lastPt = pts[pts.length - 1];
    const deltaPositive = summary.deltaMarks !== null && summary.deltaMarks > 0;
    const deltaNegative = summary.deltaMarks !== null && summary.deltaMarks < 0;
    const deltaBadgeClass = deltaPositive
      ? 'text-emerald-300 bg-emerald-400/15 border-emerald-400/25'
      : deltaNegative
      ? 'text-rose-300 bg-rose-400/15 border-rose-400/25'
      : 'text-slate-300 bg-white/10 border-white/15';
    const deltaSign = deltaPositive ? '+' : '';
    const deltaIcon = deltaPositive ? 'trending_up' : deltaNegative ? 'trending_down' : 'trending_flat';

    return (
      <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
        <div className="lg:col-span-5 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <span className="material-symbols-rounded text-[18px] text-sky-400" aria-hidden="true">
              insights
            </span>
            <span className="text-[11px] font-bold uppercase tracking-[0.24em] text-slate-300">
              Expected HSC Total
            </span>
          </div>
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <span className="fluid-countdown sm:text-[62px] font-extrabold tracking-tight text-white leading-none tabular-nums">
                {summary.totalCurrent.toLocaleString()}
              </span>
              <span className="text-xl sm:text-2xl font-bold text-slate-400 tabular-nums">
                / {UNIVERSAL_ACADEMIC_DATA.maxTotalMarks.toLocaleString()}
              </span>
            </div>
          <div className="flex items-center gap-2.5 flex-wrap pt-0.5">
            {summary.deltaMarks !== null && summary.deltaPercent !== null && summary.totalPrevious !== null ? (
              <>
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${deltaBadgeClass} tabular-nums`}
                >
                  <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                    {deltaIcon}
                  </span>
                  {deltaSign}
                  {summary.deltaMarks} marks ({deltaSign}
                  {summary.deltaPercent.toFixed(1)}%)
                </span>
                <span className="text-xs font-medium text-slate-400">
                  vs previous week ({summary.totalPrevious.toLocaleString()})
                </span>
              </>
            ) : (
              <span className="text-xs font-medium text-slate-400">
                First recorded assessment
              </span>
            )}
          </div>
        </div>

        <div className="lg:col-span-3 flex flex-row lg:flex-col justify-between lg:justify-center gap-4 border-y lg:border-y-0 lg:border-x border-white/10 py-4 lg:py-1 lg:px-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400 mb-1">
              Overall Expected
            </p>
            <p className="text-3xl sm:text-[34px] font-extrabold tracking-tight text-sky-300 leading-none tabular-nums">
              {summary.percentage.toFixed(1)}
              <span className="text-lg font-bold text-sky-300/70 ml-0.5">%</span>
            </p>
          </div>
          <div className="lg:pt-3 lg:border-t lg:border-white/10">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400 mb-1">
              Projected Grade
            </p>
            <div className="flex items-baseline gap-2.5">
              <span className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-emerald-300 leading-none">
                {summary.projectedGrade}
              </span>
              <span className="text-xs sm:text-sm font-semibold text-slate-300 tabular-nums">
                GPA {summary.projectedGpa}
              </span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 flex flex-col gap-2">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            <span>Weekly Trajectory</span>
            <span className="text-sky-300/90 tabular-nums">
              {series.length ? `${series[0].week} – ${series[series.length - 1].week}` : '—'}
            </span>
          </div>
          {pts.length > 0 ? (
            <svg
              viewBox={`0 0 ${w} ${h}`}
              className="w-full h-[104px] overflow-visible block"
              aria-label="Weekly Potential Marks Trajectory"
            >
              <defs>
                <linearGradient id="pm-hero-area-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.30" />
                  <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id="pm-hero-line-grad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#60A5FA" />
                  <stop offset="100%" stopColor="#34D399" />
                </linearGradient>
              </defs>
              <line x1={padX} y1={padTop} x2={w - padX} y2={padTop} stroke="rgba(255,255,255,0.08)" strokeDasharray="3 4" />
              <line x1={padX} y1={(padTop + h - padBottom) / 2} x2={w - padX} y2={(padTop + h - padBottom) / 2} stroke="rgba(255,255,255,0.06)" strokeDasharray="3 4" />
              <line x1={padX} y1={h - padBottom} x2={w - padX} y2={h - padBottom} stroke="rgba(255,255,255,0.10)" />
              {areaPath && <path d={areaPath} fill="url(#pm-hero-area-grad)" />}
              {pts.length > 1 && <path d={linePath} fill="none" stroke="url(#pm-hero-line-grad)" strokeWidth="2.6" strokeLinecap="round" />}
              {pts.map((pt, i) => (
                <g key={pt.weekIso}>
                  <circle
                    cx={pt.x}
                    cy={pt.y}
                    r={i === pts.length - 1 ? 4.5 : 2.5}
                    fill={i === pts.length - 1 ? '#34D399' : '#93C5FD'}
                    stroke="#081020"
                    strokeWidth="1.5"
                  />
                  <text
                    x={pt.x}
                    y={h - 4}
                    textAnchor="middle"
                    fill={i === pts.length - 1 ? '#E2E8F0' : '#94A3B8'}
                    fontSize="10"
                    fontWeight={i === pts.length - 1 ? '700' : '500'}
                  >
                    {pt.week}
                  </text>
                </g>
              ))}
              <circle cx={lastPt.x} cy={lastPt.y} r="9" fill="#34D399" fillOpacity="0.18" />
            </svg>
          ) : (
            <p className="text-xs text-slate-400 py-6">Trajectory builds after weekly assessments.</p>
          )}
        </div>
      </div>
    );
  };

  const renderAssessmentPanel = () => {
    const completionPct = Math.round((summary.assessedCount / summary.totalPapers) * 100);
    const actionLabel = !canEditMarks
      ? 'Locked Until Saturday'
      : summary.pendingCount > 0
      ? `Assess Next Pending (${summary.pendingCount})`
      : 'All 13 Papers Assessed';

    return (
      <div className="flex flex-col gap-5">
        <div className="bg-m3-surface rounded-command border border-m3-outline shadow-surface px-5 py-4 sm:px-6 sm:py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 sm:gap-5">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-m3-primary">
                Weekly Assessment
              </p>
              <h3 className="text-lg font-extrabold tracking-tight text-m3-onSurface mt-0.5">
                {canEditMarks
                  ? formatFullAdmissionDate(satCycle.mostRecentSatIso)
                  : `Next: ${satCycle.nextSatLabel}`}
              </h3>
            </div>
            <div className="h-8 w-px bg-m3-outline hidden sm:block" aria-hidden="true" />
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                Saturday Cycle
              </p>
              <p
                className={`text-sm font-bold mt-0.5 inline-flex items-center gap-1.5 ${
                  canEditMarks ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
                  {canEditMarks ? 'lock_open' : 'lock'}
                </span>
                {satCycle.statusText}
              </p>
            </div>
            <div className="h-8 w-px bg-m3-outline hidden sm:block" aria-hidden="true" />
            <div className="min-w-[168px]">
              <div className="flex items-center justify-between text-xs mb-1.5">
                <span className="font-semibold text-m3-onSurfaceVariant">Completion</span>
                <span className="font-bold text-m3-onSurface tabular-nums">
                  {summary.assessedCount} / {summary.totalPapers} papers
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-m3-bg overflow-hidden">
                <div
                  className="h-full rounded-full bg-m3-primary transition-all duration-300"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={!canEditMarks}
            onClick={handleFocusNextPending}
            className={`cta-press inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] sm:min-h-0 rounded-xl text-sm font-bold text-white transition-all shadow-sm shrink-0 ${
              canEditMarks
                ? 'bg-m3-onSurface hover:bg-slate-800 cursor-pointer'
                : 'bg-slate-400 cursor-not-allowed'
            }`}
          >
            <span className="material-symbols-rounded text-[18px]" aria-hidden="true">
              {!canEditMarks ? 'lock' : summary.pendingCount > 0 ? 'edit_note' : 'check_circle'}
            </span>
            <span>{actionLabel}</span>
          </button>
        </div>

        {!canEditMarks && (
          <div className="rounded-2xl bg-amber-50/80 border border-amber-200/80 px-4 py-3 flex items-center gap-2 text-xs text-amber-900 font-medium">
            <span className="material-symbols-rounded text-[17px] text-amber-600 shrink-0" aria-hidden="true">
              event_repeat
            </span>
            <span>
              Potential Marks can only be updated on <strong>Saturdays</strong> (next window:{' '}
              <strong>{satCycle.nextSatLabel}</strong>). If left unchanged on a Saturday, your previous score carries forward automatically.
            </span>
          </div>
        )}

        {feedback && (
          <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-semibold text-rose-700">
            {feedback}
          </div>
        )}

        <div className="flex flex-col gap-2">
          <div className="px-1.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
            <span>All 13 HSC Subject Papers</span>
            <span className="hidden sm:inline">
              {canEditMarks
                ? 'Saturday window open — click any mark to edit'
                : 'Marks locked until Saturday · Targets remain editable'}
            </span>
          </div>

          <div className="flex flex-col gap-2">
            {papers.map((paper) => {
              const subject = getSubjectMetaById(paper.subjectId);
              const diff =
                paper.currentMark !== null && paper.previousMark !== null
                  ? paper.currentMark - paper.previousMark
                  : null;
              const isPending = paper.status === 'pending';
              const isUnassessed = paper.status === 'unassessed';

              return (
                <div
                  key={paper.subjectId}
                  style={{
                    backgroundColor: isPending ? '#FFFDF7' : '#FFFFFF',
                    borderColor: isPending ? '#FDE68A' : '#E2E8F0',
                  }}
                  className="pm-strip relative overflow-hidden rounded-2xl border p-4 sm:px-5 sm:py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4"
                >
                  <span
                    className="absolute left-0 top-0 bottom-0 w-1.5"
                    style={{ backgroundColor: subject.accentColor }}
                    aria-hidden="true"
                  />
                  <div className="pl-2.5 flex items-center gap-3 min-w-0 flex-1">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        isPending
                          ? 'bg-amber-400 ring-4 ring-amber-100'
                          : isUnassessed
                          ? 'bg-slate-300'
                          : 'bg-emerald-500/75'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2 flex-wrap">
                        <h4 className="text-[15px] sm:text-[17px] font-bold tracking-tight text-m3-onSurface leading-snug">
                          {subject.title}
                        </h4>
                        {subject.paper && (
                          <span
                            className="text-xs font-semibold tracking-tight"
                            style={{ color: subject.accentColor }}
                          >
                            {subject.paper}
                          </span>
                        )}
                        {isPending && (
                          <span className="inline-flex items-center text-[10px] font-bold uppercase tracking-[0.12em] text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded-md">
                            Pending
                          </span>
                        )}
                        {isUnassessed && (
                          <span className="inline-flex items-center text-[10px] font-bold uppercase tracking-[0.12em] text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md">
                            Not assessed
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="pl-2.5 sm:pl-0 flex items-center justify-between sm:justify-end gap-3 sm:gap-5 shrink-0 flex-wrap">
                    <div className="flex items-baseline gap-1.5 sm:flex-col sm:items-end sm:gap-0 min-w-[56px]">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-m3-onSurfaceVariant">
                        Prev
                      </span>
                      <span className="text-xs sm:text-sm font-semibold text-m3-onSurfaceVariant tabular-nums">
                        {paper.previousMark !== null ? `${paper.previousMark}/100` : '—'}
                      </span>
                    </div>

                    <label
                      className="flex items-baseline gap-1 sm:flex-col sm:items-end sm:gap-0 min-w-[60px]"
                      title="Personal target mark (editable anytime)"
                    >
                      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-m3-onSurfaceVariant">
                        Target
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        placeholder="—"
                        value={
                          targetDrafts[paper.subjectId] !== undefined
                            ? targetDrafts[paper.subjectId]
                            : paper.targetMark !== null
                            ? String(paper.targetMark)
                            : ''
                        }
                        onChange={(e) =>
                          setTargetDrafts((prev) => ({ ...prev, [paper.subjectId]: e.target.value }))
                        }
                        onBlur={(e) => {
                          void handleSaveTarget(paper.subjectId, e.target.value);
                          setTargetDrafts((prev) => {
                            const next = { ...prev };
                            delete next[paper.subjectId];
                            return next;
                          });
                        }}
                        aria-label={`${subject.name} target mark`}
                        className="pm-mark-input w-12 min-h-[44px] sm:min-h-0 text-right text-xs sm:text-sm font-bold text-m3-primary bg-slate-50 border border-m3-outline rounded-lg px-1.5 py-0.5 focus:outline-none focus:border-m3-primary tabular-nums"
                      />
                    </label>

                    <div className="flex justify-center min-w-[48px]">
                      <DeltaBadge delta={diff} />
                    </div>

                    <label
                      className={`inline-flex items-baseline gap-1 ${
                        canEditMarks ? 'cursor-text' : 'cursor-not-allowed opacity-75'
                      }`}
                      title={
                        canEditMarks
                          ? `Edit ${subject.name} potential mark`
                          : `Editing unlocks on Saturday (${satCycle.nextSatLabel}).`
                      }
                    >
                      <input
                        ref={(el) => {
                          inputRefs.current[paper.subjectId] = el;
                        }}
                        type="number"
                        min={0}
                        max={100}
                        placeholder="—"
                        disabled={!canEditMarks}
                        value={
                          markDrafts[paper.subjectId] !== undefined
                            ? markDrafts[paper.subjectId]
                            : paper.currentMark !== null
                            ? String(paper.currentMark)
                            : ''
                        }
                        onChange={(e) =>
                          setMarkDrafts((prev) => ({ ...prev, [paper.subjectId]: e.target.value }))
                        }
                        onBlur={(e) => {
                          if (markDrafts[paper.subjectId] !== undefined) {
                            void handleSaveMark(paper.subjectId, e.target.value);
                            setMarkDrafts((prev) => {
                              const next = { ...prev };
                              delete next[paper.subjectId];
                              return next;
                            });
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') e.currentTarget.blur();
                        }}
                        aria-label={`${subject.name} potential mark out of 100`}
                        className={`pm-mark-input pm-inline-mark w-[58px] sm:w-[64px] min-h-[44px] sm:min-h-0 text-right text-2xl sm:text-[26px] font-extrabold tracking-tight text-m3-onSurface border border-m3-outline/80 rounded-xl px-2 py-0.5 focus:outline-none tabular-nums leading-none ${
                          canEditMarks ? 'bg-m3-bg/70' : 'bg-slate-100 cursor-not-allowed'
                        }`}
                      />
                      <span className="text-xs font-semibold text-m3-onSurfaceVariant/80 tabular-nums select-none">
                        /100
                      </span>
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const renderGrowthPanel = () => {
    if (!summary.hasAnyMarks || summary.totalCurrent === null) {
      return (
        <div className="bg-m3-surface rounded-command border border-m3-outline shadow-surface p-10 text-center">
          <span className="material-symbols-rounded text-[34px] text-slate-300" aria-hidden="true">
            trending_up
          </span>
          <h3 className="text-base font-extrabold text-m3-onSurface mt-2">No growth data yet</h3>
          <p className="text-xs sm:text-sm text-m3-onSurfaceVariant mt-1">
            Record at least two weekly assessments to compare your progress over time.
          </p>
        </div>
      );
    }

    const papersWithMetrics = papers
      .filter((p) => p.currentMark !== null && p.history.length > 0)
      .map((paper) => {
        const subject = getSubjectMetaById(paper.subjectId);
        const weekDelta =
          paper.previousMark !== null && paper.currentMark !== null
            ? paper.currentMark - paper.previousMark
            : null;
        const netGain = (paper.currentMark as number) - paper.history[0];
        return { ...paper, subject, weekDelta, netGain };
      });

    const improvedCount = papersWithMetrics.filter((p) => p.weekDelta !== null && p.weekDelta > 0).length;
    const declinedCount = papersWithMetrics.filter((p) => p.weekDelta !== null && p.weekDelta < 0).length;
    const unchangedCount = papersWithMetrics.length - improvedCount - declinedCount;
    const totalGain = series.length ? summary.totalCurrent - series[0].total : 0;
    const avgWeeklyGain = (totalGain / Math.max(1, series.length - 1)).toFixed(1);
    const sortedByGain = [...papersWithMetrics].sort((a, b) => b.netGain - a.netGain);
    const topImprover = sortedByGain[0];
    const maxAbsGain = Math.max(1, ...papersWithMetrics.map((p) => Math.abs(p.netGain)));

    return (
      <div className="flex flex-col gap-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-m3-surface rounded-command border border-m3-outline shadow-surface p-4 sm:p-5 flex flex-col justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
              Cumulative Gain
            </p>
            <p
              className={`fluid-kpi sm:text-[34px] font-extrabold tracking-tight leading-none mt-2 tabular-nums ${
                totalGain > 0 ? 'text-emerald-700' : totalGain < 0 ? 'text-rose-700' : 'text-slate-600'
              }`}
            >
              {totalGain > 0 ? '+' : ''}
              {totalGain}
              <span className="text-sm font-bold text-m3-onSurfaceVariant ml-1">marks</span>
            </p>
            <p className="text-xs font-medium text-m3-onSurfaceVariant mt-2 tabular-nums">
              {series.length ? `From ${series[0].total.toLocaleString()} to ${summary.totalCurrent.toLocaleString()}` : '—'}
            </p>
          </div>
          <div className="bg-m3-surface rounded-command border border-m3-outline shadow-surface p-4 sm:p-5 flex flex-col justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
              Weekly Velocity
            </p>
            <p className="fluid-kpi sm:text-[34px] font-extrabold tracking-tight text-m3-onSurface leading-none mt-2 tabular-nums">
              {Number(avgWeeklyGain) > 0 ? '+' : ''}
              {avgWeeklyGain}
              <span className="text-sm font-bold text-m3-onSurfaceVariant ml-1">/ wk</span>
            </p>
            <p className="text-xs font-medium text-m3-onSurfaceVariant mt-2">
              Average total mark gain
            </p>
          </div>
          <div className="bg-m3-surface rounded-command border border-m3-outline shadow-surface p-4 sm:p-5 flex flex-col justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
              Strongest Momentum
            </p>
            <p className="text-base font-extrabold tracking-tight text-m3-onSurface mt-2 leading-snug">
              {topImprover ? topImprover.subject.name : '—'}
            </p>
            <p className="text-xs font-bold text-emerald-700 mt-1.5 tabular-nums">
              {topImprover ? `${topImprover.netGain > 0 ? '+' : ''}${topImprover.netGain} marks` : '—'}
            </p>
          </div>
          <div className="bg-m3-surface rounded-command border border-m3-outline shadow-surface p-4 sm:p-5 flex flex-col justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
              Weekly Movement
            </p>
            <div className="flex items-baseline gap-3.5 mt-2 tabular-nums">
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-extrabold text-emerald-700">{improvedCount}</span>
                <span className="text-xs font-semibold text-m3-onSurfaceVariant">up</span>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-extrabold text-rose-700">{declinedCount}</span>
                <span className="text-xs font-semibold text-m3-onSurfaceVariant">down</span>
              </div>
              <div className="flex items-baseline gap-1">
                <span className="text-2xl font-extrabold text-slate-500">{unchangedCount}</span>
                <span className="text-xs font-semibold text-m3-onSurfaceVariant">flat</span>
              </div>
            </div>
            <p className="text-xs font-medium text-m3-onSurfaceVariant mt-2">
              Across assessed papers
            </p>
          </div>
        </div>

        <div className="bg-m3-surface rounded-command border border-m3-outline shadow-surface overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-m3-outline/80">
            <h3 className="text-base font-extrabold tracking-tight text-m3-onSurface">
              Subject-Wise Growth
            </h3>
            <p className="text-xs font-medium text-m3-onSurfaceVariant">
              Ranked by cumulative change
            </p>
          </div>
          <div className="divide-y divide-m3-outline/75">
            {sortedByGain.map((item) => {
              const isPositive = item.netGain > 0;
              const isNegative = item.netGain < 0;
              const barPct =
                item.netGain === 0 ? 0 : Math.max(8, Math.round((Math.abs(item.netGain) / maxAbsGain) * 100));
              const barColor = isPositive ? item.subject.accentColor : isNegative ? '#E11D48' : '#CBD5E1';
              return (
                <div
                  key={item.subjectId}
                  className="px-5 sm:px-6 py-4 flex flex-col md:flex-row md:items-center gap-3 md:gap-5"
                >
                  <div className="flex items-start gap-3 md:w-[34%] shrink-0">
                    <span
                      className="w-1.5 h-9 rounded-full shrink-0 mt-0.5"
                      style={{ backgroundColor: item.subject.accentColor }}
                      aria-hidden="true"
                    />
                    <div>
                      <p className="text-[14px] sm:text-[15px] font-bold text-m3-onSurface leading-snug">
                        {item.subject.title}{' '}
                        {item.subject.paper && (
                          <span className="font-semibold text-xs" style={{ color: item.subject.accentColor }}>
                            {item.subject.paper}
                          </span>
                        )}
                      </p>
                      <p className="text-xs font-medium text-m3-onSurfaceVariant tabular-nums mt-0.5">
                        Start: {item.history[0]} <span className="mx-1 text-slate-300">→</span> Now:{' '}
                        <strong className="text-m3-onSurface font-bold">{item.currentMark}</strong>
                      </p>
                    </div>
                  </div>
                  <div className="flex-1 flex items-center">
                    <div className="w-full h-2.5 rounded-full bg-m3-bg overflow-hidden border border-m3-outline/40">
                      {barPct > 0 ? (
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{ width: `${barPct}%`, backgroundColor: barColor }}
                        />
                      ) : (
                        <div className="h-full w-1.5 rounded-full bg-slate-300" />
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between md:justify-end gap-5 md:w-[27%] shrink-0">
                    <div className="text-left md:text-right">
                      <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-m3-onSurfaceVariant">
                        Net
                      </span>
                      <span
                        className={`text-base sm:text-lg font-extrabold tabular-nums leading-tight ${
                          isPositive ? 'text-emerald-700' : isNegative ? 'text-rose-700' : 'text-slate-500'
                        }`}
                      >
                        {item.netGain > 0 ? '+' : ''}
                        {item.netGain}
                        <span className="text-[11px] font-semibold ml-0.5 opacity-80">pts</span>
                      </span>
                    </div>
                    <div className="text-right min-w-[66px]">
                      <span className="block text-[10px] font-semibold uppercase tracking-[0.12em] text-m3-onSurfaceVariant mb-0.5">
                        This Week
                      </span>
                      <DeltaBadge delta={item.weekDelta} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const renderChartsPanel = () => {
    if (!series.length) {
      return (
        <div className="bg-m3-surface rounded-command border border-m3-outline shadow-surface p-10 text-center">
          <span className="material-symbols-rounded text-[34px] text-slate-300" aria-hidden="true">
            show_chart
          </span>
          <h3 className="text-base font-extrabold text-m3-onSurface mt-2">
            No progress charts yet
          </h3>
          <p className="text-xs sm:text-sm text-m3-onSurfaceVariant mt-1">
            Once you start logging weekly potential marks, your overall and subject-wise trend graphs will appear here.
          </p>
        </div>
      );
    }

    const w = 820;
    const h = 236;
    const padL = 56;
    const padR = 32;
    const padT = 26;
    const padB = 42;
    const minVal = 0;
    const maxVal = 1300;
    const range = maxVal - minVal;
    const pts = series.map((item, idx) => ({
      x: series.length === 1 ? (padL + w - padR) / 2 : padL + (idx / (series.length - 1)) * (w - padL - padR),
      y: padT + (1 - (Math.min(maxVal, Math.max(minVal, item.total)) - minVal) / range) * (h - padT - padB),
      ...item,
    }));
    const linePath = buildSmoothLinePath(pts);
    const areaPath =
      pts.length > 1
        ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(h - padB).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(h - padB).toFixed(1)} Z`
        : '';
    const groups: Array<'All' | SubjectGroup> = ['All', 'Science', 'Languages', 'Computing'];
    const filteredPapers =
      chartGroupFilter === 'All'
        ? papers
        : papers.filter((p) => getSubjectMetaById(p.subjectId).group === chartGroupFilter);

    return (
      <div className="flex flex-col gap-5">
        <div className="bg-m3-surface rounded-command border border-m3-outline shadow-surface p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-m3-onSurface">
                Overall Potential Marks Trajectory
              </h3>
              <p className="text-xs font-medium text-m3-onSurfaceVariant mt-0.5">
                Combined self-estimated marks out of 1,300
              </p>
            </div>
            <span className="text-xs font-bold text-m3-primary bg-m3-primarySoft px-3 py-1 rounded-full self-start sm:self-auto tabular-nums">
              Current: {series[series.length - 1].total.toLocaleString()} / 1,300
            </span>
          </div>
          <div className="w-full overflow-x-auto">
            <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[540px] h-[236px] block" aria-label="Overall Potential Marks Trajectory Chart">
              <defs>
                <linearGradient id="pm-main-area-grad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#1A56DB" stopOpacity="0.16" />
                  <stop offset="100%" stopColor="#1A56DB" stopOpacity="0.0" />
                </linearGradient>
              </defs>
              {[0, 325, 650, 975, 1300].map((tick) => {
                const ty = padT + (1 - (tick - minVal) / range) * (h - padT - padB);
                return (
                  <g key={tick}>
                    <line x1={padL} y1={ty} x2={w - padR} y2={ty} stroke="#E2E8F0" strokeDasharray="3 4" />
                    <text x={padL - 12} y={ty + 4} textAnchor="end" fill="#64748B" fontSize="11" fontWeight="600">
                      {tick}
                    </text>
                  </g>
                );
              })}
              {areaPath && <path d={areaPath} fill="url(#pm-main-area-grad)" />}
              {pts.length > 1 && <path d={linePath} fill="none" stroke="#1A56DB" strokeWidth="2.8" strokeLinecap="round" />}
              {pts.map((pt, idx) => {
                const isLast = idx === pts.length - 1;
                return (
                  <g key={pt.weekIso}>
                    <circle cx={pt.x} cy={pt.y} r={isLast ? 5.5 : 4} fill={isLast ? '#0F766E' : '#1A56DB'} stroke="#FFFFFF" strokeWidth="2" />
                    <text x={pt.x} y={pt.y - 13} textAnchor="middle" fill={isLast ? '#0F172A' : '#475569'} fontSize="11.5" fontWeight="700">
                      {pt.total}
                    </text>
                    <text x={pt.x} y={h - 20} textAnchor="middle" fill={isLast ? '#0F172A' : '#475569'} fontSize="11" fontWeight={isLast ? '700' : '600'}>
                      {pt.week}
                    </text>
                    <text x={pt.x} y={h - 5} textAnchor="middle" fill="#94A3B8" fontSize="10" fontWeight="500">
                      {pt.date}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div>
            <h3 className="text-base font-extrabold tracking-tight text-m3-onSurface">
              Individual Subject Graphs
            </h3>
            <p className="text-xs font-medium text-m3-onSurfaceVariant">
              Uniform 0–100 scale for accurate comparison
            </p>
          </div>
          <div className="inline-flex items-center p-1 rounded-xl bg-m3-surface border border-m3-outline shadow-sm self-start sm:self-auto max-w-full overflow-x-auto no-scrollbar">
            {groups.map((grp) => (
              <button
                key={grp}
                type="button"
                onClick={() => setChartGroupFilter(grp)}
                className={`cta-press px-3 py-1.5 sm:py-1 min-h-[38px] sm:min-h-0 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors ${
                  chartGroupFilter === grp
                    ? 'bg-m3-onSurface text-white'
                    : 'text-m3-onSurfaceVariant hover:text-m3-onSurface'
                }`}
              >
                {grp}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPapers.map((paper) => {
            const subject = getSubjectMetaById(paper.subjectId);
            const diff =
              paper.currentMark !== null && paper.previousMark !== null
                ? paper.currentMark - paper.previousMark
                : null;
            const sw = 240;
            const sh = 76;
            const spL = 26;
            const spR = 10;
            const spT = 10;
            const spB = 12;
            const sPts = paper.history.map((val, idx) => ({
              x:
                paper.history.length === 1
                  ? (spL + sw - spR) / 2
                  : spL + (idx / (paper.history.length - 1)) * (sw - spL - spR),
              y: spT + (1 - Math.min(100, Math.max(0, val)) / 100) * (sh - spT - spB),
              val,
            }));
            const sLine = buildSmoothLinePath(sPts);
            const sArea =
              sPts.length > 1
                ? `${sLine} L ${sPts[sPts.length - 1].x.toFixed(1)} ${(sh - spB).toFixed(1)} L ${sPts[0].x.toFixed(1)} ${(sh - spB).toFixed(1)} Z`
                : '';
            const last = sPts[sPts.length - 1];
            const gradId = `pm-mini-grad-${paper.subjectId}`;

            return (
              <div
                key={paper.subjectId}
                className="bg-m3-surface rounded-command border border-m3-outline shadow-surface p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-slate-300 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: subject.accentColor }} />
                      <h4 className="text-sm sm:text-[15px] font-bold text-m3-onSurface leading-snug">
                        {subject.title}
                      </h4>
                    </div>
                    <p className="text-[11px] font-semibold mt-0.5 pl-4.5" style={{ color: subject.accentColor }}>
                      {subject.paper || 'Full Paper'}
                    </p>
                  </div>
                  <div className="text-right shrink-0 flex flex-col items-end gap-1">
                    <span className="text-2xl font-extrabold tracking-tight text-m3-onSurface tabular-nums leading-none">
                      {paper.currentMark !== null ? paper.currentMark : '—'}
                      <span className="text-xs font-semibold text-m3-onSurfaceVariant">/100</span>
                    </span>
                    <DeltaBadge delta={diff} />
                  </div>
                </div>
                {sPts.length > 0 ? (
                  <>
                    <svg viewBox={`0 0 ${sw} ${sh}`} className="w-full h-[76px] overflow-visible block" aria-label={`${subject.name} trend`}>
                      <defs>
                        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={subject.accentColor} stopOpacity="0.18" />
                          <stop offset="100%" stopColor={subject.accentColor} stopOpacity="0.0" />
                        </linearGradient>
                      </defs>
                      {[100, 50, 0].map((mark) => {
                        const ry = spT + (1 - mark / 100) * (sh - spT - spB);
                        return (
                          <g key={mark}>
                            <line x1={spL} y1={ry} x2={sw - spR} y2={ry} stroke="#E2E8F0" strokeWidth="0.9" strokeDasharray="2 3" />
                            <text x={spL - 5} y={ry + 3} textAnchor="end" fill="#94A3B8" fontSize="9" fontWeight="600">
                              {mark}
                            </text>
                          </g>
                        );
                      })}
                      {sArea && <path d={sArea} fill={`url(#${gradId})`} />}
                      {sPts.length > 1 && <path d={sLine} fill="none" stroke={subject.accentColor} strokeWidth="2.2" strokeLinecap="round" />}
                      <circle cx={last.x} cy={last.y} r="3.5" fill={subject.accentColor} stroke="#FFFFFF" strokeWidth="1.5" />
                    </svg>
                    <div className="flex items-center justify-between text-[11px] font-semibold text-m3-onSurfaceVariant tabular-nums pt-2 border-t border-m3-outline/60">
                      <span>Start: {paper.history[0]}</span>
                      <span>Peak: {Math.max(...paper.history)}</span>
                      <span className="text-m3-onSurface">Now: {paper.currentMark}</span>
                    </div>
                  </>
                ) : (
                  <p className="text-xs text-m3-onSurfaceVariant py-4">No history recorded yet.</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderHistoryPanel = () => {
    const uniqueWeeks = [...new Set(historyLog.map((e) => e.week))];
    const filtered = historyLog.filter((entry) => {
      const diff = entry.mark !== null && entry.prev !== null ? entry.mark - entry.prev : null;
      if (historyWeekFilter !== 'all' && entry.week !== historyWeekFilter) return false;
      if (historySubjectFilter !== 'all' && entry.subjectId !== historySubjectFilter) return false;
      if (historyStatusFilter === 'improved' && !(diff !== null && diff > 0)) return false;
      if (historyStatusFilter === 'declined' && !(diff !== null && diff < 0)) return false;
      if (historyStatusFilter === 'unchanged' && !(diff === 0 && entry.status === 'assessed')) return false;
      if (historyStatusFilter === 'pending' && entry.status !== 'pending') return false;
      return true;
    });

    return (
      <div className="flex flex-col gap-5">
        <div className="bg-m3-surface rounded-command border border-m3-outline shadow-surface p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 flex-1">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                Week / Date
              </span>
              <select
                value={historyWeekFilter}
                onChange={(e) => setHistoryWeekFilter(e.target.value)}
                className="rounded-xl bg-m3-bg border border-m3-outline px-3 py-2 min-h-[44px] sm:min-h-0 text-xs sm:text-sm font-semibold text-m3-onSurface"
              >
                <option value="all">All Weeks</option>
                {uniqueWeeks.map((wk) => (
                  <option key={wk} value={wk}>
                    {wk}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                Subject Paper
              </span>
              <select
                value={historySubjectFilter}
                onChange={(e) => setHistorySubjectFilter(e.target.value)}
                className="rounded-xl bg-m3-bg border border-m3-outline px-3 py-2 min-h-[44px] sm:min-h-0 text-xs sm:text-sm font-semibold text-m3-onSurface"
              >
                <option value="all">All 13 Papers</option>
                {UNIVERSAL_ACADEMIC_DATA.subjects.map((s) => (
                  <option key={s.subjectId} value={s.subjectId}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                Outcome / Status
              </span>
              <select
                value={historyStatusFilter}
                onChange={(e) => setHistoryStatusFilter(e.target.value)}
                className="rounded-xl bg-m3-bg border border-m3-outline px-3 py-2 min-h-[44px] sm:min-h-0 text-xs sm:text-sm font-semibold text-m3-onSurface"
              >
                <option value="all">All Statuses</option>
                <option value="improved">Improved</option>
                <option value="declined">Declined</option>
                <option value="unchanged">Unchanged</option>
                <option value="pending">Pending</option>
              </select>
            </label>
          </div>
          <button
            type="button"
            onClick={() => {
              setHistoryWeekFilter('all');
              setHistorySubjectFilter('all');
              setHistoryStatusFilter('all');
            }}
            className="cta-press self-start md:self-end px-3.5 py-2 min-h-[44px] sm:min-h-0 rounded-xl text-xs font-bold text-m3-onSurfaceVariant hover:text-m3-onSurface hover:bg-m3-bg border border-m3-outline transition-colors cursor-pointer whitespace-nowrap"
          >
            Reset Filters
          </button>
        </div>

        <div className="bg-m3-surface rounded-command border border-m3-outline shadow-surface overflow-hidden">
          <div className="px-5 sm:px-6 py-3 bg-m3-bg/60 border-b border-m3-outline/80 flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
            <span>Chronological Assessment Log</span>
            <span className="tabular-nums">
              {filtered.length} {filtered.length === 1 ? 'record' : 'records'}
            </span>
          </div>
          {filtered.length > 0 ? (
            <div className="divide-y divide-m3-outline/75">
              {filtered.map((entry) => {
                const subject = getSubjectMetaById(entry.subjectId);
                const diff =
                  entry.mark !== null && entry.prev !== null ? entry.mark - entry.prev : null;
                return (
                  <div
                    key={entry.entryId}
                    className="px-5 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 hover:bg-m3-surfaceHover transition-colors"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <span
                        className="w-1.5 h-8 rounded-full shrink-0"
                        style={{ backgroundColor: subject.accentColor }}
                      />
                      <div className="min-w-0">
                        <p className="text-[14px] sm:text-[15px] font-bold text-m3-onSurface leading-snug">
                          {subject.title}{' '}
                          {subject.paper && (
                            <span className="text-xs font-semibold" style={{ color: subject.accentColor }}>
                              {subject.paper}
                            </span>
                          )}
                        </p>
                        <p className="text-xs font-medium text-m3-onSurfaceVariant mt-0.5">
                          <span className="font-semibold text-m3-onSurface/80">{entry.week}</span> · {entry.date}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-5 pl-5 sm:pl-0 shrink-0">
                      <div className="flex items-baseline gap-2.5 tabular-nums">
                        <span className="text-xs font-semibold text-m3-onSurfaceVariant">
                          {entry.prev !== null ? entry.prev : '—'}
                        </span>
                        <span className="material-symbols-rounded text-[14px] text-slate-300 self-center" aria-hidden="true">
                          arrow_forward
                        </span>
                        <span className="text-lg font-extrabold tracking-tight text-m3-onSurface leading-none">
                          {entry.mark !== null ? entry.mark : '—'}
                          <span className="text-xs font-semibold text-m3-onSurfaceVariant">/100</span>
                        </span>
                      </div>
                      <div className="min-w-[58px] flex justify-end">
                        {entry.status === 'pending' ? (
                          <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-amber-800 bg-amber-100/80 px-2 py-0.5 rounded-md">
                            Pending
                          </span>
                        ) : (
                          <DeltaBadge delta={diff} />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="px-6 py-12 text-center">
              <span className="material-symbols-rounded text-[32px] text-slate-300" aria-hidden="true">
                history
              </span>
              <p className="text-sm font-bold text-m3-onSurface mt-2">
                {historyLog.length === 0 ? 'No assessment history yet' : 'No matching assessments'}
              </p>
              <p className="text-xs font-medium text-m3-onSurfaceVariant mt-0.5">
                {historyLog.length === 0
                  ? 'Your recorded weekly self-assessments will appear here chronologically.'
                  : 'Try clearing one of the active filters.'}
              </p>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div id="page-potential-mark" className="flex-1 flex flex-col gap-5 pb-8" aria-label="Potential Mark">
      <div className="animate-m3-enter flex items-baseline justify-between flex-wrap gap-3 px-0.5">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-m3-onSurface">
            Potential Mark
          </h2>
          <p className="text-xs sm:text-sm font-medium text-m3-onSurfaceVariant mt-0.5">
            Weekly self-estimated HSC performance across all 13 subject papers
          </p>
        </div>
      </div>

      <section
        id="pm-hero-banner"
        aria-label="Overall Expected Performance"
        className="animate-m3-enter pm-hero-bg rounded-command text-white shadow-command border border-white/10 p-4 sm:px-8 sm:py-7 relative overflow-hidden"
      >
        {renderHero()}
      </section>

      <div
        role="tablist"
        aria-label="Potential Mark Sections"
        className="inline-flex items-center p-1 rounded-2xl bg-m3-surface border border-m3-outline shadow-sm self-start max-w-full overflow-x-auto no-scrollbar"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.id)}
              className={`pm-tab-btn cta-press inline-flex items-center gap-1.5 px-4 py-2.5 sm:py-2 min-h-[44px] sm:min-h-0 rounded-xl text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap ${
                isActive
                  ? 'bg-m3-onSurface text-white shadow-sm'
                  : 'text-m3-onSurfaceVariant hover:text-m3-onSurface'
              }`}
            >
              <span className="material-symbols-rounded text-[17px]" aria-hidden="true">
                {tab.icon}
              </span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel">
        {activeTab === 'assessment' && renderAssessmentPanel()}
        {activeTab === 'growth' && renderGrowthPanel()}
        {activeTab === 'charts' && renderChartsPanel()}
        {activeTab === 'history' && renderHistoryPanel()}
      </div>
    </div>
  );
}
