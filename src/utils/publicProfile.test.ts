import test from 'node:test';
import assert from 'node:assert/strict';
import { createNewStudentEmptyData } from '../data/universalData';
import {
  buildPublicProfileSnapshot,
  buildShareProfileUrl,
  extractProfileIdFromSearch,
  filterPublicProfiles,
  getPublicProfileDigest,
  isValidHandle,
  normalizeHandle,
  safeExternalPhotoUrl,
} from './publicProfile';

test('buildPublicProfileSnapshot excludes PII, includes handle, and preserves null vs 0 marks', () => {
  const ws = createNewStudentEmptyData({
    userId: 'user_abc123',
    displayName: 'Amina Rahman',
    email: 'amina@private.example.com',
    photoURL: 'https://lh3.googleusercontent.com/avatar.png',
  });
  ws.handle = '@Amina_07';
  ws.subjectProgress['physics-1st'].completedChapterIds = ['physics-1st-ch-01', 'physics-1st-ch-02'];
  ws.potentialMarks.papers[0] = {
    ...ws.potentialMarks.papers[0],
    currentMark: 0,
    status: 'assessed',
    history: [0],
  };
  ws.exams.collegeSchedule = [
    {
      examId: 'ex-1',
      name: 'Mid Term',
      date: '2027-02-15',
      syllabusChapterIds: ['physics-1st-ch-01', 'physics-1st-ch-03'],
    },
  ];
  ws.exams.medical.records = [
    { recordId: 'm1', trackId: 'medical', date: '2026-12-01', marks: 72.25 },
    { recordId: 'm2', trackId: 'medical', date: '2026-12-10', marks: 81.5 },
  ];

  const snap = buildPublicProfileSnapshot(ws);
  assert.equal('email' in snap, false);
  assert.equal(snap.handle, 'amina_07');
  assert.equal(snap.displayName, 'Amina Rahman');
  assert.equal(snap.searchName, 'amina rahman');
  assert.equal(snap.hscCompletedChapters, 2);
  assert.equal(snap.potentialTotal, 0);
  assert.equal(snap.potentialAssessedCount, 1);
  assert.equal(snap.subjects[0].currentMark, 0);
  assert.equal(snap.subjects[1].currentMark, null);
  assert.equal(snap.collegeExams[0].completed, 1);
  assert.equal(snap.collegeExams[0].total, 2);
  assert.equal(snap.collegeExams[0].percent, 50);
  assert.equal(snap.medicalLatestMarks, 81.5);
  assert.equal(snap.medicalAverageMarks, 76.88);
  assert.deepEqual(snap.medicalRecentMarks, [72.25, 81.5]);
});

test('normalizeHandle and isValidHandle enforce unique user ID constraints', () => {
  assert.equal(normalizeHandle(' @Rahim_2028 '), 'rahim_2028');
  assert.equal(isValidHandle('rahim_2028'), true);
  assert.equal(isValidHandle('ab'), false);
  assert.equal(isValidHandle('_invalid'), false);
  assert.equal(isValidHandle('has space'), false);
  assert.equal(isValidHandle('BadCase'), false);
  assert.equal(isValidHandle('a'.repeat(31)), false);
});

test('safeExternalPhotoUrl allows https and compressed raster data URLs, blocking SVG and scripts', () => {
  assert.equal(safeExternalPhotoUrl('https://example.com/p.png'), 'https://example.com/p.png');
  assert.equal(safeExternalPhotoUrl('data:image/webp;base64,UklGRh4='), 'data:image/webp;base64,UklGRh4=');
  assert.equal(safeExternalPhotoUrl('data:image/jpeg;base64,/9j/4AAQ='), 'data:image/jpeg;base64,/9j/4AAQ=');
  assert.equal(safeExternalPhotoUrl('http://example.com/p.png'), null);
  assert.equal(safeExternalPhotoUrl('javascript:alert(1)'), null);
  assert.equal(safeExternalPhotoUrl('data:image/svg+xml,<svg/>'), null);
});

test('filterPublicProfiles matches displayName, @handle, and exact userId', () => {
  const wsA = createNewStudentEmptyData({ userId: 'uid_1', displayName: 'Amina Rahman', email: 'a@x.com' });
  wsA.handle = 'amina_07';
  const wsB = createNewStudentEmptyData({ userId: 'uid_2', displayName: 'Tanvir Ahmed', email: 'b@x.com' });
  wsB.handle = 'tanvir_hsc';
  const list = [buildPublicProfileSnapshot(wsA), buildPublicProfileSnapshot(wsB)];

  assert.equal(filterPublicProfiles(list, '').length, 2);
  assert.equal(filterPublicProfiles(list, 'TANVIR').length, 1);
  assert.equal(filterPublicProfiles(list, '@amina_07')[0].userId, 'uid_1');
  assert.equal(filterPublicProfiles(list, 'tanvir_hsc')[0].displayName, 'Tanvir Ahmed');
  assert.equal(filterPublicProfiles(list, 'uid_2')[0].displayName, 'Tanvir Ahmed');
  assert.equal(filterPublicProfiles(list, 'nobody').length, 0);
});

