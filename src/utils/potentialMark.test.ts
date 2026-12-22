import assert from 'node:assert/strict';
import test from 'node:test';
import { UNIVERSAL_ACADEMIC_DATA, createNewStudentEmptyData } from '../data/universalData.ts';
import type { PotentialMarkBreakdown, PotentialMarkPaperRecord } from '../types/studyWorld.ts';
import {
  PRACTICAL_MAX,
  UNIVERSAL_PRACTICAL,
  computeGrowthAnalytics,
  computeOverallHSC,
  evaluateHscSubject,
  formatPaperBreakdown,
  getComponentStats,
  getPaperDef,
  getPaperTotal,
  gradeFromMarks,
} from './potentialMark.ts';

function makeEmptyPapers(): PotentialMarkPaperRecord[] {
  return createNewStudentEmptyData({
    userId: 'u1',
    displayName: 'Test Student',
    email: 'test@example.com',
  }).potentialMarks.papers;
}

function withMarks(
  papers: PotentialMarkPaperRecord[],
  updates: Record<string, { marks: PotentialMarkBreakdown; previousMark?: number | null; history?: number[] }>
): PotentialMarkPaperRecord[] {
  return papers.map((p) => {
    const patch = updates[p.subjectId];
    if (!patch) return p;
    const candidate: PotentialMarkPaperRecord = {
      ...p,
      marks: patch.marks,
      previousMark: patch.previousMark ?? p.previousMark,
      status: 'assessed',
    };
    const total = getPaperTotal(candidate);
    return {
      ...candidate,
      currentMark: total,
      history: patch.history ?? (total !== null ? [total] : []),
    };
  });
}

test('exact 13-paper HSC breakdown and fixed 20/25 practical rules', () => {
  const defs = UNIVERSAL_ACADEMIC_DATA.potentialMarkDefs;
  assert.equal(defs.length, 13);
  assert.equal(UNIVERSAL_PRACTICAL, 20);
  assert.equal(PRACTICAL_MAX, 25);

  const practicalPapers = defs.filter((d) => d.hasPractical);
  assert.equal(practicalPapers.length, 9);
  for (const d of practicalPapers) {
    assert.deepEqual(
      d.parts.map((p) => [p.key, p.max, p.pass]),
      [
        ['mcq', 25, 8],
        ['cq', 50, 17],
      ]
    );
  }

  const bangla1 = getPaperDef('bangla-1st')!;
  assert.equal(bangla1.hasPractical, false);
  assert.deepEqual(
    bangla1.parts.map((p) => [p.key, p.max, p.pass]),
    [
      ['mcq', 30, 10],
      ['cq', 70, 23],
    ]
  );

  for (const id of ['bangla-2nd', 'english-1st', 'english-2nd']) {
    const d = getPaperDef(id)!;
    assert.equal(d.hasPractical, false);
    assert.deepEqual(
      d.parts.map((p) => [p.key, p.max, p.pass]),
      [['written', 100, 33]]
    );
  }
});

test('auto-applies fixed 20/25 practical only when an editable part is entered', () => {
  const papers = makeEmptyPapers();
  const phy1 = papers.find((p) => p.subjectId === 'physics-1st')!;
  assert.equal(getPaperTotal(phy1), null);
  assert.equal(formatPaperBreakdown(phy1), '');

  const updated = withMarks(papers, {
    'physics-1st': { marks: { mcq: 20, cq: 40 } },
  });
  const phy1After = updated.find((p) => p.subjectId === 'physics-1st')!;
  assert.equal(getPaperTotal(phy1After), 80); // 20 + 40 + 20 practical
  assert.equal(formatPaperBreakdown(phy1After), 'MCQ 20/25 · CQ 40/50 · PRAC 20/25');
});

test('official HSC grading has no rounding up on boundary marks', () => {
  assert.deepEqual(gradeFromMarks(160, 200), { grade: 'A+', gp: 5.0 });
  assert.deepEqual(gradeFromMarks(159, 200), { grade: 'A', gp: 4.0 });
  assert.deepEqual(gradeFromMarks(140, 200), { grade: 'A', gp: 4.0 });
  assert.deepEqual(gradeFromMarks(139, 200), { grade: 'A-', gp: 3.5 });
  assert.deepEqual(gradeFromMarks(120, 200), { grade: 'A-', gp: 3.5 });
  assert.deepEqual(gradeFromMarks(119, 200), { grade: 'B', gp: 3.0 });
  assert.deepEqual(gradeFromMarks(100, 200), { grade: 'B', gp: 3.0 });
  assert.deepEqual(gradeFromMarks(99, 200), { grade: 'C', gp: 2.0 });
  assert.deepEqual(gradeFromMarks(80, 200), { grade: 'C', gp: 2.0 });
  assert.deepEqual(gradeFromMarks(79, 200), { grade: 'D', gp: 1.0 });
  assert.deepEqual(gradeFromMarks(66, 200), { grade: 'D', gp: 1.0 });
  assert.deepEqual(gradeFromMarks(65, 200), { grade: 'F', gp: 0.0 });

  assert.deepEqual(gradeFromMarks(80, 100), { grade: 'A+', gp: 5.0 });
  assert.deepEqual(gradeFromMarks(79, 100), { grade: 'A', gp: 4.0 });
  assert.deepEqual(gradeFromMarks(33, 100), { grade: 'D', gp: 1.0 });
  assert.deepEqual(gradeFromMarks(32, 100), { grade: 'F', gp: 0.0 });
});

