import type {
  AdmissionExamScore,
  CollegeExamRecord,
  FourthSubjectKey,
  PotentialMarkBreakdown,
  PotentialMarkHistoryEntry,
  RevisionItemRecord,
  StudentWorkspaceData,
} from '../types/studyWorld';
import { addDaysToISODate, formatFullAdmissionDate, getTodayISO } from '../utils/calculations';
import {
  formatPaperBreakdown,
  getPaperDef,
  getPaperTotal,
} from '../utils/potentialMark';
import { UNIVERSAL_ACADEMIC_DATA, createNewStudentEmptyData } from './universalData';

export const DEMO_USER_ID = 'demo-sandbox';

export type DemoPresetId =
  | 'golden-a-plus'
  | 'a-plus'
  | 'fourth-fail'
  | 'average'
  | 'component-fail'
  | 'empty';

export interface DemoPresetMeta {
  id: DemoPresetId;
  label: string;
  shortLabel: string;
  description: string;
  tone: 'amber' | 'emerald' | 'blue' | 'slate' | 'rose';
}

export const DEMO_PRESETS: DemoPresetMeta[] = [
  {
    id: 'golden-a-plus',
    label: 'Golden A+',
    shortLabel: 'Golden A+',
    description: 'All 7 HSC subjects at A+ (5.00)',
    tone: 'amber',
  },
  {
    id: 'a-plus',
    label: 'A+ (4th Bonus)',
    shortLabel: 'A+ Bonus',
    description: 'GPA 5.00 boosted by optional 4th subject',
    tone: 'emerald',
  },
  {
    id: 'fourth-fail',
    label: '4th Sub Fail',
    shortLabel: '4th Fail',
    description: 'Optional 4th fails — HSC still passes',
    tone: 'blue',
  },
  {
    id: 'average',
    label: 'Regular (A)',
    shortLabel: 'Regular A',
    description: 'Steady grades with Quick Wins near A+',
    tone: 'slate',
  },
  {
    id: 'component-fail',
    label: 'Failed (F)',
    shortLabel: 'Fail (F)',
    description: 'Component fail triggers FAIL · GPA 0.00',
    tone: 'rose',
  },
  {
    id: 'empty',
    label: 'Empty',
    shortLabel: 'Empty',
    description: 'Start blank and enter anything freely',
    tone: 'slate',
  },
];

export function isDemoUserId(userId: string | null | undefined): boolean {
  return userId === DEMO_USER_ID;
}

interface PresetPaperSpec {
  marks: PotentialMarkBreakdown;
  history: number[]; // 6-point total trajectory ending on current computed total
}

function getLastSixSaturdayIsos(todayIso: string): string[] {
  const [y, m, d] = todayIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const dow = dt.getDay();
  const mostRecentSatOffset = dow === 6 ? 0 : -((dow + 1) % 7);
  const latestSatIso = addDaysToISODate(todayIso, mostRecentSatOffset);
  return Array.from({ length: 6 }, (_, i) => addDaysToISODate(latestSatIso, (i - 5) * 7));
}

function buildWeekLabel(isoDate: string): string {
  const [, m, d] = isoDate.split('-');
  return `Sat ${m}/${d}`;
}

function makeHistory(current: number, offsets: number[]): number[] {
  return offsets.map((off) => Math.max(0, Math.min(100, current + off)));
}

