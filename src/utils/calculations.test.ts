import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UNIVERSAL_ACADEMIC_DATA,
  createNewStudentEmptyData,
} from '../data/universalData';
import {
  buildRevisionPlanPreview,
  carryForwardUnchangedWeeklyMarks,
  computePotentialMarkSummary,
  deriveRevisionViewModel,
  getAdmissionTrackViewModel,
  getDashboardSyllabusViewModel,
  getSaturdayCycleInfo,
  getUpcomingExamsViewModel,
} from './calculations';

test('universal syllabus keeps exact NCTB chapter counts and HSC Board target date', () => {
  assert.equal(UNIVERSAL_ACADEMIC_DATA.subjects.length, 13);
  assert.equal(UNIVERSAL_ACADEMIC_DATA.hscBoardExam.targetDate, '2028-06-01');
  assert.equal(UNIVERSAL_ACADEMIC_DATA.hscBoardExam.dateStatus, 'Tentative');

  const byId = Object.fromEntries(UNIVERSAL_ACADEMIC_DATA.subjects.map((s) => [s.subjectId, s]));
  assert.equal(byId['bangla-1st'].chapters.length, 26);
  assert.equal(byId['bangla-2nd'].chapters.length, 12);
  assert.equal(byId['english-1st'].chapters.length, 12);
  assert.equal(byId['english-2nd'].chapters.length, 16);
});

test('new student empty workspace distinguishes null unassessed from zero score', () => {
  const ws = createNewStudentEmptyData({
    userId: 'u1',
    displayName: 'Student One',
    email: 's1@example.com',
  });

  const emptySummary = computePotentialMarkSummary(ws.potentialMarks.papers);
  assert.equal(emptySummary.hasAnyMarks, false);
  assert.equal(emptySummary.totalCurrent, null);
  assert.equal(emptySummary.projectedGrade, '—');

  // Record an actual 0 score in one paper
  ws.potentialMarks.papers[0] = {
    ...ws.potentialMarks.papers[0],
    currentMark: 0,
    previousMark: null,
    status: 'assessed',
    history: [0],
  };
  const zeroSummary = computePotentialMarkSummary(ws.potentialMarks.papers);
  assert.equal(zeroSummary.hasAnyMarks, true);
  assert.equal(zeroSummary.totalCurrent, 0);
  assert.equal(zeroSummary.assessedCount, 1);
  assert.equal(zeroSummary.projectedGrade, 'B');
});

test('Saturday gate detects Saturday vs Sunday-Friday accurately', () => {
  // 2026-12-19 is Saturday, 2026-12-20 is Sunday
  const sat = getSaturdayCycleInfo(new Date(2026, 11, 19, 10, 0, 0));
  const sun = getSaturdayCycleInfo(new Date(2026, 11, 20, 10, 0, 0));
  assert.equal(sat.isSaturday, true);
  assert.equal(sat.daysUntilSaturday, 0);
  assert.equal(sun.isSaturday, false);
  assert.equal(sun.daysUntilSaturday, 6);
  assert.equal(sun.nextSatIso, '2026-12-26');
});

test('carryForwardUnchangedWeeklyMarks carries previous score including actual 0', () => {
  const ws = createNewStudentEmptyData({
    userId: 'u1',
    displayName: 'Student One',
    email: 's1@example.com',
  });

  ws.potentialMarks.papers[0] = {
    ...ws.potentialMarks.papers[0],
    currentMark: 0,
    previousMark: 0,
    status: 'assessed',
    history: [0],
    lastAssessedWeekIso: '2026-12-12',
  };
  ws.potentialMarks.papers[1] = {
    ...ws.potentialMarks.papers[1],
    currentMark: 82,
    previousMark: 78,
    status: 'assessed',
    history: [78, 82],
    lastAssessedWeekIso: '2026-12-12',
  };

  const carried = carryForwardUnchangedWeeklyMarks(ws.potentialMarks.papers, '2026-12-19');
  assert.equal(carried[0].currentMark, 0);
  assert.equal(carried[0].previousMark, 0);
  assert.equal(carried[0].status, 'pending');
  assert.deepEqual(carried[0].history, [0, 0]);
  assert.equal(carried[1].currentMark, 82);
  assert.equal(carried[1].previousMark, 82);
  assert.equal(carried[1].lastAssessedWeekIso, '2026-12-19');
  // Unassessed papers remain strictly null
  assert.equal(carried[2].currentMark, null);
  assert.equal(carried[2].status, 'unassessed');
});

