import {
  REVISION_PATTERN_PRESETS,
  UNIVERSAL_ACADEMIC_DATA,
  getSubjectMetaById,
} from '../data/universalData';
import type {
  AdmissionTrackId,
  PotentialMarkHistoryEntry,
  PotentialMarkPaperRecord,
  RevisionItemRecord,
  RevisionPatternId,
  StudentWorkspaceData,
} from '../types/studyWorld';

export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

export function parseISODateLocal(isoString: string): Date {
  const [y, m, d] = isoString.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function formatISODateLocal(dateObj: Date): string {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getTodayISO(now: Date = new Date()): string {
  return formatISODateLocal(now);
}

export function addDaysToISODate(isoDate: string, days: number): string {
  const d = parseISODateLocal(isoDate);
  d.setDate(d.getDate() + days);
  return formatISODateLocal(d);
}

export function formatFullAdmissionDate(isoString: string | null): string {
  if (!isoString) return 'Not scheduled';
  return parseISODateLocal(isoString).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortAdmissionDate(isoString: string | null): string {
  if (!isoString) return '—';
  return parseISODateLocal(isoString).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function computeRemainingDays(targetIsoDate: string | null, todayIso: string = getTodayISO()): number | null {
  if (!targetIsoDate) return null;
  const refDate = parseISODateLocal(todayIso);
  const targetDate = parseISODateLocal(targetIsoDate);
  return Math.max(0, Math.round((targetDate.getTime() - refDate.getTime()) / (1000 * 60 * 60 * 24)));
}

export function calculateCoveragePercent(completed: number, total: number): number {
  if (!total || total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((completed / total) * 100)));
}

export function getSaturdayCycleInfo(now: Date = new Date()) {
  const todayIso = getTodayISO(now);
  const today = parseISODateLocal(todayIso);
  const dow = today.getDay(); // 0 = Sun ... 6 = Sat
  const isSaturday = dow === 6;
  const daysUntilSaturday = isSaturday ? 0 : (6 - dow + 7) % 7;
  const nextSatIso = addDaysToISODate(todayIso, daysUntilSaturday);
  const mostRecentSatIso = isSaturday ? todayIso : addDaysToISODate(todayIso, -((dow + 1) % 7));
  return {
    isSaturday,
    daysUntilSaturday,
    nextSatIso,
    mostRecentSatIso,
    nextSatLabel: formatFullAdmissionDate(nextSatIso),
    statusText: isSaturday
      ? 'Open Today (Saturday)'
      : `Locked · Opens Saturday (${daysUntilSaturday}d)`,
  };
}

/**
 * Carries forward unchanged Saturday marks from the previous cycle.
 * Keeps `null` strictly distinct from an actual score of `0`.
 */
export function carryForwardUnchangedWeeklyMarks(
  papers: PotentialMarkPaperRecord[],
  saturdayIso: string
): PotentialMarkPaperRecord[] {
  return papers.map((paper) => {
    if (paper.lastAssessedWeekIso === saturdayIso) return paper;
    if (paper.currentMark !== null) {
      return {
        ...paper,
        previousMark: paper.currentMark,
        prevMarks: paper.marks ? { ...paper.marks } : (paper.prevMarks ?? null),
        status: 'pending' as const,
        history: [...paper.history, paper.currentMark],
        lastAssessedWeekIso: saturdayIso,
      };
    }
    if (paper.previousMark !== null) {
      return {
        ...paper,
        currentMark: paper.previousMark,
        marks: paper.prevMarks ? { ...paper.prevMarks } : paper.marks,
        status: 'pending' as const,
        history: [...paper.history, paper.previousMark],
        lastAssessedWeekIso: saturdayIso,
      };
    }
    return paper;
  });
}

export interface OverallTrajectoryPoint {
  week: string;
  date: string;
  weekIso: string;
  total: number;
}

export function buildOverallTrajectory(
  historyLog: PotentialMarkHistoryEntry[],
  papers: PotentialMarkPaperRecord[]
): OverallTrajectoryPoint[] {
  if (!historyLog.length) {
    const assessed = papers.filter((p) => p.currentMark !== null);
    if (!assessed.length) return [];
    const total = assessed.reduce((sum, p) => sum + (p.currentMark as number), 0);
    return [{ week: 'Current', date: 'Now', weekIso: getTodayISO(), total }];
  }

  const byWeek = new Map<string, { week: string; date: string; weekIso: string; scores: Map<string, number> }>();
  const sorted = [...historyLog].sort((a, b) => a.weekIso.localeCompare(b.weekIso));

  for (const entry of sorted) {
    if (entry.mark === null) continue;
    if (!byWeek.has(entry.weekIso)) {
      byWeek.set(entry.weekIso, {
        week: entry.week,
        date: entry.date,
        weekIso: entry.weekIso,
        scores: new Map(),
      });
    }
    byWeek.get(entry.weekIso)!.scores.set(entry.subjectId, entry.mark);
  }

  const runningScores = new Map<string, number>();
  const points: OverallTrajectoryPoint[] = [];

  for (const group of byWeek.values()) {
    group.scores.forEach((mark, subjectId) => runningScores.set(subjectId, mark));
    let total = 0;
    runningScores.forEach((mark) => {
      total += mark;
    });
    points.push({
      week: group.week.replace(/^Week\s+/i, 'W'),
      date: formatShortAdmissionDate(group.weekIso),
      weekIso: group.weekIso,
      total,
    });
  }

  // Reflect latest in-memory updates on the most recent week point
  if (points.length) {
    const currentTotal = papers
      .filter((p) => p.currentMark !== null)
      .reduce((sum, p) => sum + (p.currentMark as number), 0);
    if (papers.some((p) => p.currentMark !== null)) {
      points[points.length - 1] = { ...points[points.length - 1], total: currentTotal };
    }
  }

  return points.slice(-6);
}

export function computePotentialMarkSummary(papers: PotentialMarkPaperRecord[]) {
  const assessedOrValued = papers.filter((p) => p.currentMark !== null);
  const assessedCount = papers.filter((p) => p.status === 'assessed').length;
  const hasAnyMarks = assessedOrValued.length > 0;

  const totalCurrent = hasAnyMarks
    ? assessedOrValued.reduce((sum, p) => sum + (p.currentMark as number), 0)
    : null;
  const prevPapers = papers.filter((p) => p.previousMark !== null);
  const totalPrevious = prevPapers.length
    ? prevPapers.reduce((sum, p) => sum + (p.previousMark as number), 0)
    : null;
  const deltaMarks =
    totalCurrent !== null && totalPrevious !== null ? totalCurrent - totalPrevious : null;
  const percentage =
    totalCurrent !== null ? (totalCurrent / UNIVERSAL_ACADEMIC_DATA.maxTotalMarks) * 100 : null;
  const prevPercentage =
    totalPrevious !== null ? (totalPrevious / UNIVERSAL_ACADEMIC_DATA.maxTotalMarks) * 100 : null;
  const deltaPercent =
    percentage !== null && prevPercentage !== null ? percentage - prevPercentage : null;

  let projectedGrade = '—';
  let projectedGpa = '—';
  if (percentage !== null) {
    if (percentage >= 80) {
      projectedGrade = 'A+';
      projectedGpa = '5.00';
    } else if (percentage >= 70) {
      projectedGrade = 'A';
      projectedGpa = '4.00';
    } else if (percentage >= 60) {
      projectedGrade = 'A-';
      projectedGpa = '3.50';
    } else {
      projectedGrade = 'B';
      projectedGpa = '3.00';
    }
  }

  return {
    hasAnyMarks,
    totalCurrent,
    totalPrevious,
    deltaMarks,
    percentage,
    deltaPercent,
    assessedCount,
    totalPapers: papers.length,
    pendingCount: papers.length - assessedCount,
    projectedGrade,
    projectedGpa,
  };
}

export function getSubjectProgressStats(workspace: StudentWorkspaceData, subjectId: string) {
  const subject = getSubjectMetaById(subjectId);
  const prog = workspace.subjectProgress[subjectId] || {
    subjectId,
    completedChapterIds: [],
    completedTopicIds: [],
  };
  const validChapterIds = new Set(subject.chapters.map((ch) => ch.chapterId));
  const completedChapterIds = prog.completedChapterIds.filter((id) => validChapterIds.has(id));
  const totalChapters = subject.chapters.length;
  const completedChapters = completedChapterIds.length;

  const validTopicIds = new Set<string>();
  for (const ch of subject.chapters) {
    for (const t of ch.topics) {
      validTopicIds.add(t.topicId);
    }
  }
  const hasTopics = validTopicIds.size > 0;
  const totalTopics = validTopicIds.size;
  const completedTopicIds = prog.completedTopicIds.filter((id) => validTopicIds.has(id));
  const completedTopics = completedTopicIds.length;

  const coveragePercent =
    hasTopics && totalTopics > 0 && completedTopics > 0
      ? calculateCoveragePercent(completedTopics, totalTopics)
      : calculateCoveragePercent(completedChapters, totalChapters);

  return {
    hasTopics,
    completedChapters,
    totalChapters,
    completedTopics,
    totalTopics,
    completedChapterIds,
    completedTopicIds,
    coveragePercent,
  };
}

export function getUpcomingExamsViewModel(workspace: StudentWorkspaceData, todayIso: string = getTodayISO()) {
  const collegeSorted = [...workspace.exams.collegeSchedule].sort((a, b) => a.date.localeCompare(b.date));
  const nearestCollege = collegeSorted[0] || null;
  const items = [
    {
      id: 'college-exam',
      name: nearestCollege ? nearestCollege.name : 'College Exam',
      daysRemaining: nearestCollege ? computeRemainingDays(nearestCollege.date, todayIso) : null,
    },
    {
      id: 'medical-mock',
      name: 'Medical Mock Exam',
      daysRemaining: workspace.exams.medical.nextExamDate
        ? computeRemainingDays(workspace.exams.medical.nextExamDate, todayIso)
        : null,
    },
    {
      id: 'du-mock',
      name: 'Dhaka University Mock Exam',
      daysRemaining: workspace.exams['dhaka-university'].nextExamDate
        ? computeRemainingDays(workspace.exams['dhaka-university'].nextExamDate, todayIso)
        : null,
    },
  ];

  let nearestIdx = -1;
  let minDays = Infinity;
  items.forEach((it, idx) => {
    if (it.daysRemaining !== null && it.daysRemaining < minDays) {
      minDays = it.daysRemaining;
      nearestIdx = idx;
    }
  });

  return items.map((it, idx) => ({ ...it, isNearest: idx === nearestIdx }));
}

export function getDashboardSyllabusViewModel(workspace: StudentWorkspaceData) {
  const allStats = UNIVERSAL_ACADEMIC_DATA.subjects.map((s) =>
    getSubjectProgressStats(workspace, s.subjectId)
  );
  const totalCh = allStats.reduce((a, b) => a + b.totalChapters, 0);
  const doneCh = allStats.reduce((a, b) => a + b.completedChapters, 0);
  const hscPct = calculateCoveragePercent(doneCh, totalCh);

  const allCompletedChapterIds = new Set(allStats.flatMap((st) => st.completedChapterIds));
  const collegeSorted = [...workspace.exams.collegeSchedule].sort((a, b) => a.date.localeCompare(b.date));
  const nearestCollege = collegeSorted[0] || null;
  const examChapterIds =
    nearestCollege && Array.isArray(nearestCollege.syllabusChapterIds)
      ? nearestCollege.syllabusChapterIds
      : [];
  const examTotalCh = examChapterIds.length;
  const examDoneCh = examChapterIds.filter((cid) => allCompletedChapterIds.has(cid)).length;
  const collegePct = examTotalCh > 0 ? calculateCoveragePercent(examDoneCh, examTotalCh) : 0;
  const collegeSubtitle = nearestCollege
    ? examTotalCh > 0
      ? `${nearestCollege.name} · ${examDoneCh}/${examTotalCh} ch.`
      : `${nearestCollege.name} · No syllabus selected`
    : 'No college exam scheduled';

  return [
    {
      id: 'college-syllabus',
      title: 'College Syllabus',
      subtitle: collegeSubtitle,
      coveragePercent: collegePct,
      icon: 'school',
      iconBg: 'bg-m3-primarySoft',
      iconColor: 'text-m3-primary',
      waveStroke: '#1A56DB',
      trackStroke: '#DBE7FE',
    },
    {
      id: 'hsc-board',
      title: 'HSC Board',
      subtitle: `Full 13-paper syllabus · ${doneCh}/${totalCh} ch.`,
      coveragePercent: hscPct,
      icon: 'menu_book',
      iconBg: 'bg-m3-secondarySoft',
      iconColor: 'text-m3-secondary',
      waveStroke: '#0F766E',
      trackStroke: '#CCF0EB',
    },
  ];
}

export function getAdmissionTrackViewModel(
  workspace: StudentWorkspaceData,
  trackId: AdmissionTrackId,
  todayIso: string = getTodayISO()
) {
  const theme = UNIVERSAL_ACADEMIC_DATA.examThemes[trackId];
  const trackData = workspace.exams[trackId];
  const sortedExams = [...trackData.records].sort((a, b) => a.date.localeCompare(b.date));
  const count = sortedExams.length;
  const latestMarks = count ? sortedExams[count - 1].marks : null;
  const averageMarks = count ? sortedExams.reduce((acc, r) => acc + r.marks, 0) / count : null;
  const averageFormatted =
    averageMarks === null ? '—' : formatScore(Math.round(averageMarks * 100) / 100);
  const remainingDays = trackData.nextExamDate
    ? computeRemainingDays(trackData.nextExamDate, todayIso)
    : null;

  return {
    id: trackId,
    name: theme.name,
    subtitle: theme.subtitle,
    theme,
    nextExamDate: trackData.nextExamDate,
    maxMarks: trackData.maxMarks,
    sortedExams,
    count,
    latestMarks,
    averageMarks,
    averageFormatted,
    remainingDays,
  };
}

export function getDashboardAdmissionsViewModel(workspace: StudentWorkspaceData, todayIso: string = getTodayISO()) {
  const med = getAdmissionTrackViewModel(workspace, 'medical', todayIso);
  const du = getAdmissionTrackViewModel(workspace, 'dhaka-university', todayIso);
  return [
    {
      id: 'medical' as const,
      title: 'Medical',
      averageMarks: med.averageMarks !== null ? `${med.averageFormatted}/${med.maxMarks}` : null,
      latestMarks: med.latestMarks !== null ? `${formatScore(med.latestMarks)}/${med.maxMarks}` : null,
      nextExamDate: med.nextExamDate ? formatFullAdmissionDate(med.nextExamDate) : null,
      icon: 'medical_services',
      iconBg: 'bg-emerald-50',
      iconColor: 'text-emerald-700',
      accentText: 'text-emerald-700',
    },
    {
      id: 'dhaka-university' as const,
      title: 'Dhaka University',
      averageMarks: du.averageMarks !== null ? `${du.averageFormatted}/${du.maxMarks}` : null,
      latestMarks: du.latestMarks !== null ? `${formatScore(du.latestMarks)}/${du.maxMarks}` : null,
      nextExamDate: du.nextExamDate ? formatFullAdmissionDate(du.nextExamDate) : null,
      icon: 'account_balance',
      iconBg: 'bg-blue-50',
      iconColor: 'text-blue-700',
      accentText: 'text-blue-700',
    },
  ];
}

export function getActiveRevisionIntervals(pattern: RevisionPatternId, customDays: string): number[] {
  if (pattern === 'custom') {
    const parsed = customDays
      .split(',')
      .map((s) => parseInt(s.trim(), 10))
      .filter((n) => !Number.isNaN(n) && n > 0 && n <= 365);
    return parsed.length ? [...new Set(parsed)].sort((a, b) => a - b) : [1, 3, 7];
  }
  const preset = REVISION_PATTERN_PRESETS[pattern] || REVISION_PATTERN_PRESETS.balanced;
  return preset.intervals;
}

export interface RevisionPlanPreviewItem {
  cycle: string;
  gapDays: number;
  originalDate: string;
  finalDate: string;
  shiftedDays: number;
  dateShort: string;
  dateFull: string;
  daysLeft: number;
}

/**
 * Generates conflict-free spaced-repetition session dates.
 * Shifts any colliding date forward +1 day until slot count < maxPerDay.
 */
export function buildRevisionPlanPreview(
  existingRevisions: RevisionItemRecord[],
  options: {
    startDate: string;
    pattern: RevisionPatternId;
    customDays: string;
    maxPerDay: number;
    todayIso?: string;
  }
): RevisionPlanPreviewItem[] {
  const todayIso = options.todayIso ?? getTodayISO();
  const intervals = getActiveRevisionIntervals(options.pattern, options.customDays);
  const maxPerDay = Math.max(1, Number(options.maxPerDay) || 1);
  const occupiedCounts: Record<string, number> = {};

  for (const item of existingRevisions) {
    if (item.status === 'upcoming' && item.isoDate) {
      occupiedCounts[item.isoDate] = (occupiedCounts[item.isoDate] || 0) + 1;
    }
  }

  return intervals.map((gapDays, idx) => {
    const originalDate = addDaysToISODate(options.startDate, gapDays);
    let finalDate = originalDate;
    let shiftedDays = 0;

    while ((occupiedCounts[finalDate] || 0) >= maxPerDay && shiftedDays < 90) {
      finalDate = addDaysToISODate(finalDate, 1);
      shiftedDays += 1;
    }
    occupiedCounts[finalDate] = (occupiedCounts[finalDate] || 0) + 1;

    return {
      cycle: `Revision ${String(idx + 1).padStart(2, '0')}`,
      gapDays,
      originalDate,
      finalDate,
      shiftedDays,
      dateShort: formatShortAdmissionDate(finalDate),
      dateFull: formatFullAdmissionDate(finalDate),
      daysLeft: computeRemainingDays(finalDate, todayIso) ?? 0,
    };
  });
}

export function deriveRevisionViewModel(revisions: RevisionItemRecord[], todayIso: string = getTodayISO()) {
  const todayDateLabel = parseISODateLocal(todayIso).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  // Today's task: first revision scheduled for today (prefer upcoming over completed)
  const todayCandidates = revisions.filter((r) => r.isoDate === todayIso && (r.status === 'upcoming' || r.status === 'completed'));
  todayCandidates.sort((a, b) => (a.status === 'upcoming' ? -1 : b.status === 'upcoming' ? 1 : 0));
  const todayTask = todayCandidates[0] || null;

  const upcoming = revisions
    .filter((r) => r.status === 'upcoming' && r.isoDate > todayIso)
    .sort((a, b) => a.isoDate.localeCompare(b.isoDate))
    .map((r) => ({
      ...r,
      dateShort: formatShortAdmissionDate(r.isoDate),
      dateFull: formatFullAdmissionDate(r.isoDate),
      daysLeft: computeRemainingDays(r.isoDate, todayIso) ?? 0,
    }));

  const missedList = revisions
    .filter((r) => r.status === 'missed' || (r.status === 'upcoming' && r.isoDate < todayIso))
    .sort((a, b) => b.isoDate.localeCompare(a.isoDate))
    .map((r) => ({
      ...r,
      missedDate: formatFullAdmissionDate(r.isoDate),
    }));

  const completedHistory = revisions
    .filter((r) => r.status === 'completed')
    .sort((a, b) => (b.completedAtIso || b.isoDate).localeCompare(a.completedAtIso || a.isoDate));

  const scheduledDates = new Set(revisions.filter((r) => r.status === 'upcoming').map((r) => r.isoDate));
  const completedDates = new Set(revisions.filter((r) => r.status === 'completed').map((r) => r.isoDate));
  const missedDates = new Set(missedList.map((m) => m.isoDate));

  const weekDays = Array.from({ length: 7 }, (_, i) => {
    const offset = i - 3;
    const iso = addDaysToISODate(todayIso, offset);
    const dObj = parseISODateLocal(iso);
    let status: 'completed' | 'today' | 'scheduled' | 'missed' | 'unscheduled' = 'unscheduled';
    if (offset === 0) {
      status = todayTask && todayTask.status === 'completed' ? 'completed' : 'today';
    } else if (missedDates.has(iso)) {
      status = 'missed';
    } else if (completedDates.has(iso)) {
      status = 'completed';
    } else if (scheduledDates.has(iso)) {
      status = 'scheduled';
    }
    return {
      iso,
      day: dObj.toLocaleDateString('en-US', { weekday: 'short' }),
      date: String(dObj.getDate()),
      status,
      isToday: offset === 0,
    };
  });

  return {
    todayDateLabel,
    todayTask,
    upcoming,
    missedList,
    completedHistory,
    weekDays,
    overviewCounts: {
      completed: completedHistory.length,
      upcoming: upcoming.length + (todayTask && todayTask.status === 'upcoming' ? 1 : 0),
      missed: missedList.length,
    },
  };
}

export function buildSmoothLinePath(points: Array<{ x: number; y: number }>): string {
  if (!points.length) return '';
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`;
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const curr = points[i];
    const next = points[i + 1];
    const midX = ((curr.x + next.x) / 2).toFixed(1);
    d += ` C ${midX} ${curr.y.toFixed(1)}, ${midX} ${next.y.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`;
  }
  return d;
}

export function buildWavePath(width: number, centerY: number, amplitude = 3.2, wavelength = 24): string {
  const half = wavelength / 2;
  let d = `M 2 ${centerY}`;
  let x = 2;
  let dir = -1;
  while (x < width) {
    const nextX = Math.min(x + half, width);
    const midX = (x + nextX) / 2;
    const ctrlY = centerY + dir * amplitude * 1.45;
    d += ` Q ${midX.toFixed(1)} ${ctrlY.toFixed(1)} ${nextX.toFixed(1)} ${centerY}`;
    x = nextX;
    dir *= -1;
  }
  return d;
}

export function clampMark(raw: number): number {
  return Math.min(100, Math.max(0, Math.round(raw)));
}

/**
 * Clamps a mark to [0, maxVal] while preserving up to 2 decimal places (e.g. 74.25).
 */
export function clampDecimalMark(raw: number, maxVal = 100): number {
  if (!Number.isFinite(raw)) return 0;
  const rounded = Math.round(raw * 100) / 100;
  return Math.min(maxVal, Math.max(0, rounded));
}

/**
 * Formats integer or decimal scores cleanly without trailing zeros (75 -> "75", 75.50 -> "75.5", 75.25 -> "75.25").
 */
export function formatScore(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  if (Number.isInteger(rounded)) return String(rounded);
  return String(rounded);
}

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}