const GOLDEN_MARKS: Record<string, PresetPaperSpec> = {
  'bangla-1st': { marks: { mcq: 26, cq: 59 }, history: makeHistory(85, [-9, -7, -5, -4, -2, 0]) },
  'bangla-2nd': { marks: { written: 83 }, history: makeHistory(83, [-8, -6, -5, -3, -2, 0]) },
  'english-1st': { marks: { written: 88 }, history: makeHistory(88, [-8, -7, -5, -3, -2, 0]) },
  'english-2nd': { marks: { written: 84 }, history: makeHistory(84, [-7, -6, -4, -3, -1, 0]) },
  ict: { marks: { mcq: 23, cq: 45 }, history: makeHistory(88, [-10, -8, -6, -4, -2, 0]) },
  'physics-1st': { marks: { mcq: 22, cq: 43 }, history: makeHistory(85, [-11, -8, -6, -4, -2, 0]) },
  'physics-2nd': { marks: { mcq: 21, cq: 42 }, history: makeHistory(83, [-10, -8, -6, -4, -2, 0]) },
  'chemistry-1st': { marks: { mcq: 22, cq: 42 }, history: makeHistory(84, [-9, -7, -5, -4, -2, 0]) },
  'chemistry-2nd': { marks: { mcq: 21, cq: 41 }, history: makeHistory(82, [-9, -7, -5, -3, -1, 0]) },
  'biology-1st': { marks: { mcq: 23, cq: 42 }, history: makeHistory(85, [-10, -8, -6, -3, -2, 0]) },
  'biology-2nd': { marks: { mcq: 22, cq: 41 }, history: makeHistory(83, [-9, -7, -5, -3, -1, 0]) },
  'higher-math-1st': { marks: { mcq: 23, cq: 44 }, history: makeHistory(87, [-11, -9, -6, -4, -2, 0]) },
  'higher-math-2nd': { marks: { mcq: 22, cq: 42 }, history: makeHistory(84, [-10, -7, -5, -3, -2, 0]) },
};

const A_PLUS_BONUS_MARKS: Record<string, PresetPaperSpec> = {
  ...GOLDEN_MARKS,
  // Bangla combined = 74 + 72 = 146/200 (A, 4.00) -> Main 6 sum 29.00 + Biology bonus 3.00 = GPA 5.00 (NOT Golden A+)
  'bangla-1st': { marks: { mcq: 22, cq: 52 }, history: makeHistory(74, [-8, -6, -4, -3, -1, 0]) },
  'bangla-2nd': { marks: { written: 72 }, history: makeHistory(72, [-7, -5, -4, -2, -1, 0]) },
};

const FOURTH_FAIL_MARKS: Record<string, PresetPaperSpec> = {
  ...GOLDEN_MARKS,
  // Physics combined = 76 + 75 = 151/200 (A, 4.00) so visitors clearly see GPA 4.83 instead of 5.00
  'physics-1st': { marks: { mcq: 19, cq: 37 }, history: makeHistory(76, [-8, -6, -5, -3, -2, 0]) },
  'physics-2nd': { marks: { mcq: 18, cq: 37 }, history: makeHistory(75, [-7, -6, -4, -3, -1, 0]) },
  // Optional 4th subject (Biology) fails component check -> +0.00 bonus, overall HSC STILL PASSES!
  'biology-1st': { marks: { mcq: 6, cq: 38 }, history: makeHistory(64, [4, 2, 0, -2, -3, 0]) },
  'biology-2nd': { marks: { mcq: 20, cq: 39 }, history: makeHistory(79, [-6, -5, -3, -2, -1, 0]) },
};

const AVERAGE_MARKS: Record<string, PresetPaperSpec> = {
  'bangla-1st': { marks: { mcq: 22, cq: 54 }, history: makeHistory(76, [-8, -6, -5, -3, -2, 0]) },
  'bangla-2nd': { marks: { written: 73 }, history: makeHistory(73, [-7, -5, -4, -2, -1, 0]) },
  'english-1st': { marks: { written: 78 }, history: makeHistory(78, [-9, -7, -5, -3, -2, 0]) },
  'english-2nd': { marks: { written: 74 }, history: makeHistory(74, [-8, -6, -4, -3, -1, 0]) },
  ict: { marks: { mcq: 21, cq: 36 }, history: makeHistory(77, [-9, -7, -5, -4, -2, 0]) }, // 77/100 (+3 to A+)
  'physics-1st': { marks: { mcq: 19, cq: 34 }, history: makeHistory(73, [-10, -8, -6, -4, -2, 0]) },
  'physics-2nd': { marks: { mcq: 18, cq: 33 }, history: makeHistory(71, [-9, -7, -5, -3, -1, 0]) }, // 144/200 (+16 to A+)
  'chemistry-1st': { marks: { mcq: 18, cq: 31 }, history: makeHistory(69, [-8, -6, -5, -3, -2, 0]) },
  'chemistry-2nd': { marks: { mcq: 16, cq: 30 }, history: makeHistory(66, [-7, -5, -4, -2, -1, 0]) },
  'biology-1st': { marks: { mcq: 20, cq: 37 }, history: makeHistory(77, [-9, -7, -5, -3, -2, 0]) },
  'biology-2nd': { marks: { mcq: 19, cq: 36 }, history: makeHistory(75, [-8, -6, -4, -2, -1, 0]) }, // 152/200 (+8 to A+)
  'higher-math-1st': { marks: { mcq: 17, cq: 32 }, history: makeHistory(69, [-9, -7, -5, -3, -1, 0]) },
  'higher-math-2nd': { marks: { mcq: 15, cq: 28 }, history: makeHistory(63, [-6, -5, -3, -2, -1, 0]) },
};