test('extractProfileIdFromSearch validates IDs/handles and buildShareProfileUrl generates clean links', () => {
  assert.equal(extractProfileIdFromSearch('?profile=abc_123-XYZ'), 'abc_123-XYZ');
  assert.equal(extractProfileIdFromSearch('?profile=@amina_07'), 'amina_07');
  assert.equal(extractProfileIdFromSearch('?profile=../bad'), null);
  assert.equal(extractProfileIdFromSearch('?profile=<script>'), null);
  assert.equal(extractProfileIdFromSearch(''), null);
  assert.equal(
    buildShareProfileUrl('https://studyworld.app', 'amina_07'),
    'https://studyworld.app/?profile=amina_07'
  );
});

test('getPublicProfileDigest changes when marks, handle, or progress change', () => {
  const ws = createNewStudentEmptyData({ userId: 'u1', displayName: 'Student', email: 's@x.com' });
  const d1 = getPublicProfileDigest(buildPublicProfileSnapshot(ws));
  ws.handle = 'student_01';
  const d2 = getPublicProfileDigest(buildPublicProfileSnapshot(ws));
  ws.subjectProgress['ict'].completedChapterIds = ['ict-ch-01'];
  const d3 = getPublicProfileDigest(buildPublicProfileSnapshot(ws));
  assert.notEqual(d1, d2);
  assert.notEqual(d2, d3);
});

test('getPublicProfileDigest is independent of nested map key order', () => {
  const ws = createNewStudentEmptyData({ userId: 'u1', displayName: 'Student', email: 's@x.com' });
  ws.handle = 'student_01';
  ws.exams.medical.records = [
    {
      recordId: 'med_1',
      trackId: 'medical',
      date: '2026-12-01',
      marks: 80.5,
      hasProof: true,
      proofName: 'result.png',
      proofMimeType: 'image/png',
      proofSizeBytes: 12000,
    },
  ];
  const snapA = buildPublicProfileSnapshot(ws);
  const snapB = {
    ...snapA,
    subjects: snapA.subjects.map((s) => ({
      targetMark: s.targetMark,
      subjectId: s.subjectId,
      percent: s.percent,
      name: s.name,
      currentMark: s.currentMark,
      total: s.total,
      completed: s.completed,
    })),
    medicalRecords: (snapA.medicalRecords ?? []).map((r) => ({
      proofSizeBytes: r.proofSizeBytes,
      recordId: r.recordId,
      proofName: r.proofName,
      proofMimeType: r.proofMimeType,
      marks: r.marks,
      hasProof: r.hasProof,
      date: r.date,
    })),
  };
  assert.equal(getPublicProfileDigest(snapA), getPublicProfileDigest(snapB));
});

test('buildPublicProfileSnapshot sanitizes invalid dates, IDs, and blank proofName for firestore.rules', () => {
  const ws = createNewStudentEmptyData({ userId: 'u1', displayName: '   ', email: 's@x.com' });
  ws.handle = 'valid_user_1';
  ws.exams.collegeSchedule = [
    { examId: 'bad-date', name: 'Broken', date: 'not-a-date', syllabusChapterIds: [] },
    { examId: 'ok', name: '   ', date: '2027-03-01', syllabusChapterIds: ['physics-1st-ch-01'] },
  ];
  ws.exams.medical.records = [
    { recordId: 'bad id!', trackId: 'medical', date: '2026-12-01', marks: 55 },
    {
      recordId: 'good-id_1',
      trackId: 'medical',
      date: '2026-12-05',
      marks: 999,
      hasProof: true,
      proofName: '   ',
      proofMimeType: 'image/png',
      proofSizeBytes: 0,
    },
  ];
  const snap = buildPublicProfileSnapshot(ws);
  assert.equal(snap.displayName, 'Student');
  assert.equal(snap.searchName, 'student');
  assert.equal(snap.collegeExams.length, 1);
  assert.equal(snap.collegeExams[0].name, 'College Exam');
  const medicalRecords = snap.medicalRecords ?? [];
  assert.equal(medicalRecords.length, 1);
  assert.equal(medicalRecords[0].recordId, 'good-id_1');
  assert.equal(medicalRecords[0].marks, 500);
  assert.equal(medicalRecords[0].proofName, null);
  assert.equal(medicalRecords[0].proofSizeBytes, null);
});