test('College Syllabus derives strictly from nearest upcoming college exam chapters', () => {
  const ws = createNewStudentEmptyData({
    userId: 'u1',
    displayName: 'Student One',
    email: 's1@example.com',
  });

  ws.exams.collegeSchedule = [
    {
      examId: 'later-exam',
      name: 'Annual Exam',
      date: '2027-08-10',
      syllabusChapterIds: ['biology-1st-ch-01'],
    },
    {
      examId: 'near-exam',
      name: 'First Term',
      date: '2027-01-10',
      syllabusChapterIds: ['physics-1st-ch-01', 'physics-1st-ch-02', 'ict-ch-01', 'ict-ch-02'],
    },
  ];
  ws.subjectProgress['physics-1st'].completedChapterIds = ['physics-1st-ch-01'];
  ws.subjectProgress['ict'].completedChapterIds = ['ict-ch-01'];

  const cards = getDashboardSyllabusViewModel(ws);
  assert.equal(cards[0].coveragePercent, 50);
  assert.match(cards[0].subtitle, /First Term · 2\/4 ch\./);

  const upcoming = getUpcomingExamsViewModel(ws, '2026-12-20');
  assert.equal(upcoming[0].name, 'First Term');
  assert.equal(upcoming[0].daysRemaining, 21);
  assert.equal(upcoming[0].isNearest, true);
});

test('Revision planner shifts overlapping dates forward +1 day when maxPerDay is reached', () => {
  const existing = [
    {
      revisionId: 'r1',
      subjectId: 'physics-1st',
      chapterId: 'physics-1st-ch-01',
      subject: 'Physics 1st Paper',
      chapterNum: 'Chapter 01',
      title: 'Physical World',
      cycle: 'Revision 01',
      isoDate: '2026-12-21',
      shiftedDays: 0,
      accent: '#1D4ED8',
      status: 'upcoming' as const,
      lastRevisedIso: null,
      completedAtIso: null,
    },
  ];

  const preview = buildRevisionPlanPreview(existing, {
    startDate: '2026-12-20',
    pattern: 'balanced',
    customDays: '',
    maxPerDay: 1,
    todayIso: '2026-12-20',
  });

  // +1 day collides with 2026-12-21, so it shifts to 2026-12-22
  assert.equal(preview[0].originalDate, '2026-12-21');
  assert.equal(preview[0].finalDate, '2026-12-22');
  assert.equal(preview[0].shiftedDays, 1);

  // +3 days is 2026-12-23 (no collision)
  assert.equal(preview[1].finalDate, '2026-12-23');
  assert.equal(preview[1].shiftedDays, 0);
});

test('deriveRevisionViewModel computes live today, upcoming, missed, and 7-day calendar', () => {
  const vm = deriveRevisionViewModel(
    [
      {
        revisionId: 'r-past',
        subjectId: 'ict',
        chapterId: 'ict-ch-01',
        subject: 'ICT',
        chapterNum: 'Chapter 01',
        title: 'World',
        cycle: 'Revision 01',
        isoDate: '2026-12-18',
        shiftedDays: 0,
        accent: '#0E7490',
        status: 'upcoming',
        lastRevisedIso: null,
        completedAtIso: null,
      },
      {
        revisionId: 'r-today',
        subjectId: 'physics-1st',
        chapterId: 'physics-1st-ch-01',
        subject: 'Physics 1st Paper',
        chapterNum: 'Chapter 01',
        title: 'Measurement',
        cycle: 'Revision 01',
        isoDate: '2026-12-20',
        shiftedDays: 0,
        accent: '#1D4ED8',
        status: 'upcoming',
        lastRevisedIso: null,
        completedAtIso: null,
      },
      {
        revisionId: 'r-future',
        subjectId: 'biology-1st',
        chapterId: 'biology-1st-ch-01',
        subject: 'Biology 1st Paper',
        chapterNum: 'Chapter 01',
        title: 'Cell',
        cycle: 'Revision 01',
        isoDate: '2026-12-22',
        shiftedDays: 0,
        accent: '#059669',
        status: 'upcoming',
        lastRevisedIso: null,
        completedAtIso: null,
      },
    ],
    '2026-12-20'
  );

  assert.equal(vm.todayTask?.revisionId, 'r-today');
  assert.equal(vm.missedList.length, 1);
  assert.equal(vm.upcoming.length, 1);
  assert.equal(vm.overviewCounts.missed, 1);
  assert.equal(vm.overviewCounts.upcoming, 2);
  assert.equal(vm.weekDays.length, 7);
  assert.equal(vm.weekDays.find((d) => d.iso === '2026-12-18')?.status, 'missed');
  assert.equal(vm.weekDays.find((d) => d.iso === '2026-12-20')?.status, 'today');
  assert.equal(vm.weekDays.find((d) => d.iso === '2026-12-22')?.status, 'scheduled');
});

