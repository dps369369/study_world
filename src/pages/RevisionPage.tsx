import { useState } from 'react';
import {
  REVISION_PATTERN_PRESETS,
  UNIVERSAL_ACADEMIC_DATA,
  getSubjectMetaById,
} from '../data/universalData';
import {
  persistAddRevisions,
  persistDeleteAllRevisions,
  persistDeleteRevision,
  persistRevisionStatus,
} from '../services/studyWorldStore';
import type {
  RevisionItemRecord,
  RevisionPatternId,
  StudentWorkspaceData,
} from '../types/studyWorld';
import {
  buildRevisionPlanPreview,
  deriveRevisionViewModel,
  formatFullAdmissionDate,
  getTodayISO,
} from '../utils/calculations';

export function RevisionPage({
  workspace,
  onUpdateWorkspace,
}: {
  workspace: StudentWorkspaceData;
  onUpdateWorkspace: React.Dispatch<React.SetStateAction<StudentWorkspaceData | null>>;
}) {
  const [showFullSchedule, setShowFullSchedule] = useState(false);
  const [showMissedDrawer, setShowMissedDrawer] = useState(false);
  const [showPlanner, setShowPlanner] = useState(false);
  const [planSubjectId, setPlanSubjectId] = useState('physics-1st');
  const [planChapterId, setPlanChapterId] = useState('physics-1st-ch-01');
  const [planPattern, setPlanPattern] = useState<RevisionPatternId>('balanced');
  const [planCustomDays, setPlanCustomDays] = useState('1, 3, 7, 14, 30');
  const [planStartDate, setPlanStartDate] = useState(getTodayISO());
  const [planMaxPerDay, setPlanMaxPerDay] = useState(1);
  const [planFeedback, setPlanFeedback] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const vm = deriveRevisionViewModel(workspace.revisions);
  const todayTask = vm.todayTask;
  const visibleUpcoming = showFullSchedule ? vm.upcoming : vm.upcoming.slice(0, 4);

  const planSubject = getSubjectMetaById(planSubjectId);
  const validChapter =
    planSubject.chapters.find((c) => c.chapterId === planChapterId) || planSubject.chapters[0];
  const previewItems = buildRevisionPlanPreview(workspace.revisions, {
    startDate: planStartDate,
    pattern: planPattern,
    customDays: planCustomDays,
    maxPerDay: planMaxPerDay,
  });
  const shiftedCount = previewItems.filter((p) => p.shiftedDays > 0).length;

  const handleCompleteToday = async (rev: RevisionItemRecord, completed: boolean) => {
    setErrorMsg(null);
    const nextStatus = completed ? 'completed' : 'upcoming';
    const todayIso = getTodayISO();

    onUpdateWorkspace((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        revisions: prev.revisions.map((item) =>
          item.revisionId === rev.revisionId
            ? {
                ...item,
                status: nextStatus,
                completedAtIso: completed ? todayIso : null,
                lastRevisedIso: completed ? todayIso : item.lastRevisedIso,
              }
            : item
        ),
      };
    });

    try {
      await persistRevisionStatus(
        workspace.userId,
        rev.revisionId,
        nextStatus,
        completed ? todayIso : null,
        completed ? todayIso : rev.lastRevisedIso
      );
    } catch (err) {
      console.error(err);
      setErrorMsg('Could not update revision status.');
    }
  };

  const handleDeleteRevision = async (revisionId: string, feedbackMessage?: string) => {
    setErrorMsg(null);
    const previousRevisions = workspace.revisions;
    onUpdateWorkspace((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        revisions: prev.revisions.filter((r) => r.revisionId !== revisionId),
      };
    });
    if (feedbackMessage) {
      setPlanFeedback(feedbackMessage);
    }
    try {
      await persistDeleteRevision(workspace.userId, revisionId);
    } catch (err) {
      console.error(err);
      onUpdateWorkspace((prev) => (prev ? { ...prev, revisions: previousRevisions } : prev));
      if (feedbackMessage) setPlanFeedback(null);
      setErrorMsg('Could not remove revision.');
    }
  };

  const handleResetSessions = async () => {
    if (resetting) return;
    setErrorMsg(null);
    setResetting(true);
    const previousRevisions = workspace.revisions;
    const idsToDelete = previousRevisions.map((r) => r.revisionId);
    const clearedCount = idsToDelete.length;

    onUpdateWorkspace((prev) => (prev ? { ...prev, revisions: [] } : prev));
    setConfirmReset(false);
    setShowFullSchedule(false);
    setShowMissedDrawer(false);

    try {
      await persistDeleteAllRevisions(workspace.userId, idsToDelete);
      setPlanFeedback(
        `Revision session reset — cleared ${clearedCount} session${clearedCount === 1 ? '' : 's'}.`
      );
    } catch (err) {
      console.error(err);
      onUpdateWorkspace((prev) => (prev ? { ...prev, revisions: previousRevisions } : prev));
      setErrorMsg('Could not reset revision sessions. Please retry.');
    } finally {
      setResetting(false);
    }
  };

  const handleCreatePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!validChapter) return;

    const newItems: RevisionItemRecord[] = previewItems.map((it, idx) => ({
      revisionId: `rev-${Date.now()}-${idx}`,
      subjectId: planSubject.subjectId,
      chapterId: validChapter.chapterId,
      subject: planSubject.name,
      chapterNum: validChapter.label,
      title: validChapter.title,
      cycle: it.cycle,
      isoDate: it.finalDate,
      shiftedDays: it.shiftedDays,
      accent: planSubject.accentColor,
      status: 'upcoming',
      lastRevisedIso: null,
      completedAtIso: null,
    }));

    onUpdateWorkspace((prev) => {
      if (!prev) return prev;
      return { ...prev, revisions: [...prev.revisions, ...newItems] };
    });

    setShowPlanner(false);
    setPlanFeedback(
      `Added ${newItems.length} revision sessions for ${planSubject.name} (${validChapter.label})${
        shiftedCount
          ? ` — ${shiftedCount} overlapping date${shiftedCount === 1 ? '' : 's'} shifted automatically`
          : ''
      }.`
    );

    try {
      await persistAddRevisions(workspace.userId, newItems);
    } catch (err) {
      console.error(err);
      setErrorMsg('Could not save revision plan. Please retry.');
    }
  };

  return (
    <div id="page-revision" className="flex-1 flex flex-col gap-5 pb-8" aria-label="Revision">
      {/* Header */}
      <div className="animate-m3-enter flex items-start sm:items-end justify-between flex-wrap gap-3 px-0.5">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-m3-onSurface">
            Revision
          </h2>
          <p className="text-xs sm:text-sm font-medium text-m3-onSurfaceVariant mt-0.5">
            Revise consistently. Remember longer.
          </p>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-xs font-semibold text-m3-onSurfaceVariant hidden sm:inline">
            {vm.todayDateLabel}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
              !todayTask
                ? 'bg-slate-100 text-slate-600 border border-slate-200'
                : todayTask.status === 'completed'
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-m3-primarySoft text-m3-primary border border-blue-200/80'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                !todayTask
                  ? 'bg-slate-400'
                  : todayTask.status === 'completed'
                  ? 'bg-emerald-500'
                  : 'bg-m3-primary'
              }`}
            />
            {!todayTask
              ? 'No Sessions Due'
              : todayTask.status === 'completed'
              ? 'Completed Today'
              : '1 Session Due Today'}
          </span>
          {workspace.revisions.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setConfirmReset((v) => !v);
                setPlanFeedback(null);
              }}
              className={`cta-press inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 rounded-full border text-xs font-bold transition cursor-pointer ${
                confirmReset
                  ? 'bg-rose-50 border-rose-300 text-rose-700'
                  : 'bg-m3-surface border-m3-outline text-m3-onSurfaceVariant hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50/70'
              }`}
            >
              <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
                restart_alt
              </span>
              <span>Reset Session</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowPlanner((v) => !v);
              setConfirmReset(false);
              setPlanFeedback(null);
            }}
            className="cta-press inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-4 py-2 sm:py-1.5 rounded-full bg-m3-onSurface hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition cursor-pointer"
          >
            <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
              {showPlanner ? 'close' : 'add'}
            </span>
            <span>{showPlanner ? 'Hide Planner' : 'Create Revision Plan'}</span>
          </button>
        </div>
      </div>

      {confirmReset && workspace.revisions.length > 0 && (
        <div
          role="alertdialog"
          aria-label="Confirm reset revision session"
          className="animate-m3-enter rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-2.5 text-xs sm:text-sm font-semibold text-rose-900">
            <span className="material-symbols-rounded text-[20px] text-rose-600 shrink-0" aria-hidden="true">
              warning
            </span>
            <span>
              Reset all {workspace.revisions.length} revision session{workspace.revisions.length === 1 ? '' : 's'} (today, upcoming, completed, and missed)?
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              disabled={resetting}
              className="px-3.5 py-1.5 rounded-xl bg-white border border-rose-200 text-xs font-bold text-m3-onSurfaceVariant hover:text-m3-onSurface transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleResetSessions()}
              disabled={resetting}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold shadow-sm transition cursor-pointer"
            >
              <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                restart_alt
              </span>
              <span>{resetting ? 'Resetting...' : 'Reset All'}</span>
            </button>
          </div>
        </div>
      )}

      {planFeedback && (
        <div className="animate-m3-enter rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm font-semibold text-emerald-800">
          <span className="inline-flex items-center gap-2">
            <span className="material-symbols-rounded text-[18px] text-emerald-600" aria-hidden="true">
              check_circle
            </span>
            {planFeedback}
          </span>
          <button
            type="button"
            onClick={() => setPlanFeedback(null)}
            className="text-emerald-700 hover:text-emerald-900 font-bold cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {errorMsg && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-semibold text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* Create Revision Plan Card */}
      {showPlanner && (
        <section
          aria-label="Create Revision Plan"
          className="animate-m3-enter bg-m3-surface rounded-command border border-m3-outline shadow-surface overflow-hidden"
        >
          <div
            className="px-6 py-4 border-b border-m3-outline/80 flex items-center justify-between flex-wrap gap-3"
            style={{ background: 'linear-gradient(135deg, #FFFFFF 40%, #EFF6FF 100%)' }}
          >
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-m3-primarySoft text-m3-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-rounded text-[20px]" aria-hidden="true">
                  auto_awesome
                </span>
              </div>
              <div>
                <h3 className="text-base font-extrabold tracking-tight text-m3-onSurface">
                  Create Revision Plan
                </h3>
                <p className="text-xs font-medium text-m3-onSurfaceVariant">
                  Pick a variable interval pattern — overlapping days shift automatically
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPlanner(false)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white border border-m3-outline text-xs font-bold text-m3-onSurfaceVariant hover:text-m3-onSurface cursor-pointer"
            >
              <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                close
              </span>
              <span>Close</span>
            </button>
          </div>

          <form onSubmit={(e) => void handleCreatePlan(e)} className="p-5 sm:p-6 flex flex-col gap-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                  Subject
                </span>
                <select
                  value={planSubject.subjectId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setPlanSubjectId(nextId);
                    const sub = getSubjectMetaById(nextId);
                    setPlanChapterId(sub.chapters[0]?.chapterId || '');
                  }}
                  className="rounded-xl bg-slate-50 border border-m3-outline px-3 py-2 text-xs sm:text-sm font-semibold text-m3-onSurface focus:outline-none focus:border-m3-primary"
                >
                  {UNIVERSAL_ACADEMIC_DATA.subjects.map((s) => (
                    <option key={s.subjectId} value={s.subjectId}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                  Chapter
                </span>
                <select
                  value={validChapter?.chapterId || ''}
                  onChange={(e) => setPlanChapterId(e.target.value)}
                  className="rounded-xl bg-slate-50 border border-m3-outline px-3 py-2 text-xs sm:text-sm font-semibold text-m3-onSurface focus:outline-none focus:border-m3-primary"
                >
                  {planSubject.chapters.map((c) => (
                    <option key={c.chapterId} value={c.chapterId}>
                      {c.label}: {c.title}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                  Start Date
                </span>
                <input
                  type="date"
                  required
                  value={planStartDate}
                  onChange={(e) => {
                    if (e.target.value) setPlanStartDate(e.target.value);
                  }}
                  className="rounded-xl bg-slate-50 border border-m3-outline px-3 py-2 text-xs sm:text-sm font-semibold text-m3-onSurface focus:outline-none focus:border-m3-primary"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                  Max Per Day
                </span>
                <select
                  value={planMaxPerDay}
                  onChange={(e) => setPlanMaxPerDay(Number(e.target.value) || 1)}
                  className="rounded-xl bg-slate-50 border border-m3-outline px-3 py-2 text-xs sm:text-sm font-semibold text-m3-onSurface focus:outline-none focus:border-m3-primary"
                >
                  <option value={1}>1 session / day</option>
                  <option value={2}>2 sessions / day</option>
                  <option value={3}>3 sessions / day</option>
                </select>
              </label>
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                Spacing Pattern
              </span>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                {Object.values(REVISION_PATTERN_PRESETS).map((p) => {
                  const active = planPattern === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPlanPattern(p.id)}
                      className={`text-left rounded-2xl border p-3 transition cursor-pointer ${
                        active
                          ? 'bg-m3-primarySoft border-m3-primary/50 shadow-sm'
                          : 'bg-slate-50/70 border-m3-outline hover:bg-slate-100/70'
                      }`}
                    >
                      <div className={`text-xs sm:text-sm font-extrabold ${active ? 'text-m3-primary' : 'text-m3-onSurface'}`}>
                        {p.label}
                      </div>
                      <div className="text-[11px] font-medium text-m3-onSurfaceVariant mt-0.5">
                        {p.id === 'custom' ? p.summary : `${p.intervals.join(' · ')} d`}
                      </div>
                    </button>
                  );
                })}
              </div>

              {planPattern === 'custom' && (
                <label className="flex flex-col gap-1 mt-1 max-w-md">
                  <span className="text-[10px] font-bold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                    Custom Day Intervals (comma-separated)
                  </span>
                  <input
                    type="text"
                    value={planCustomDays}
                    onChange={(e) => setPlanCustomDays(e.target.value)}
                    placeholder="e.g. 1, 3, 7, 14, 30"
                    className="rounded-xl bg-white border border-m3-outline px-3 py-2 text-xs sm:text-sm font-semibold text-m3-onSurface focus:outline-none focus:border-m3-primary"
                  />
                </label>
              )}
            </div>

            <div className="rounded-2xl bg-slate-50/80 border border-m3-outline/80 p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                  Generated Schedule Preview ({previewItems.length} sessions)
                </span>
                {shiftedCount > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200/80">
                    <span className="material-symbols-rounded text-[13px]" aria-hidden="true">
                      swap_horiz
                    </span>
                    {shiftedCount} overlap{shiftedCount === 1 ? '' : 's'} shifted automatically
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                    <span className="material-symbols-rounded text-[13px]" aria-hidden="true">
                      check_circle
                    </span>
                    No overlaps
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {previewItems.map((it) => (
                  <div
                    key={it.cycle}
                    className={`rounded-xl bg-white border ${
                      it.shiftedDays > 0 ? 'border-amber-300' : 'border-m3-outline/80'
                    } px-3 py-2.5 flex flex-col gap-1`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-m3-onSurfaceVariant">
                        {it.cycle}
                      </span>
                      <span className="text-[10px] font-bold text-slate-400">+{it.gapDays}d</span>
                    </div>
                    <span className="text-sm font-extrabold text-m3-onSurface tabular-nums">
                      {it.dateShort}
                    </span>
                    {it.shiftedDays > 0 ? (
                      <span className="self-start text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                        Moved +{it.shiftedDays}d
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-m3-onSurfaceVariant">
                        In {it.daysLeft}d
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 flex-wrap">
              <button
                type="button"
                onClick={() => setShowPlanner(false)}
                className="px-4 py-2 rounded-xl border border-m3-outline bg-white text-xs sm:text-sm font-semibold text-m3-onSurfaceVariant hover:text-m3-onSurface cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                style={{ backgroundColor: planSubject.accentColor }}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-xs sm:text-sm font-bold shadow-sm hover:opacity-95 transition cursor-pointer"
              >
                <span className="material-symbols-rounded text-[18px]" aria-hidden="true">
                  event_available
                </span>
                <span>Add {previewItems.length} Sessions to Plan</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Today's Revision */}
      {todayTask ? (
        <section
          aria-label="Today's Revision"
          style={{
            background: `linear-gradient(145deg, #FFFFFF 32%, ${
              todayTask.status === 'completed' ? '#ECFDF5' : getSubjectMetaById(todayTask.subjectId).badgeBg
            } 100%)`,
            borderColor:
              todayTask.status === 'completed'
                ? '#A7F3D0'
                : getSubjectMetaById(todayTask.subjectId).borderTint,
          }}
          className="animate-m3-enter relative overflow-hidden rounded-command border shadow-surface p-6 sm:p-8 flex flex-col gap-6"
        >
          <div
            className="absolute left-0 top-0 bottom-0 w-1.5"
            style={{
              backgroundColor: todayTask.status === 'completed' ? '#059669' : todayTask.accent,
            }}
          />
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pl-1.5">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="text-[11px] font-bold uppercase tracking-[0.16em]"
                  style={{
                    color: todayTask.status === 'completed' ? '#059669' : todayTask.accent,
                  }}
                >
                  Today&apos;s Revision
                </span>
                <span className="text-slate-300">·</span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-white border border-m3-outline text-m3-onSurface">
                  {todayTask.cycle}
                </span>
              </div>
              <h3 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-m3-onSurface leading-tight">
                {todayTask.chapterNum}: {todayTask.title}
              </h3>
              <p className="text-sm sm:text-base font-bold" style={{ color: todayTask.accent }}>
                {todayTask.subject}
              </p>
              <div className="flex items-center flex-wrap gap-x-5 gap-y-1 pt-2 text-xs text-m3-onSurfaceVariant font-medium">
                <span>
                  Last revised:{' '}
                  <strong className="text-m3-onSurface">
                    {todayTask.lastRevisedIso
                      ? formatFullAdmissionDate(todayTask.lastRevisedIso)
                      : 'First cycle'}
                  </strong>
                </span>
                <span>
                  Scheduled:{' '}
                  <strong className="text-m3-onSurface">
                    {formatFullAdmissionDate(todayTask.isoDate)}
                  </strong>
                </span>
              </div>
            </div>
            <div className="flex flex-col items-start md:items-end gap-2.5 shrink-0">
              {todayTask.status === 'completed' ? (
                <>
                  <div className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold shadow-sm">
                    <span className="material-symbols-rounded text-[19px]" aria-hidden="true">
                      check_circle
                    </span>
                    <span>Revision Completed</span>
                  </div>
                  <div className="flex items-center gap-3 flex-wrap">
                    <button
                      type="button"
                      onClick={() => void handleCompleteToday(todayTask, false)}
                      className="text-xs font-semibold text-m3-onSurfaceVariant hover:text-m3-onSurface underline cursor-pointer"
                    >
                      Undo completion
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleDeleteRevision(
                          todayTask.revisionId,
                          `Deleted today's mission: ${todayTask.subject} (${todayTask.chapterNum}).`
                        )
                      }
                      aria-label={`Delete today's mission ${todayTask.subject} ${todayTask.chapterNum}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-800 transition cursor-pointer"
                    >
                      <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                        delete
                      </span>
                      <span>Delete Mission</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void handleCompleteToday(todayTask, true)}
                    style={{ backgroundColor: todayTask.accent }}
                    className="cta-press inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-3 rounded-xl text-white text-sm font-bold shadow-sm hover:opacity-95 transition cursor-pointer"
                  >
                    <span className="material-symbols-rounded text-[19px]" aria-hidden="true">
                      task_alt
                    </span>
                    <span>Complete Revision</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleDeleteRevision(
                        todayTask.revisionId,
                        `Deleted today's mission: ${todayTask.subject} (${todayTask.chapterNum}).`
                      )
                    }
                    aria-label={`Delete today's mission ${todayTask.subject} ${todayTask.chapterNum}`}
                    className="cta-press inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-0 px-3 py-1.5 rounded-xl bg-white/90 hover:bg-rose-50 border border-m3-outline hover:border-rose-200 text-xs font-bold text-m3-onSurfaceVariant hover:text-rose-700 transition cursor-pointer"
                  >
                    <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                      delete
                    </span>
                    <span>Delete Mission</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </section>
      ) : (
        <section
          aria-label="Today's Revision"
          className="animate-m3-enter bg-m3-surface rounded-command border border-m3-outline shadow-surface p-8 text-center flex flex-col items-center gap-2"
        >
          <span className="material-symbols-rounded text-[36px] text-slate-300" aria-hidden="true">
            event_available
          </span>
          <h3 className="text-lg font-extrabold text-m3-onSurface">
            No revision scheduled for today
          </h3>
          <p className="text-xs sm:text-sm text-m3-onSurfaceVariant max-w-md">
            Create a revision plan above to schedule spaced-repetition sessions automatically.
          </p>
        </section>
      )}

      {/* Live 7-Day Revision Calendar */}
      <section
        aria-label="Revision Calendar"
        className="bg-m3-surface rounded-command border border-m3-outline shadow-surface p-5 sm:p-6 flex flex-col gap-4"
      >
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h3 className="text-sm sm:text-base font-extrabold text-m3-onSurface">
            7-Day Revision Calendar
          </h3>
          <div className="flex items-center flex-wrap gap-x-4 gap-y-1.5 text-[11px] font-semibold text-m3-onSurfaceVariant">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              Completed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-m3-primary ring-2 ring-blue-200" />
              Today
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full border-2 border-sky-500 bg-white" />
              Scheduled
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500" />
              Missed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-300" />
              Unscheduled
            </span>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 sm:gap-3">
          {vm.weekDays.map((d) => {
            const dot = {
              completed: <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />,
              today: <span className="w-2.5 h-2.5 rounded-full bg-m3-primary ring-4 ring-blue-100" />,
              scheduled: <span className="w-2.5 h-2.5 rounded-full border-2 border-sky-500 bg-white" />,
              missed: <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />,
              unscheduled: <span className="w-2 h-2 rounded-full bg-slate-300" />,
            }[d.status];

            return (
              <div
                key={d.iso}
                className={`rounded-2xl py-2.5 px-0.5 sm:py-3 sm:px-1.5 flex flex-col items-center justify-center gap-1.5 border transition ${
                  d.isToday
                    ? 'bg-m3-primarySoft/70 border-m3-primary/40 shadow-sm'
                    : 'bg-slate-50/70 border-m3-outline/70'
                }`}
              >
                <span
                  className={`text-[10px] sm:text-[11px] font-bold uppercase tracking-wider ${
                    d.isToday ? 'text-m3-primary' : 'text-m3-onSurfaceVariant'
                  }`}
                >
                  {d.day}
                </span>
                <span
                  className={`text-base sm:text-lg font-extrabold tabular-nums ${
                    d.isToday ? 'text-m3-primary' : 'text-m3-onSurface'
                  }`}
                >
                  {d.date}
                </span>
                <div className="mt-0.5 flex items-center justify-center h-3">{dot}</div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Upcoming Revisions */}
      <section
        aria-label="Upcoming Revisions"
        className="bg-m3-surface rounded-command border border-m3-outline shadow-surface p-5 sm:p-6 flex flex-col gap-4"
      >
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <h3 className="text-base font-extrabold text-m3-onSurface">Upcoming Revisions</h3>
            <p className="text-xs text-m3-onSurfaceVariant">
              Chronological spaced-repetition queue
            </p>
          </div>
          {vm.upcoming.length > 4 && (
            <button
              type="button"
              onClick={() => setShowFullSchedule((v) => !v)}
              className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-m3-primarySoft text-m3-primary text-xs font-bold hover:bg-blue-100/80 transition cursor-pointer"
            >
              <span>{showFullSchedule ? 'Show Fewer' : 'View Full Schedule'}</span>
              <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
                {showFullSchedule ? 'expand_less' : 'expand_more'}
              </span>
            </button>
          )}
        </div>

        {visibleUpcoming.length > 0 ? (
          <div className="relative flex flex-col">
            <div
              className="hidden sm:block absolute left-[76px] top-4 bottom-4 w-px bg-m3-outline"
              aria-hidden="true"
            />
            {visibleUpcoming.map((item) => (
              <div
                key={item.revisionId}
                className="rev-timeline-row rounded-2xl px-3 sm:px-4 py-3.5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5"
              >
                <div className="sm:w-14 shrink-0 flex items-center sm:flex-col sm:items-end gap-2 sm:gap-0">
                  <span className="text-xs font-extrabold text-m3-onSurface tabular-nums">
                    {item.dateShort}
                  </span>
                </div>
                <div className="hidden sm:flex items-center justify-center w-4 shrink-0 relative z-10">
                  <span
                    className="rev-timeline-node w-3 h-3 rounded-full border-2 border-white shadow-sm"
                    style={{ backgroundColor: item.accent }}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold" style={{ color: item.accent }}>
                      {item.subject}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="text-[11px] font-semibold text-m3-onSurfaceVariant">
                      {item.cycle}
                    </span>
                    {item.shiftedDays > 0 && (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-800">
                        +{item.shiftedDays}d shifted
                      </span>
                    )}
                  </div>
                  <div className="text-sm sm:text-[15px] font-bold text-m3-onSurface mt-0.5">
                    <span className="text-m3-onSurfaceVariant font-semibold">
                      {item.chapterNum}:
                    </span>{' '}
                    {item.title}
                  </div>
                </div>
                <div className="flex items-center gap-2 sm:justify-end shrink-0">
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-m3-onSurface tabular-nums">
                    In {item.daysLeft} {item.daysLeft === 1 ? 'day' : 'days'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteRevision(item.revisionId)}
                    className="text-slate-400 hover:text-rose-600 p-1 rounded-lg transition cursor-pointer"
                    title="Delete scheduled revision"
                    aria-label={`Delete ${item.subject} ${item.chapterNum} ${item.cycle}`}
                  >
                    <span className="material-symbols-rounded text-[18px]" aria-hidden="true">
                      delete
                    </span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-8 text-center text-xs sm:text-sm font-medium text-m3-onSurfaceVariant">
            No upcoming revisions scheduled yet.
          </div>
        )}
      </section>

      {/* Revision Overview + Missed Drawer */}
      <section
        aria-label="Revision Overview"
        className="bg-m3-surface rounded-command border border-m3-outline shadow-surface overflow-hidden"
      >
        <div className="grid grid-cols-3 divide-x divide-m3-outline">
          <div className="p-3 sm:p-6 flex flex-col sm:flex-row items-center text-center sm:text-left gap-1.5 sm:gap-4 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <span className="material-symbols-rounded text-[19px] sm:text-[22px]" aria-hidden="true">
                check_circle
              </span>
            </div>
            <div className="min-w-0">
              <span className="block text-xl sm:text-2xl font-extrabold text-m3-onSurface tabular-nums leading-none">
                {vm.overviewCounts.completed}
              </span>
              <span className="block text-[10px] sm:text-xs font-semibold text-m3-onSurfaceVariant mt-1 truncate">
                <span className="sm:hidden">Completed</span>
                <span className="hidden sm:inline">Completed Revisions</span>
              </span>
            </div>
          </div>

          <div className="p-3 sm:p-6 flex flex-col sm:flex-row items-center text-center sm:text-left gap-1.5 sm:gap-4 min-w-0">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
              <span className="material-symbols-rounded text-[19px] sm:text-[22px]" aria-hidden="true">
                event_upcoming
              </span>
            </div>
            <div className="min-w-0">
              <span className="block text-xl sm:text-2xl font-extrabold text-m3-onSurface tabular-nums leading-none">
                {vm.overviewCounts.upcoming}
              </span>
              <span className="block text-[10px] sm:text-xs font-semibold text-m3-onSurfaceVariant mt-1 truncate">
                <span className="sm:hidden">Upcoming</span>
                <span className="hidden sm:inline">Upcoming Revisions</span>
              </span>
            </div>
          </div>

          <div className="p-3 sm:p-6 flex flex-col sm:flex-row items-center sm:justify-between text-center sm:text-left gap-1.5 sm:gap-3 min-w-0">
            <div className="flex flex-col sm:flex-row items-center gap-1.5 sm:gap-4 min-w-0">
              <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <span className="material-symbols-rounded text-[19px] sm:text-[22px]" aria-hidden="true">
                  history_toggle_off
                </span>
              </div>
              <div className="min-w-0">
                <span className="block text-xl sm:text-2xl font-extrabold text-m3-onSurface tabular-nums leading-none">
                  {vm.overviewCounts.missed}
                </span>
                <span className="block text-[10px] sm:text-xs font-semibold text-m3-onSurfaceVariant mt-1 truncate">
                  <span className="sm:hidden">Missed</span>
                  <span className="hidden sm:inline">Missed Revisions</span>
                </span>
              </div>
            </div>
            {vm.missedList.length > 0 && (
              <button
                type="button"
                onClick={() => setShowMissedDrawer((v) => !v)}
                className="hidden sm:inline-flex px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition cursor-pointer shrink-0"
              >
                {showMissedDrawer ? 'Hide' : 'View missed'}
              </button>
            )}
          </div>
        </div>
        {vm.missedList.length > 0 && (
          <div className="sm:hidden border-t border-m3-outline px-4 py-2 bg-rose-50/40 flex justify-center">
            <button
              type="button"
              onClick={() => setShowMissedDrawer((v) => !v)}
              className="cta-press inline-flex items-center justify-center gap-1 min-h-[40px] px-4 py-1.5 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold transition cursor-pointer"
            >
              <span>{showMissedDrawer ? 'Hide missed sessions' : `View ${vm.missedList.length} missed`}</span>
            </button>
          </div>
        )}

        {showMissedDrawer && vm.missedList.length > 0 && (
          <div className="border-t border-m3-outline bg-rose-50/35 px-5 sm:px-6 py-4 flex flex-col gap-2.5">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-rose-700">
              Missed Sessions Requiring Catch-Up
            </span>
            {vm.missedList.map((m) => (
              <div
                key={m.revisionId}
                className="bg-white rounded-xl border border-rose-200/70 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: m.accent }}
                  />
                  <div>
                    <span className="text-sm font-bold text-m3-onSurface">
                      {m.chapterNum}: {m.title}
                    </span>
                    <span className="block text-xs font-medium text-m3-onSurfaceVariant">
                      {m.subject} · {m.cycle}
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="text-xs font-semibold text-rose-700">
                    Missed on {m.missedDate}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteRevision(m.revisionId)}
                    className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold transition cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
