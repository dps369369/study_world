import { UNIVERSAL_ACADEMIC_DATA } from '../data/universalData';
import type {
  FourthSubjectKey,
  HscSubjectGroupDef,
  PotentialMarkBreakdown,
  PotentialMarkPaperDef,
  PotentialMarkPaperRecord,
  PotentialMarkPartKey,
} from '../types/studyWorld';

export const UNIVERSAL_PRACTICAL = UNIVERSAL_ACADEMIC_DATA.universalPractical;
export const PRACTICAL_MAX = UNIVERSAL_ACADEMIC_DATA.practicalMax;
export const PRACTICAL_PASS = UNIVERSAL_ACADEMIC_DATA.practicalPass;

export function getPaperDef(subjectId: string): PotentialMarkPaperDef | undefined {
  return UNIVERSAL_ACADEMIC_DATA.potentialMarkDefs.find((d) => d.subjectId === subjectId);
}

export function getEmptyBreakdown(subjectId: string): PotentialMarkBreakdown {
  const def = getPaperDef(subjectId);
  if (!def) return {};
  return Object.fromEntries(def.parts.map((p) => [p.key, null])) as PotentialMarkBreakdown;
}

export function normalizeBreakdown(
  subjectId: string,
  raw?: PotentialMarkBreakdown | null
): PotentialMarkBreakdown {
  const def = getPaperDef(subjectId);
  if (!def) return {};
  const out: PotentialMarkBreakdown = {};
  for (const part of def.parts) {
    const val = raw?.[part.key];
    if (typeof val === 'number' && Number.isFinite(val)) {
      out[part.key] = Math.min(part.max, Math.max(0, Math.round(val)));
    } else {
      out[part.key] = null;
    }
  }
  return out;
}

export function hasEnteredBreakdown(
  subjectId: string,
  marks?: PotentialMarkBreakdown | null
): boolean {
  const def = getPaperDef(subjectId);
  if (!def || !marks) return false;
  return def.parts.some((p) => typeof marks[p.key] === 'number' && Number.isFinite(marks[p.key] as number));
}

/**
 * Computes a paper's total out of 100 from its entered component marks.
 * Automatically adds fixed universal 20/25 Practical on the 9 Science & ICT papers
 * whenever at least one editable part (MCQ or CQ) is entered.
 * Falls back to `paper.currentMark` for legacy pre-breakdown records.
 */
export function getPaperTotal(paper: PotentialMarkPaperRecord): number | null {
  const def = getPaperDef(paper.subjectId);
  if (!def) return paper.currentMark;

  const marks = paper.marks;
  if (marks && hasEnteredBreakdown(paper.subjectId, marks)) {
    const sum = def.parts.reduce((acc, p) => {
      const val = marks[p.key];
      return acc + (typeof val === 'number' && Number.isFinite(val) ? val : 0);
    }, 0);
    return def.hasPractical ? sum + UNIVERSAL_PRACTICAL : sum;
  }

  return typeof paper.currentMark === 'number' && Number.isFinite(paper.currentMark)
    ? paper.currentMark
    : null;
}

export function formatPaperBreakdown(paper: PotentialMarkPaperRecord): string {
  const def = getPaperDef(paper.subjectId);
  if (!def) return '';
  const marks = paper.marks;
  if (!marks || !hasEnteredBreakdown(paper.subjectId, marks)) {
    if (typeof paper.currentMark === 'number') {
      return `Total ${paper.currentMark}/100 (legacy record)`;
    }
    return '';
  }

  const pieces = def.parts
    .filter((p) => typeof marks[p.key] === 'number' && Number.isFinite(marks[p.key] as number))
    .map((p) => `${p.label} ${marks[p.key]}/${p.max}`);

  if (pieces.length > 0 && def.hasPractical) {
    pieces.push(`PRAC ${UNIVERSAL_PRACTICAL}/${PRACTICAL_MAX}`);
  }
  return pieces.join(' · ');
}