test('Admission track computes latest score and all-time average accurately', () => {
  const ws = createNewStudentEmptyData({
    userId: 'u1',
    displayName: 'Student One',
    email: 's1@example.com',
  });
  ws.exams.medical.records = [
    { recordId: 'm1', trackId: 'medical', date: '2026-11-01', marks: 60 },
    { recordId: 'm2', trackId: 'medical', date: '2026-12-01', marks: 75 },
  ];
  const med = getAdmissionTrackViewModel(ws, 'medical', '2026-12-20');
  assert.equal(med.latestMarks, 75);
  assert.equal(med.averageFormatted, '67.5');
  assert.equal(med.count, 2);
});

test('Deleting today mission promotes next same-day task or clears Today view', () => {
  const baseRevisions = [
    {
      revisionId: 'r-today-1',
      subjectId: 'physics-1st',
      chapterId: 'physics-1st-ch-01',
      subject: 'Physics 1st Paper',
      chapterNum: 'Chapter 01',
      title: 'Measurement',
      cycle: 'Revision 01',
      isoDate: '2026-12-20',
      shiftedDays: 0,
      accent: '#1D4ED8',
      status: 'upcoming' as const,
      lastRevisedIso: null,
      completedAtIso: null,
    },
    {
      revisionId: 'r-today-2',
      subjectId: 'chemistry-1st',
      chapterId: 'chemistry-1st-ch-01',
      subject: 'Chemistry 1st Paper',
      chapterNum: 'Chapter 01',
      title: 'Laboratory',
      cycle: 'Revision 01',
      isoDate: '2026-12-20',
      shiftedDays: 0,
      accent: '#7C3AED',
      status: 'upcoming' as const,
      lastRevisedIso: null,
      completedAtIso: null,
    },
  ];

  const afterDeleteFirst = deriveRevisionViewModel(
    baseRevisions.filter((r) => r.revisionId !== 'r-today-1'),
    '2026-12-20'
  );
  assert.equal(afterDeleteFirst.todayTask?.revisionId, 'r-today-2');
  assert.equal(afterDeleteFirst.overviewCounts.upcoming, 1);

  const afterDeleteAllToday = deriveRevisionViewModel(
    baseRevisions.filter((r) => r.isoDate !== '2026-12-20'),
    '2026-12-20'
  );
  assert.equal(afterDeleteAllToday.todayTask, null);
  assert.equal(afterDeleteAllToday.overviewCounts.upcoming, 0);
});

test('Resetting all revision sessions empties queues, counts, and calendar statuses', () => {
  const vm = deriveRevisionViewModel([], '2026-12-20');
  assert.equal(vm.todayTask, null);
  assert.equal(vm.upcoming.length, 0);
  assert.equal(vm.missedList.length, 0);
  assert.equal(vm.completedHistory.length, 0);
  assert.deepEqual(vm.overviewCounts, { completed: 0, upcoming: 0, missed: 0 });
  assert.equal(vm.weekDays.filter((d) => !d.isToday).every((d) => d.status === 'unscheduled'), true);
  assert.equal(vm.weekDays.find((d) => d.isToday)?.status, 'today');
});