test('strict per-paper component failure fails the subject even with full marks elsewhere', () => {
  const papers = withMarks(makeEmptyPapers(), {
    'physics-1st': { marks: { mcq: 7, cq: 50 } }, // MCQ < 8 fail!
    'physics-2nd': { marks: { mcq: 25, cq: 50 } },
  });
  const phyGroup = UNIVERSAL_ACADEMIC_DATA.hscSubjectGroups.find((g) => g.key === 'physics')!;
  const res = evaluateHscSubject(phyGroup, papers);
  assert.equal(res.status, 'fail');
  assert.equal(res.grade, 'F');
  assert.equal(res.gp, 0);
  assert.equal(res.total, 172); // (7 + 50 + 20) + (25 + 50 + 20)
  assert.ok(res.failReasons.some((r) => r.includes('MCQ 7/25')));
});

test('Golden A+, 4th subject bonus, main fail vs optional 4th fail', () => {
  const allAPlus = withMarks(makeEmptyPapers(), {
    'bangla-1st': { marks: { mcq: 25, cq: 58 }, previousMark: 78, history: [72, 83] },
    'bangla-2nd': { marks: { written: 80 }, previousMark: 76, history: [70, 80] },
    'english-1st': { marks: { written: 85 }, previousMark: 80, history: [76, 85] },
    'english-2nd': { marks: { written: 81 }, previousMark: 78, history: [74, 81] },
    ict: { marks: { mcq: 23, cq: 42 }, previousMark: 80, history: [76, 85] },
    'physics-1st': { marks: { mcq: 22, cq: 40 }, previousMark: 78, history: [72, 82] },
    'physics-2nd': { marks: { mcq: 21, cq: 40 }, previousMark: 75, history: [70, 81] },
    'chemistry-1st': { marks: { mcq: 22, cq: 40 }, previousMark: 76, history: [71, 82] },
    'chemistry-2nd': { marks: { mcq: 21, cq: 40 }, previousMark: 75, history: [70, 81] },
    'biology-1st': { marks: { mcq: 22, cq: 40 }, previousMark: 76, history: [72, 82] },
    'biology-2nd': { marks: { mcq: 21, cq: 39 }, previousMark: 75, history: [70, 80] },
    'higher-math-1st': { marks: { mcq: 23, cq: 42 }, previousMark: 80, history: [76, 85] },
    'higher-math-2nd': { marks: { mcq: 21, cq: 40 }, previousMark: 76, history: [71, 81] },
  });

  const golden = computeOverallHSC(allAPlus, 'biology');
  assert.equal(golden.assessedPaperCount, 13);
  assert.equal(golden.examFailed, false);
  assert.equal(golden.finalGrade, 'A+');
  assert.equal(golden.finalGpa, '5.00');
  assert.equal(golden.bonus, 3.0);
  assert.equal(golden.isGolden, true);

  // Failing optional 4th subject (Biology) does NOT fail HSC exam
  const bioFail = withMarks(allAPlus, {
    'biology-1st': { marks: { mcq: 5, cq: 35 } },
  });
  const bioRes = computeOverallHSC(bioFail, 'biology');
  assert.equal(bioRes.examFailed, false);
  assert.equal(bioRes.bonus, 0);
  assert.equal(bioRes.finalGpa, '5.00');
  assert.equal(bioRes.isGolden, false);

  // Failing a MAIN subject (Higher Math when Biology is 4th) DOES fail HSC
  const mainFail = withMarks(allAPlus, {
    'higher-math-1st': { marks: { mcq: 6, cq: 40 } },
  });
  const mainRes = computeOverallHSC(mainFail, 'biology');
  assert.equal(mainRes.examFailed, true);
  assert.equal(mainRes.finalGrade, 'F');
  assert.equal(mainRes.finalGpa, '0.00');
});

test('component stats and growth analytics quick wins', () => {
  const papers = withMarks(makeEmptyPapers(), {
    ict: { marks: { mcq: 20, cq: 35 }, previousMark: 70, history: [65, 75] }, // 75/100 => +5 to A+
    'physics-1st': { marks: { mcq: 18, cq: 32 }, previousMark: 65, history: [60, 70] },
    'physics-2nd': { marks: { mcq: 20, cq: 35 }, previousMark: 70, history: [66, 75] }, // 145/200 => +15 to A+
  });

  const stats = getComponentStats(papers);
  assert.equal(stats.mcq, Math.round(((20 + 18 + 20) / 75) * 100));
  assert.equal(stats.cq, Math.round(((35 + 32 + 35) / 150) * 100));

  const growth = computeGrowthAnalytics(papers, 'biology', 'sixWeek');
  assert.equal(growth.netGain, 29); // (75-65) + (70-60) + (75-66)
  assert.equal(growth.upCount, 3);
  assert.equal(growth.downCount, 0);
  assert.equal(growth.nearAPlus.length, 2);
  assert.equal(growth.nearAPlus[0].key, 'ict');
  assert.equal(growth.nearAPlus[0].gap, 5);
  assert.equal(growth.nearAPlus[1].key, 'physics');
  assert.equal(growth.nearAPlus[1].gap, 15);
});