export function gradeFromMarks(total: number, maxMarks: number): { grade: string; gp: number } {
  // Official Bangladesh HSC grading — no fractional rounding up (e.g. 159/200 = A, not A+)
  if (maxMarks === 100) {
    if (total >= 80) return { grade: 'A+', gp: 5.0 };
    if (total >= 70) return { grade: 'A', gp: 4.0 };
    if (total >= 60) return { grade: 'A-', gp: 3.5 };
    if (total >= 50) return { grade: 'B', gp: 3.0 };
    if (total >= 40) return { grade: 'C', gp: 2.0 };
    if (total >= 33) return { grade: 'D', gp: 1.0 };
    return { grade: 'F', gp: 0.0 };
  }
  if (total >= 160) return { grade: 'A+', gp: 5.0 };
  if (total >= 140) return { grade: 'A', gp: 4.0 };
  if (total >= 120) return { grade: 'A-', gp: 3.5 };
  if (total >= 100) return { grade: 'B', gp: 3.0 };
  if (total >= 80) return { grade: 'C', gp: 2.0 };
  if (total >= 66) return { grade: 'D', gp: 1.0 };
  return { grade: 'F', gp: 0.0 };
}

export type EvaluatedSubjectStatus = 'unassessed' | 'partial' | 'pass' | 'fail';

export interface EvaluatedHscSubject extends HscSubjectGroupDef {
  status: EvaluatedSubjectStatus;
  total: number | null;
  grade: string;
  gp: number | null;
  failReasons: string[];
  assessedPapers: number;
}

export function evaluateHscSubject(
  group: HscSubjectGroupDef,
  papers: PotentialMarkPaperRecord[]
): EvaluatedHscSubject {
  const byId = new Map(papers.map((p) => [p.subjectId, p]));
  const groupPapers = group.paperIds
    .map((id) => byId.get(id))
    .filter((p): p is PotentialMarkPaperRecord => Boolean(p));

  const totals = groupPapers.map((p) => getPaperTotal(p));
  const assessedPapers = totals.filter((t) => t !== null).length;

  if (assessedPapers === 0) {
    return {
      ...group,
      status: 'unassessed',
      total: null,
      grade: '—',
      gp: null,
      failReasons: [],
      assessedPapers: 0,
    };
  }

  const failReasons: string[] = [];
  const sumTotal = totals.reduce<number>((acc, v) => acc + (v ?? 0), 0);

  // Strict per-paper component pass check: failing ANY single component fails the subject
  for (const paper of groupPapers) {
    const def = getPaperDef(paper.subjectId);
    if (!def || getPaperTotal(paper) === null) continue;
    const shortName = def.paper ? def.paper.split(' ')[0] : def.title;

    if (paper.marks && hasEnteredBreakdown(paper.subjectId, paper.marks)) {
      for (const part of def.parts) {
        const val = paper.marks[part.key];
        if (typeof val === 'number' && val < part.pass) {
          failReasons.push(`${shortName} ${part.label} ${val}/${part.max} (<${part.pass})`);
        }
      }
      if (def.hasPractical && UNIVERSAL_PRACTICAL < PRACTICAL_PASS) {
        failReasons.push(`${shortName} PRAC ${UNIVERSAL_PRACTICAL}/${PRACTICAL_MAX} (<${PRACTICAL_PASS})`);
      }
    }
  }

  const minSubjectTotal = group.maxMarks === 100 ? 33 : 66;
  if (assessedPapers === group.paperIds.length) {
    if (sumTotal < minSubjectTotal) {
      failReasons.push(`Total ${sumTotal}/${group.maxMarks} (<${minSubjectTotal})`);
    }
    if (failReasons.length > 0) {
      return {
        ...group,
        status: 'fail',
        total: sumTotal,
        grade: 'F',
        gp: 0.0,
        failReasons,
        assessedPapers,
      };
    }
    const { grade, gp } = gradeFromMarks(sumTotal, group.maxMarks);
    return {
      ...group,
      status: 'pass',
      total: sumTotal,
      grade,
      gp,
      failReasons: [],
      assessedPapers,
    };
  }

  // Partial subject (only 1 of 2 papers entered) — still surface any component fail immediately
  if (failReasons.length > 0) {
    return {
      ...group,
      status: 'fail',
      total: sumTotal,
      grade: 'F',
      gp: 0.0,
      failReasons,
      assessedPapers,
    };
  }

  return {
    ...group,
    status: 'partial',
    total: sumTotal,
    grade: '—',
    gp: null,
    failReasons: [],
    assessedPapers,
  };
}