const COMPONENT_FAIL_MARKS: Record<string, PresetPaperSpec> = {
  ...GOLDEN_MARKS,
  // Classic HSC component fails: high total overall, but Physics 1st MCQ < 8 and Chemistry 1st CQ < 17!
  'physics-1st': { marks: { mcq: 7, cq: 45 }, history: makeHistory(72, [6, 4, 2, 0, -2, 0]) },
  'physics-2nd': { marks: { mcq: 22, cq: 44 }, history: makeHistory(86, [-6, -5, -3, -2, -1, 0]) },
  'chemistry-1st': { marks: { mcq: 20, cq: 15 }, history: makeHistory(55, [8, 6, 4, 2, -1, 0]) },
};

function getPresetConfig(preset: DemoPresetId): {
  displayName: string;
  handle: string;
  fourthSubjectKey: FourthSubjectKey;
  progressRatio: number;
  marksMap: Record<string, PresetPaperSpec> | null;
} {
  switch (preset) {
    case 'golden-a-plus':
      return {
        displayName: 'Demo · Golden A+ Student',
        handle: 'demo_golden',
        fourthSubjectKey: 'biology',
        progressRatio: 0.85,
        marksMap: GOLDEN_MARKS,
      };
    case 'a-plus':
      return {
        displayName: 'Demo · A+ (4th Bonus)',
        handle: 'demo_aplus',
        fourthSubjectKey: 'biology',
        progressRatio: 0.72,
        marksMap: A_PLUS_BONUS_MARKS,
      };
    case 'fourth-fail':
      return {
        displayName: 'Demo · 4th Subject Fail',
        handle: 'demo_4thfail',
        fourthSubjectKey: 'biology',
        progressRatio: 0.65,
        marksMap: FOURTH_FAIL_MARKS,
      };
    case 'average':
      return {
        displayName: 'Demo · Regular (A) Student',
        handle: 'demo_regular',
        fourthSubjectKey: 'biology',
        progressRatio: 0.52,
        marksMap: AVERAGE_MARKS,
      };
    case 'component-fail':
      return {
        displayName: 'Demo · Failed Student',
        handle: 'demo_fail',
        fourthSubjectKey: 'biology',
        progressRatio: 0.35,
        marksMap: COMPONENT_FAIL_MARKS,
      };
    case 'empty':
      return {
        displayName: 'Demo · Blank Sandbox',
        handle: 'demo_sandbox',
        fourthSubjectKey: 'biology',
        progressRatio: 0,
        marksMap: null,
      };
  }
}

