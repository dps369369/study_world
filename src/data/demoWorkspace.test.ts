import assert from 'node:assert/strict';
import test from 'node:test';
import { computeGrowthAnalytics, computeOverallHSC } from '../utils/potentialMark.ts';
import { DEMO_USER_ID, createDemoWorkspace, isDemoUserId } from './demoWorkspace.ts';

test('demo workspace user id helper matches only sandbox user', () => {
  assert.equal(isDemoUserId(DEMO_USER_ID), true);
  assert.equal(isDemoUserId('real-user-123'), false);
  assert.equal(isDemoUserId(null), false);
});

test('golden-a-plus preset yields Golden A+ (5.00) across all 13 papers', () => {
  const ws = createDemoWorkspace('golden-a-plus', '2026-12-21');
  const h = computeOverallHSC(ws.potentialMarks.papers, ws.fourthSubjectKey ?? 'biology');
  assert.equal(h.assessedPaperCount, 13);
  assert.equal(h.examFailed, false);
  assert.equal(h.finalGrade, 'A+');
  assert.equal(h.finalGpa, '5.00');
  assert.equal(h.isGolden, true);
  assert.equal(ws.potentialMarks.historyLog.length, 78);
});

test('a-plus bonus preset yields A+ (5.00) via 4th subject bonus without Golden A+', () => {
  const ws = createDemoWorkspace('a-plus', '2026-12-21');
  const h = computeOverallHSC(ws.potentialMarks.papers, ws.fourthSubjectKey ?? 'biology');
  assert.equal(h.assessedPaperCount, 13);
  assert.equal(h.examFailed, false);
  assert.equal(h.finalGrade, 'A+');
  assert.equal(h.finalGpa, '5.00');
  assert.equal(h.isGolden, false);
  assert.equal(h.bonus, 3.0);
});

test('fourth-fail preset passes HSC when optional 4th subject fails', () => {
  const ws = createDemoWorkspace('fourth-fail', '2026-12-21');
  const h = computeOverallHSC(ws.potentialMarks.papers, ws.fourthSubjectKey ?? 'biology');
  assert.equal(h.examFailed, false);
  assert.equal(h.bonus, 0);
  assert.equal(h.finalGrade, 'A');
  assert.equal(h.finalGpa, '4.83');
  const bio = h.results.find((r) => r.key === 'biology')!;
  assert.equal(bio.status, 'fail');
  assert.equal(bio.grade, 'F');
});

test('average preset provides non-failed passing student with A+ quick wins', () => {
  const ws = createDemoWorkspace('average', '2026-12-21');
  const growth = computeGrowthAnalytics(
    ws.potentialMarks.papers,
    ws.fourthSubjectKey ?? 'biology',
    'sixWeek'
  );
  assert.equal(growth.overall.examFailed, false);
  assert.equal(growth.overall.isGolden, false);
  assert.ok(growth.nearAPlus.length >= 2);
});

test('component-fail preset triggers FAIL · GPA 0.00 with exact component reasons', () => {
  const ws = createDemoWorkspace('component-fail', '2026-12-21');
  const h = computeOverallHSC(ws.potentialMarks.papers, ws.fourthSubjectKey ?? 'biology');
  assert.equal(h.examFailed, true);
  assert.equal(h.finalGrade, 'F');
  assert.equal(h.finalGpa, '0.00');
  assert.ok(h.failedMain.some((r) => r.key === 'physics'));
  assert.ok(h.failedMain.some((r) => r.key === 'chemistry'));
});

test('empty preset starts completely blank', () => {
  const ws = createDemoWorkspace('empty', '2026-12-21');
  const h = computeOverallHSC(ws.potentialMarks.papers, ws.fourthSubjectKey ?? 'biology');
  assert.equal(h.assessedPaperCount, 0);
  assert.equal(h.grandTotal, 0);
  assert.equal(ws.exams.collegeSchedule.length, 0);
  assert.equal(ws.revisions.length, 0);
});