export interface OverallHscResult {
  results: EvaluatedHscSubject[];
  assessedPaperCount: number;
  grandTotal: number;
  main6Sum: number | null;
  bonus: number;
  finalGpa: string | null;
  finalGrade: string;
  isGolden: boolean;
  examFailed: boolean;
  failedMain: EvaluatedHscSubject[];
}

export function computeOverallHSC(
  papers: PotentialMarkPaperRecord[],
  fourthSubjectKey: FourthSubjectKey = 'biology'
): OverallHscResult {
  const results = UNIVERSAL_ACADEMIC_DATA.hscSubjectGroups.map((grp) =>
    evaluateHscSubject(grp, papers)
  );
  const assessedPaperCount = papers.filter((p) => getPaperTotal(p) !== null).length;
  const grandTotal = papers.reduce((sum, p) => sum + (getPaperTotal(p) ?? 0), 0);

  const fourth = results.find((r) => r.key === fourthSubjectKey);
  const main6 = results.filter((r) => r.key !== fourthSubjectKey);
  const fullyAssessedMain = main6.filter((r) => r.status === 'pass' || r.status === 'fail');
  const failedMain = main6.filter((r) => r.status === 'fail');

  let main6Sum: number | null = null;
  let bonus = 0;
  let finalGpa: string | null = null;
  let finalGrade = '—';
  let isGolden = false;
  let examFailed = false;

  if (failedMain.length > 0) {
    examFailed = true;
    finalGrade = 'F';
    finalGpa = '0.00';
  }

  if (fullyAssessedMain.length === 6) {
    main6Sum = main6.reduce((sum, r) => sum + (r.gp ?? 0), 0);
    const fourthGp =
      fourth && (fourth.status === 'pass' || fourth.status === 'fail') ? (fourth.gp ?? 0) : 0;
    bonus = Math.max(0, fourthGp - 2.0);

    if (!examFailed) {
      const gpaNum = Math.min(5.0, (main6Sum + bonus) / 6);
      finalGpa = gpaNum.toFixed(2);
      if (gpaNum >= 5.0) finalGrade = 'A+';
      else if (gpaNum >= 4.0) finalGrade = 'A';
      else if (gpaNum >= 3.5) finalGrade = 'A-';
      else if (gpaNum >= 3.0) finalGrade = 'B';
      else if (gpaNum >= 2.0) finalGrade = 'C';
      else finalGrade = 'D';

      isGolden = main6.every((r) => r.gp === 5.0) && Boolean(fourth && fourth.gp === 5.0);
    }
  }

  return {
    results,
    assessedPaperCount,
    grandTotal,
    main6Sum,
    bonus,
    finalGpa,
    finalGrade,
    isGolden,
    examFailed,
    failedMain,
  };
}

export function getComponentStats(papers: PotentialMarkPaperRecord[]): {
  mcq: number | null;
  cq: number | null;
} {
  let mcqGot = 0;
  let mcqMax = 0;
  let cqGot = 0;
  let cqMax = 0;

  for (const paper of papers) {
    const def = getPaperDef(paper.subjectId);
    if (!def || !paper.marks) continue;
    for (const part of def.parts) {
      const val = paper.marks[part.key];
      if (typeof val === 'number' && Number.isFinite(val)) {
        if (part.key === 'mcq') {
          mcqGot += val;
          mcqMax += part.max;
        } else {
          cqGot += val;
          cqMax += part.max;
        }
      }
    }
  }

  return {
    mcq: mcqMax > 0 ? Math.round((mcqGot / mcqMax) * 100) : null,
    cq: cqMax > 0 ? Math.round((cqGot / cqMax) * 100) : null,
  };
}