export function createDemoWorkspace(
  preset: DemoPresetId = 'golden-a-plus',
  todayIso: string = getTodayISO()
): StudentWorkspaceData {
  const cfg = getPresetConfig(preset);
  const ws = createNewStudentEmptyData({
    userId: DEMO_USER_ID,
    displayName: cfg.displayName,
    email: 'demo@studyworld.local',
    photoURL: null,
  });
  ws.handle = cfg.handle;
  ws.fourthSubjectKey = cfg.fourthSubjectKey;

  if (!cfg.marksMap) {
    return ws;
  }

  const satIsos = getLastSixSaturdayIsos(todayIso);
  const latestSatIso = satIsos[satIsos.length - 1];
  const prevSatIso = satIsos[satIsos.length - 2];

  // Populate realistic syllabus progress
  const syllabusForCollege: string[] = [];
  for (const sub of UNIVERSAL_ACADEMIC_DATA.subjects) {
    const chCount = Math.max(0, Math.round(sub.chapters.length * cfg.progressRatio));
    const completedChapterIds = sub.chapters.slice(0, chCount).map((c) => c.chapterId);
    const completedTopicIds: string[] = [];
    for (const ch of sub.chapters.slice(0, chCount)) {
      for (const t of ch.topics) completedTopicIds.push(t.topicId);
    }
    if (sub.chapters[chCount] && sub.chapters[chCount].topics.length > 0) {
      const partialTopics = Math.max(1, Math.floor(sub.chapters[chCount].topics.length * 0.5));
      for (const t of sub.chapters[chCount].topics.slice(0, partialTopics)) {
        completedTopicIds.push(t.topicId);
      }
    }
    ws.subjectProgress[sub.subjectId] = {
      subjectId: sub.subjectId,
      completedChapterIds,
      completedTopicIds,
    };
    if (sub.chapters[0]) syllabusForCollege.push(sub.chapters[0].chapterId);
    if (sub.chapters[1]) syllabusForCollege.push(sub.chapters[1].chapterId);
  }

  // Populate Potential Marks & 6-week history log
  const historyEntries: PotentialMarkHistoryEntry[] = [];
  ws.potentialMarks.papers = ws.potentialMarks.papers.map((paper) => {
    const spec = cfg.marksMap![paper.subjectId];
    const def = getPaperDef(paper.subjectId);
    if (!spec || !def) return paper;

    const currentTotal = getPaperTotal({ ...paper, marks: spec.marks }) ?? 0;
    const prevTotal = spec.history[spec.history.length - 2] ?? currentTotal;
    const prevMarks: PotentialMarkBreakdown = {};
    for (const part of def.parts) {
      const cur = spec.marks[part.key];
      prevMarks[part.key] = typeof cur === 'number' ? Math.max(0, cur - 1) : null;
    }

    const updatedPaper = {
      ...paper,
      previousMark: prevTotal,
      currentMark: currentTotal,
      marks: { ...spec.marks },
      prevMarks,
      status: 'assessed' as const,
      history: [...spec.history.slice(0, -1), currentTotal],
      lastAssessedWeekIso: latestSatIso,
    };

    const breakdownText = formatPaperBreakdown(updatedPaper) || null;
    historyEntries.push({
      entryId: `demo-${latestSatIso}-${paper.subjectId}`,
      week: buildWeekLabel(latestSatIso),
      date: formatFullAdmissionDate(latestSatIso),
      weekIso: latestSatIso,
      subjectId: paper.subjectId,
      prev: prevTotal,
      mark: currentTotal,
      marks: { ...spec.marks },
      breakdown: breakdownText,
      status: 'assessed',
    });

    historyEntries.push({
      entryId: `demo-${prevSatIso}-${paper.subjectId}`,
      week: buildWeekLabel(prevSatIso),
      date: formatFullAdmissionDate(prevSatIso),
      weekIso: prevSatIso,
      subjectId: paper.subjectId,
      prev: spec.history[spec.history.length - 3] ?? null,
      mark: prevTotal,
      marks: prevMarks,
      breakdown: formatPaperBreakdown({
        ...paper,
        marks: prevMarks,
        currentMark: prevTotal,
      }),
      status: 'assessed',
    });

    // Ensure earliest week records appear for accurate chart date labels
    for (let i = 0; i < 4; i++) {
      const iso = satIsos[i];
      historyEntries.push({
        entryId: `demo-${iso}-${paper.subjectId}`,
        week: buildWeekLabel(iso),
        date: formatFullAdmissionDate(iso),
        weekIso: iso,
        subjectId: paper.subjectId,
        prev: i > 0 ? spec.history[i - 1] : null,
        mark: spec.history[i],
        marks: null,
        breakdown: `Total ${spec.history[i]}/100`,
        status: 'assessed',
      });
    }

    return updatedPaper;
  });

  ws.potentialMarks.historyLog = historyEntries.sort((a, b) => b.weekIso.localeCompare(a.weekIso));

  // Populate College Exam & Admission Mock Exams
  const collegeExams: CollegeExamRecord[] = [
    {
      examId: 'demo-college-1',
      name: 'Pre-Test Examination',
      date: addDaysToISODate(todayIso, 18),
      syllabusChapterIds: syllabusForCollege.slice(0, 12),
    },
  ];
  ws.exams.collegeSchedule = collegeExams;

  const medScores: AdmissionExamScore[] = [
    { recordId: 'demo-med-1', trackId: 'medical', date: addDaysToISODate(todayIso, -28), marks: 74.5 },
    { recordId: 'demo-med-2', trackId: 'medical', date: addDaysToISODate(todayIso, -14), marks: 81.25 },
    {
      recordId: 'demo-med-3',
      trackId: 'medical',
      date: addDaysToISODate(todayIso, -3),
      marks: preset === 'component-fail' ? 52.5 : preset === 'average' ? 76.75 : 88.5,
    },
  ];
  ws.exams.medical = {
    trackId: 'medical',
    nextExamDate: addDaysToISODate(todayIso, 42),
    maxMarks: 100,
    records: medScores,
  };

  const duScores: AdmissionExamScore[] = [
    { recordId: 'demo-du-1', trackId: 'dhaka-university', date: addDaysToISODate(todayIso, -21), marks: 41.5 },
    { recordId: 'demo-du-2', trackId: 'dhaka-university', date: addDaysToISODate(todayIso, -7), marks: 46.25 },
    {
      recordId: 'demo-du-3',
      trackId: 'dhaka-university',
      date: addDaysToISODate(todayIso, -1),
      marks: preset === 'component-fail' ? 28.75 : preset === 'average' ? 43.5 : 51.75,
    },
  ];
  ws.exams['dhaka-university'] = {
    trackId: 'dhaka-university',
    nextExamDate: addDaysToISODate(todayIso, 55),
    maxMarks: 60,
    records: duScores,
  };

  // Populate Spaced-Repetition Revisions
  const revisions: RevisionItemRecord[] = [
    {
      revisionId: 'demo-rev-1',
      subjectId: 'physics-1st',
      chapterId: 'phy1-ch2',
      subject: 'Physics 1st Paper',
      chapterNum: 'Ch 02',
      title: 'Vector',
      cycle: 'Revision 02',
      isoDate: todayIso,
      shiftedDays: 0,
      accent: '#1D4ED8',
      status: 'upcoming',
      lastRevisedIso: addDaysToISODate(todayIso, -3),
      completedAtIso: null,
    },
    {
      revisionId: 'demo-rev-2',
      subjectId: 'chemistry-1st',
      chapterId: 'chem1-ch3',
      subject: 'Chemistry 1st Paper',
      chapterNum: 'Ch 03',
      title: 'Periodic Properties & Bonding',
      cycle: 'Revision 01',
      isoDate: addDaysToISODate(todayIso, 2),
      shiftedDays: 0,
      accent: '#7C3AED',
      status: 'upcoming',
      lastRevisedIso: null,
      completedAtIso: null,
    },
    {
      revisionId: 'demo-rev-3',
      subjectId: 'biology-1st',
      chapterId: 'bio1-ch1',
      subject: 'Biology 1st Paper',
      chapterNum: 'Ch 01',
      title: 'Cell and Its Structure',
      cycle: 'Revision 03',
      isoDate: addDaysToISODate(todayIso, -4),
      shiftedDays: 0,
      accent: '#059669',
      status: 'completed',
      lastRevisedIso: addDaysToISODate(todayIso, -4),
      completedAtIso: addDaysToISODate(todayIso, -4),
    },
  ];
  ws.revisions = revisions;

  return ws;
}