export function getPartSeries(
  paper: PotentialMarkPaperRecord,
  partKey: PotentialMarkPartKey
): number[] {
  const def = getPaperDef(paper.subjectId);
  const part = def?.parts.find((p) => p.key === partKey);
  if (!def || !part) return [];

  const history = paper.history.length > 0 ? paper.history : (() => {
    const t = getPaperTotal(paper);
    return t !== null ? [t] : [];
  })();
  if (history.length === 0) return [];

  const curValRaw = paper.marks?.[partKey];
  const curVal = typeof curValRaw === 'number' && Number.isFinite(curValRaw) ? curValRaw : null;
  const lastExamTotal = Math.max(1, history[history.length - 1] - (def.hasPractical ? UNIVERSAL_PRACTICAL : 0));
  const ratio =
    curVal !== null ? curVal / lastExamTotal : partKey === 'mcq' ? 0.34 : 0.66;

  return history.map((tot, idx) => {
    if (idx === history.length - 1 && curVal !== null) return curVal;
    const examPart = Math.max(0, tot - (def.hasPractical ? UNIVERSAL_PRACTICAL : 0));
    return Math.min(part.max, Math.max(0, Math.round(examPart * ratio)));
  });
}

export function gradeBadgeClass(grade: string): string {
  if (grade === 'A+') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
  if (grade === 'F') return 'bg-rose-50 text-rose-800 border-rose-200';
  if (grade === '—') return 'bg-slate-100 text-slate-500 border-slate-200';
  return 'bg-blue-50 text-blue-800 border-blue-200';
}

export type GrowthSortMode = 'sixWeek' | 'weekly' | 'lowest';

export function computeGrowthAnalytics(
  papers: PotentialMarkPaperRecord[],
  fourthSubjectKey: FourthSubjectKey,
  sortMode: GrowthSortMode
) {
  const overall = computeOverallHSC(papers, fourthSubjectKey);

  const paperMetrics = papers
    .map((p) => {
      const def = getPaperDef(p.subjectId);
      const total = getPaperTotal(p);
      if (!def || total === null) return null;
      const start = p.history.length > 0 ? p.history[0] : total;
      const weekDelta = p.previousMark !== null ? total - p.previousMark : null;
      const sixWeekGain = total - start;
      return {
        ...p,
        def,
        total,
        start,
        weekDelta,
        sixWeekGain,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const totalNow = paperMetrics.reduce((s, p) => s + p.total, 0);
  const totalStart = paperMetrics.reduce((s, p) => s + p.start, 0);
  const netGain = totalNow - totalStart;
  const maxHistSteps = Math.max(1, ...paperMetrics.map((p) => Math.max(0, p.history.length - 1)));
  const avgWeekly = (netGain / maxHistSteps).toFixed(1);

  const upCount = paperMetrics.filter((p) => p.weekDelta !== null && p.weekDelta > 0).length;
  const downCount = paperMetrics.filter((p) => p.weekDelta !== null && p.weekDelta < 0).length;
  const flatCount = paperMetrics.length - upCount - downCount;

  const bySixWeek = [...paperMetrics].sort((a, b) => b.sixWeekGain - a.sixWeekGain);
  const topClimber = bySixWeek[0] || null;

  const nearAPlus = overall.results
    .filter((r) => r.status === 'pass' && r.total !== null)
    .map((r) => {
      const target = r.maxMarks === 100 ? 80 : 160;
      return { ...r, target, gap: target - (r.total ?? 0) };
    })
    .filter((r) => r.gap > 0 && r.gap <= 24)
    .sort((a, b) => a.gap - b.gap)
    .slice(0, 4);

  const sortedPapers = [...paperMetrics].sort((a, b) => {
    if (sortMode === 'weekly') return (b.weekDelta ?? -999) - (a.weekDelta ?? -999);
    if (sortMode === 'lowest') return a.total - b.total;
    return b.sixWeekGain - a.sixWeekGain;
  });

  const maxAbsGain = Math.max(1, ...paperMetrics.map((p) => Math.abs(p.sixWeekGain)));
  const components = getComponentStats(papers);

  const weakestComp = [
    components.mcq !== null ? { name: 'MCQ', pct: components.mcq } : null,
    components.cq !== null ? { name: 'CQ / Written', pct: components.cq } : null,
  ]
    .filter((x): x is { name: string; pct: number } => x !== null)
    .sort((a, b) => a.pct - b.pct)[0] || null;

  return {
    overall,
    paperMetrics,
    totalNow,
    totalStart,
    netGain,
    avgWeekly,
    upCount,
    downCount,
    flatCount,
    topClimber,
    nearAPlus,
    sortedPapers,
    maxAbsGain,
    components,
    weakestComp,
  };
}
