import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
} from 'firebase/firestore';
import { isDemoUserId } from '../data/demoWorkspace';
import {
  UNIVERSAL_ACADEMIC_DATA,
  createNewStudentEmptyData,
} from '../data/universalData';
import type {
  AdmissionExamProofPayload,
  AdmissionExamScore,
  AdmissionProofMimeType,
  AdmissionTrackId,
  CollegeExamRecord,
  CustomTopicRecord,
  FourthSubjectKey,
  PaperStatus,
  PotentialMarkBreakdown,
  PotentialMarkHistoryEntry,
  PotentialMarkPaperRecord,
  PublicAdmissionProofMeta,
  PublicStudentProfile,
  RevisionItemRecord,
  RevisionStatus,
  StudentWorkspaceData,
} from '../types/studyWorld';
import {
  type PreparedProofFile,
  isAllowedProofMimeType,
  isSafeProofDataUrl,
  sanitizeProofFileName,
} from '../utils/admissionProof';
import {
  SAFE_ID_PATTERN,
  carryForwardUnchangedWeeklyMarks,
  clampDecimalMark,
  formatFullAdmissionDate,
  getSaturdayCycleInfo,
  getTodayISO,
  sanitizeText,
} from '../utils/calculations';
import {
  buildPublicProfileSnapshot,
  getPublicProfileDigest,
  isValidHandle,
  normalizeHandle,
  safeExternalPhotoUrl,
} from '../utils/publicProfile';
import {
  formatPaperBreakdown,
  getEmptyBreakdown,
  normalizeBreakdown,
} from '../utils/potentialMark';
import { OperationType, auth, db, handleFirestoreError } from './firebase';

function safeUserDisplayName(user: User): string {
  const raw = user.displayName?.trim() || user.email?.split('@')[0] || 'Student';
  return sanitizeText(raw, 120);
}

/**
 * Ensures the newly signed-in Google user has an isolated empty workspace in Firestore.
 * Runs strictly once (when `users/{uid}/settings/workspace` does not exist).
 */
export async function ensureAndLoadUserWorkspace(user: User): Promise<StudentWorkspaceData> {
  const uid = user.uid;
  const basePath = `users/${uid}`;
  const profileRef = doc(db, 'users', uid);
  const metaRef = doc(db, 'users', uid, 'settings', 'workspace');

  const displayName = safeUserDisplayName(user);
  const email = sanitizeText(user.email || '', 254);
  const photoURL = user.photoURL ? user.photoURL.slice(0, 500) : null;

  let metaSnap;
  try {
    metaSnap = await getDoc(metaRef);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `${basePath}/settings/workspace`);
  }

  if (!metaSnap.exists()) {
    const empty = createNewStudentEmptyData({
      userId: uid,
      displayName,
      email,
      photoURL,
    });

    try {
      const batch = writeBatch(db);
      batch.set(profileRef, {
        userId: uid,
        handle: null,
        displayName,
        email,
        photoURL: safeExternalPhotoUrl(photoURL),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(metaRef, {
        userId: uid,
        lastCarriedForwardSatIso: null,
        fourthSubjectKey: 'biology',
        initializedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      for (const sub of UNIVERSAL_ACADEMIC_DATA.subjects) {
        batch.set(doc(db, 'users', uid, 'subjectProgress', sub.subjectId), {
          userId: uid,
          subjectId: sub.subjectId,
          completedChapterIds: [],
          completedTopicIds: [],
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'users', uid, 'potentialMarks', sub.subjectId), {
          userId: uid,
          subjectId: sub.subjectId,
          previousMark: null,
          currentMark: null,
          targetMark: null,
          marks: getEmptyBreakdown(sub.subjectId),
          prevMarks: null,
          status: 'unassessed',
          history: [],
          lastAssessedWeekIso: null,
          updatedAt: serverTimestamp(),
        });
      }

      (['medical', 'dhaka-university'] as AdmissionTrackId[]).forEach((trackId) => {
        batch.set(doc(db, 'users', uid, 'admissionTracks', trackId), {
          userId: uid,
          trackId,
          nextExamDate: null,
          maxMarks: trackId === 'dhaka-university' ? 60 : 100,
          updatedAt: serverTimestamp(),
        });
      });

      await batch.commit();
      return empty;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${basePath} (init)`);
    }
  }

  // Existing user: refresh profile display info only if needed, then load all subcollections
  const metaData = metaSnap.data() as {
    lastCarriedForwardSatIso?: string | null;
    fourthSubjectKey?: FourthSubjectKey;
  };
  const workspace = createNewStudentEmptyData({
    userId: uid,
    displayName,
    email,
    photoURL,
  });
  workspace.lastCarriedForwardSatIso = metaData.lastCarriedForwardSatIso ?? null;
  workspace.fourthSubjectKey =
    metaData.fourthSubjectKey === 'higher-math' ? 'higher-math' : 'biology';

  try {
    const [
      profileSnap,
      progSnap,
      customTopicsSnap,
      pmPapersSnap,
      pmHistorySnap,
      collegeSnap,
      admTracksSnap,
      admRecordsSnap,
      revisionsSnap,
    ] = await Promise.all([
      getDoc(profileRef),
      getDocs(query(collection(db, 'users', uid, 'subjectProgress'), where('userId', '==', uid), limit(25))),
      getDocs(query(collection(db, 'users', uid, 'customTopics'), where('userId', '==', uid), limit(500))),
      getDocs(query(collection(db, 'users', uid, 'potentialMarks'), where('userId', '==', uid), limit(25))),
      getDocs(query(collection(db, 'users', uid, 'potentialMarkHistory'), where('userId', '==', uid), limit(300))),
      getDocs(query(collection(db, 'users', uid, 'collegeExams'), where('userId', '==', uid), limit(50))),
      getDocs(query(collection(db, 'users', uid, 'admissionTracks'), where('userId', '==', uid), limit(10))),
      getDocs(query(collection(db, 'users', uid, 'admissionRecords'), where('userId', '==', uid), limit(200))),
      getDocs(query(collection(db, 'users', uid, 'revisions'), where('userId', '==', uid), limit(400))),
    ]);

    if (profileSnap.exists()) {
      const pData = profileSnap.data() as {
        displayName?: string;
        handle?: string | null;
        photoURL?: string | null;
      };
      if (typeof pData.displayName === 'string' && pData.displayName.trim()) {
        workspace.displayName = sanitizeText(pData.displayName, 120);
      }
      if (typeof pData.handle === 'string' && isValidHandle(pData.handle)) {
        workspace.handle = pData.handle;
      } else {
        workspace.handle = null;
      }
      if ('photoURL' in pData) {
        workspace.photoURL = safeExternalPhotoUrl(pData.photoURL ?? null);
      }
    }

    progSnap.forEach((d) => {
      const data = d.data() as {
        subjectId: string;
        completedChapterIds?: string[];
        completedTopicIds?: string[];
      };
      workspace.subjectProgress[data.subjectId] = {
        subjectId: data.subjectId,
        completedChapterIds: Array.isArray(data.completedChapterIds) ? data.completedChapterIds : [],
        completedTopicIds: Array.isArray(data.completedTopicIds) ? data.completedTopicIds : [],
      };
    });

    customTopicsSnap.forEach((d) => {
      const t = d.data() as CustomTopicRecord;
      if (!workspace.customTopicsByChapter[t.chapterId]) {
        workspace.customTopicsByChapter[t.chapterId] = [];
      }
      workspace.customTopicsByChapter[t.chapterId].push({
        topicId: t.topicId,
        subjectId: t.subjectId,
        chapterId: t.chapterId,
        title: t.title,
      });
    });

    const paperMap = new Map<string, PotentialMarkPaperRecord>();
    pmPapersSnap.forEach((d) => {
      const p = d.data() as Partial<PotentialMarkPaperRecord> & { subjectId: string };
      paperMap.set(p.subjectId, {
        subjectId: p.subjectId,
        previousMark: typeof p.previousMark === 'number' ? p.previousMark : null,
        currentMark: typeof p.currentMark === 'number' ? p.currentMark : null,
        targetMark: typeof p.targetMark === 'number' ? p.targetMark : null,
        marks: p.marks ? normalizeBreakdown(p.subjectId, p.marks) : getEmptyBreakdown(p.subjectId),
        prevMarks: p.prevMarks ? normalizeBreakdown(p.subjectId, p.prevMarks) : null,
        status: (p.status as PaperStatus) || 'unassessed',
        history: Array.isArray(p.history) ? p.history.filter((n): n is number => typeof n === 'number') : [],
        lastAssessedWeekIso: typeof p.lastAssessedWeekIso === 'string' ? p.lastAssessedWeekIso : null,
      });
    });
    workspace.potentialMarks.papers = UNIVERSAL_ACADEMIC_DATA.subjects.map(
      (sub) =>
        paperMap.get(sub.subjectId) || {
          subjectId: sub.subjectId,
          previousMark: null,
          currentMark: null,
          targetMark: null,
          marks: getEmptyBreakdown(sub.subjectId),
          prevMarks: null,
          status: 'unassessed',
          history: [],
          lastAssessedWeekIso: null,
        }
    );

    const historyItems: PotentialMarkHistoryEntry[] = [];
    pmHistorySnap.forEach((d) => {
      const h = d.data() as PotentialMarkHistoryEntry;
      historyItems.push({
        entryId: h.entryId,
        week: h.week,
        date: h.date,
        weekIso: h.weekIso,
        subjectId: h.subjectId,
        prev: typeof h.prev === 'number' ? h.prev : null,
        mark: typeof h.mark === 'number' ? h.mark : null,
        marks: h.marks ? normalizeBreakdown(h.subjectId, h.marks) : null,
        breakdown: typeof h.breakdown === 'string' ? h.breakdown : null,
        status: h.status,
      });
    });
    historyItems.sort((a, b) => b.weekIso.localeCompare(a.weekIso));
    workspace.potentialMarks.historyLog = historyItems;

    const collegeExams: CollegeExamRecord[] = [];
    collegeSnap.forEach((d) => {
      const ex = d.data() as CollegeExamRecord;
      collegeExams.push({
        examId: ex.examId,
        name: ex.name,
        date: ex.date,
        syllabusChapterIds: Array.isArray(ex.syllabusChapterIds) ? ex.syllabusChapterIds : [],
      });
    });
    workspace.exams.collegeSchedule = collegeExams.sort((a, b) => a.date.localeCompare(b.date));

    admTracksSnap.forEach((d) => {
      const tr = d.data() as { trackId: AdmissionTrackId; nextExamDate: string | null; maxMarks: number };
      if (tr.trackId === 'medical' || tr.trackId === 'dhaka-university') {
        workspace.exams[tr.trackId].nextExamDate = tr.nextExamDate || null;
        if (tr.trackId === 'dhaka-university') {
          const nextMax = typeof tr.maxMarks === 'number' && tr.maxMarks !== 100 ? tr.maxMarks : 60;
          workspace.exams['dhaka-university'].maxMarks = nextMax;
          if (tr.maxMarks !== nextMax) {
            void updateDoc(doc(db, 'users', uid, 'admissionTracks', 'dhaka-university'), {
              maxMarks: nextMax,
              updatedAt: serverTimestamp(),
            }).catch((err) => {
              console.warn('Could not migrate Dhaka University maxMarks to 60:', err);
            });
          }
        } else {
          workspace.exams.medical.maxMarks = typeof tr.maxMarks === 'number' ? tr.maxMarks : 100;
        }
      }
    });

    admRecordsSnap.forEach((d) => {
      const rec = d.data() as AdmissionExamScore;
      if (rec.trackId === 'medical' || rec.trackId === 'dhaka-university') {
        const hasProof = Boolean(rec.hasProof);
        workspace.exams[rec.trackId].records.push({
          recordId: rec.recordId,
          trackId: rec.trackId,
          date: rec.date,
          marks: rec.marks,
          hasProof,
          proofName: hasProof && typeof rec.proofName === 'string' ? rec.proofName : null,
          proofMimeType:
            hasProof && isAllowedProofMimeType(rec.proofMimeType) ? rec.proofMimeType : null,
          proofSizeBytes:
            hasProof && typeof rec.proofSizeBytes === 'number' && rec.proofSizeBytes > 0
              ? rec.proofSizeBytes
              : null,
        });
      }
    });

    const revItems: RevisionItemRecord[] = [];
    revisionsSnap.forEach((d) => {
      const r = d.data() as RevisionItemRecord;
      revItems.push({
        revisionId: r.revisionId,
        subjectId: r.subjectId,
        chapterId: r.chapterId,
        subject: r.subject,
        chapterNum: r.chapterNum,
        title: r.title,
        cycle: r.cycle,
        isoDate: r.isoDate,
        shiftedDays: typeof r.shiftedDays === 'number' ? r.shiftedDays : 0,
        accent: r.accent,
        status: r.status,
        lastRevisedIso: r.lastRevisedIso ?? null,
        completedAtIso: r.completedAtIso ?? null,
      });
    });
    workspace.revisions = revItems;

    // Auto carry-forward unchanged weekly marks on Saturday when a new Saturday cycle starts
    const satInfo = getSaturdayCycleInfo();
    if (satInfo.isSaturday && workspace.lastCarriedForwardSatIso !== satInfo.mostRecentSatIso) {
      const updatedPapers = carryForwardUnchangedWeeklyMarks(
        workspace.potentialMarks.papers,
        satInfo.mostRecentSatIso
      );
      const changedPapers = updatedPapers.filter((p, idx) => p !== workspace.potentialMarks.papers[idx]);

      if (changedPapers.length > 0) {
        const cfBatch = writeBatch(db);
        const weekLabel = formatWeekLabel(satInfo.mostRecentSatIso);
        const dateLabel = formatFullAdmissionDate(satInfo.mostRecentSatIso);

        const newHistoryEntries: PotentialMarkHistoryEntry[] = [];

        for (const p of changedPapers) {
          const safeMarks = p.marks ? normalizeBreakdown(p.subjectId, p.marks) : getEmptyBreakdown(p.subjectId);
          const safePrevMarks = p.prevMarks ? normalizeBreakdown(p.subjectId, p.prevMarks) : null;
          cfBatch.update(doc(db, 'users', uid, 'potentialMarks', p.subjectId), {
            previousMark: p.previousMark,
            currentMark: p.currentMark,
            targetMark: p.targetMark,
            marks: safeMarks,
            prevMarks: safePrevMarks,
            status: p.status,
            history: p.history.slice(-260),
            lastAssessedWeekIso: p.lastAssessedWeekIso,
            updatedAt: serverTimestamp(),
          });
          const entryId = `wk-${satInfo.mostRecentSatIso}-${p.subjectId}`;
          const breakdownText = formatPaperBreakdown(p) || null;
          const historyEntry: PotentialMarkHistoryEntry = {
            entryId,
            week: weekLabel,
            date: dateLabel,
            weekIso: satInfo.mostRecentSatIso,
            subjectId: p.subjectId,
            prev: p.previousMark,
            mark: p.currentMark,
            marks: safeMarks,
            breakdown: breakdownText ? sanitizeText(breakdownText, 160) : null,
            status: p.status,
          };
          newHistoryEntries.push(historyEntry);
          cfBatch.set(doc(db, 'users', uid, 'potentialMarkHistory', entryId), {
            userId: uid,
            ...historyEntry,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        cfBatch.update(metaRef, {
          lastCarriedForwardSatIso: satInfo.mostRecentSatIso,
          updatedAt: serverTimestamp(),
        });
        await cfBatch.commit();

        const seenIds = new Set(newHistoryEntries.map((e) => e.entryId));
        workspace.potentialMarks.historyLog = [
          ...newHistoryEntries,
          ...workspace.potentialMarks.historyLog.filter((e) => !seenIds.has(e.entryId)),
        ].sort((a, b) => b.weekIso.localeCompare(a.weekIso));
        workspace.potentialMarks.papers = updatedPapers;
        workspace.lastCarriedForwardSatIso = satInfo.mostRecentSatIso;
      }
    }

    return workspace;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, basePath);
  }
}

export function formatWeekLabel(isoDate: string): string {
  const [, m, d] = isoDate.split('-');
  return `Sat ${m}/${d}`;
}

export async function persistSubjectProgress(
  userId: string,
  subjectId: string,
  completedChapterIds: string[],
  completedTopicIds: string[]
): Promise<void> {
  if (isDemoUserId(userId)) return;
  const path = `users/${userId}/subjectProgress/${subjectId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'subjectProgress', subjectId), {
      userId,
      subjectId,
      completedChapterIds: completedChapterIds.slice(0, 40),
      completedTopicIds: completedTopicIds.slice(0, 200),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistAddCustomTopic(
  userId: string,
  topic: CustomTopicRecord
): Promise<void> {
  if (isDemoUserId(userId)) return;
  const path = `users/${userId}/customTopics/${topic.topicId}`;
  try {
    await setDoc(doc(db, 'users', userId, 'customTopics', topic.topicId), {
      userId,
      topicId: topic.topicId,
      subjectId: topic.subjectId,
      chapterId: topic.chapterId,
      title: sanitizeText(topic.title, 200),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistDeleteCustomTopic(
  userId: string,
  topicId: string
): Promise<void> {
  if (isDemoUserId(userId)) return;
  const path = `users/${userId}/customTopics/${topicId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'customTopics', topicId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function persistPotentialMarkTarget(
  userId: string,
  subjectId: string,
  targetMark: number | null
): Promise<void> {
  if (isDemoUserId(userId)) return;
  const path = `users/${userId}/potentialMarks/${subjectId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'potentialMarks', subjectId), {
      targetMark,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistFourthSubject(
  userId: string,
  fourthSubjectKey: FourthSubjectKey
): Promise<void> {
  if (isDemoUserId(userId)) return;
  const path = `users/${userId}/settings/workspace`;
  try {
    await updateDoc(doc(db, 'users', userId, 'settings', 'workspace'), {
      fourthSubjectKey,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistPotentialMarkScore(
  userId: string,
  paper: PotentialMarkPaperRecord,
  historyEntry: PotentialMarkHistoryEntry
): Promise<void> {
  await persistBatchPotentialMarks(userId, [{ paper, historyEntry }]);
}

export async function persistBatchPotentialMarks(
  userId: string,
  updates: Array<{ paper: PotentialMarkPaperRecord; historyEntry: PotentialMarkHistoryEntry }>
): Promise<void> {
  if (isDemoUserId(userId) || !updates.length) return;
  const path = `users/${userId}/potentialMarks (batch)`;
  try {
    const existingSnaps = await Promise.all(
      updates.map(({ historyEntry }) =>
        getDoc(doc(db, 'users', userId, 'potentialMarkHistory', historyEntry.entryId))
      )
    );

    const batch = writeBatch(db);
    updates.forEach(({ paper, historyEntry }, idx) => {
      const safeMarks: PotentialMarkBreakdown = paper.marks
        ? normalizeBreakdown(paper.subjectId, paper.marks)
        : getEmptyBreakdown(paper.subjectId);
      const safePrevMarks: PotentialMarkBreakdown | null = paper.prevMarks
        ? normalizeBreakdown(paper.subjectId, paper.prevMarks)
        : null;

      batch.update(doc(db, 'users', userId, 'potentialMarks', paper.subjectId), {
        previousMark: paper.previousMark,
        currentMark: paper.currentMark,
        targetMark: paper.targetMark,
        marks: safeMarks,
        prevMarks: safePrevMarks,
        status: paper.status,
        history: paper.history.slice(-260),
        lastAssessedWeekIso: paper.lastAssessedWeekIso,
        updatedAt: serverTimestamp(),
      });

      const histRef = doc(db, 'users', userId, 'potentialMarkHistory', historyEntry.entryId);
      const histMarks: PotentialMarkBreakdown | null = historyEntry.marks
        ? normalizeBreakdown(historyEntry.subjectId, historyEntry.marks)
        : null;
      const breakdownText = historyEntry.breakdown
        ? sanitizeText(historyEntry.breakdown, 160)
        : null;

      if (existingSnaps[idx].exists()) {
        batch.update(histRef, {
          prev: historyEntry.prev,
          mark: historyEntry.mark,
          marks: histMarks,
          breakdown: breakdownText,
          status: historyEntry.status,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(histRef, {
          userId,
          entryId: historyEntry.entryId,
          week: sanitizeText(historyEntry.week, 40),
          date: sanitizeText(historyEntry.date, 40),
          weekIso: historyEntry.weekIso,
          subjectId: historyEntry.subjectId,
          prev: historyEntry.prev,
          mark: historyEntry.mark,
          marks: histMarks,
          breakdown: breakdownText,
          status: historyEntry.status,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistCollegeExam(
  userId: string,
  exam: CollegeExamRecord,
  isNew: boolean
): Promise<void> {
  if (isDemoUserId(userId)) return;
  const path = `users/${userId}/collegeExams/${exam.examId}`;
  try {
    const ref = doc(db, 'users', userId, 'collegeExams', exam.examId);
    if (isNew) {
      await setDoc(ref, {
        userId,
        examId: exam.examId,
        name: sanitizeText(exam.name, 120),
        date: exam.date,
        syllabusChapterIds: exam.syllabusChapterIds.slice(0, 200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: sanitizeText(exam.name, 120),
        date: exam.date,
        syllabusChapterIds: exam.syllabusChapterIds.slice(0, 200),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function persistDeleteCollegeExam(
  userId: string,
  examId: string
): Promise<void> {
  if (isDemoUserId(userId)) return;
  const path = `users/${userId}/collegeExams/${examId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'collegeExams', examId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function persistAdmissionNextDate(
  userId: string,
  trackId: AdmissionTrackId,
  nextExamDate: string | null,
  maxMarks: number
): Promise<void> {
  if (isDemoUserId(userId)) return;
  const path = `users/${userId}/admissionTracks/${trackId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'admissionTracks', trackId), {
      nextExamDate,
      maxMarks,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistAddAdmissionRecord(
  userId: string,
  record: AdmissionExamScore,
  proof?: PreparedProofFile | null,
  publishPublicProof = false
): Promise<void> {
  if (isDemoUserId(userId)) return;
  const path = `users/${userId}/admissionRecords/${record.recordId}`;
  try {
    const batch = writeBatch(db);
    const hasProof = Boolean(proof && isSafeProofDataUrl(proof.dataUrl, proof.mimeType));
    const safeName = hasProof && proof ? sanitizeProofFileName(proof.fileName, proof.mimeType) : null;
    const safeSize =
      hasProof && proof ? Math.min(750_000, Math.max(1, Math.round(proof.sizeBytes))) : null;

    batch.set(doc(db, 'users', userId, 'admissionRecords', record.recordId), {
      userId,
      recordId: record.recordId,
      trackId: record.trackId,
      date: record.date,
      marks: clampDecimalMark(record.marks, 500),
      hasProof,
      proofName: safeName,
      proofMimeType: hasProof && proof ? proof.mimeType : null,
      proofSizeBytes: safeSize,
      createdAt: serverTimestamp(),
    });

    if (hasProof && proof && safeName && safeSize) {
      const payload = {
        userId,
        recordId: record.recordId,
        trackId: record.trackId,
        fileName: safeName,
        mimeType: proof.mimeType,
        sizeBytes: safeSize,
        dataUrl: proof.dataUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(doc(db, 'users', userId, 'admissionProofs', record.recordId), payload);
      if (publishPublicProof) {
        batch.set(doc(db, 'publicProfiles', userId, 'admissionProofs', record.recordId), payload);
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function persistAttachAdmissionProof(
  userId: string,
  record: AdmissionExamScore,
  proof: PreparedProofFile,
  publishPublicProof = false
): Promise<void> {
  if (isDemoUserId(userId)) return;
  if (!isSafeProofDataUrl(proof.dataUrl, proof.mimeType)) {
    throw new Error('Proof file failed security validation.');
  }
  const safeName = sanitizeProofFileName(proof.fileName, proof.mimeType);
  const safeSize = Math.min(750_000, Math.max(1, Math.round(proof.sizeBytes)));
  const path = `users/${userId}/admissionProofs/${record.recordId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', userId, 'admissionRecords', record.recordId), {
      hasProof: true,
      proofName: safeName,
      proofMimeType: proof.mimeType,
      proofSizeBytes: safeSize,
    });

    const privProofRef = doc(db, 'users', userId, 'admissionProofs', record.recordId);
    const existingPriv = await getDoc(privProofRef);
    if (existingPriv.exists()) {
      batch.update(privProofRef, {
        fileName: safeName,
        mimeType: proof.mimeType,
        sizeBytes: safeSize,
        dataUrl: proof.dataUrl,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(privProofRef, {
        userId,
        recordId: record.recordId,
        trackId: record.trackId,
        fileName: safeName,
        mimeType: proof.mimeType,
        sizeBytes: safeSize,
        dataUrl: proof.dataUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (publishPublicProof) {
      const pubProofRef = doc(db, 'publicProfiles', userId, 'admissionProofs', record.recordId);
      const existingPub = await getDoc(pubProofRef);
      if (existingPub.exists()) {
        batch.update(pubProofRef, {
          fileName: safeName,
          mimeType: proof.mimeType,
          sizeBytes: safeSize,
          dataUrl: proof.dataUrl,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.set(pubProofRef, {
          userId,
          recordId: record.recordId,
          trackId: record.trackId,
          fileName: safeName,
          mimeType: proof.mimeType,
          sizeBytes: safeSize,
          dataUrl: proof.dataUrl,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistRemoveAdmissionProof(
  userId: string,
  recordId: string
): Promise<void> {
  if (isDemoUserId(userId)) return;
  const path = `users/${userId}/admissionProofs/${recordId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', userId, 'admissionRecords', recordId), {
      hasProof: false,
      proofName: null,
      proofMimeType: null,
      proofSizeBytes: null,
    });
    batch.delete(doc(db, 'users', userId, 'admissionProofs', recordId));
    batch.delete(doc(db, 'publicProfiles', userId, 'admissionProofs', recordId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function persistDeleteAdmissionRecord(
  userId: string,
  recordId: string
): Promise<void> {
  if (isDemoUserId(userId)) return;
  const path = `users/${userId}/admissionRecords/${recordId}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', userId, 'admissionRecords', recordId));
    batch.delete(doc(db, 'users', userId, 'admissionProofs', recordId));
    batch.delete(doc(db, 'publicProfiles', userId, 'admissionProofs', recordId));
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Lazy-loads a single admission exam proof payload ONLY when a user opens it in detail.
 */
export async function fetchAdmissionProof(options: {
  ownerUserId: string;
  recordId: string;
  scope: 'private' | 'public';
}): Promise<AdmissionExamProofPayload | null> {
  const { ownerUserId, recordId, scope } = options;
  if (isDemoUserId(ownerUserId)) {
    return null;
  }
  if (!SAFE_ID_PATTERN.test(ownerUserId) || !SAFE_ID_PATTERN.test(recordId)) {
    return null;
  }
  const ref =
    scope === 'private'
      ? doc(db, 'users', ownerUserId, 'admissionProofs', recordId)
      : doc(db, 'publicProfiles', ownerUserId, 'admissionProofs', recordId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return null;
    const d = snap.data() as Record<string, unknown>;
    const mimeType = typeof d.mimeType === 'string' && isAllowedProofMimeType(d.mimeType)
      ? (d.mimeType as AdmissionProofMimeType)
      : null;
    const dataUrl = typeof d.dataUrl === 'string' ? d.dataUrl : null;
    if (!mimeType || !dataUrl || !isSafeProofDataUrl(dataUrl, mimeType)) {
      return null;
    }
    return {
      recordId: String(d.recordId || recordId),
      trackId: d.trackId === 'dhaka-university' ? 'dhaka-university' : 'medical',
      fileName: typeof d.fileName === 'string' ? d.fileName : 'exam-proof',
      mimeType,
      sizeBytes: typeof d.sizeBytes === 'number' ? d.sizeBytes : 0,
      dataUrl,
    };
  } catch (error) {
    console.error('Could not load admission exam proof:', error);
    throw error;
  }
}

export async function persistAddRevisions(
  userId: string,
  items: RevisionItemRecord[]
): Promise<void> {
  if (isDemoUserId(userId)) return;
  const path = `users/${userId}/revisions`;
  try {
    const batch = writeBatch(db);
    for (const it of items) {
      batch.set(doc(db, 'users', userId, 'revisions', it.revisionId), {
        userId,
        revisionId: it.revisionId,
        subjectId: it.subjectId,
        chapterId: it.chapterId,
        subject: sanitizeText(it.subject, 100),
        chapterNum: sanitizeText(it.chapterNum, 30),
        title: sanitizeText(it.title, 200),
        cycle: sanitizeText(it.cycle, 40),
        isoDate: it.isoDate,
        shiftedDays: Math.min(365, Math.max(0, Math.round(it.shiftedDays))),
        accent: sanitizeText(it.accent, 20),
        status: it.status,
        lastRevisedIso: it.lastRevisedIso ?? null,
        completedAtIso: it.completedAtIso ?? null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function persistRevisionStatus(
  userId: string,
  revisionId: string,
  status: RevisionStatus,
  completedAtIso: string | null = status === 'completed' ? getTodayISO() : null,
  lastRevisedIso: string | null = status === 'completed' ? getTodayISO() : null
): Promise<void> {
  if (isDemoUserId(userId)) return;
  const path = `users/${userId}/revisions/${revisionId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'revisions', revisionId), {
      status,
      completedAtIso,
      lastRevisedIso,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function persistDeleteRevision(
  userId: string,
  revisionId: string
): Promise<void> {
  if (isDemoUserId(userId)) return;
  const path = `users/${userId}/revisions/${revisionId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'revisions', revisionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function persistDeleteAllRevisions(
  userId: string,
  revisionIds: string[]
): Promise<void> {
  if (isDemoUserId(userId) || !revisionIds.length) return;
  const path = `users/${userId}/revisions`;
  const chunkSize = 400;
  try {
    for (let i = 0; i < revisionIds.length; i += chunkSize) {
      const chunk = revisionIds.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const revisionId of chunk) {
        batch.delete(doc(db, 'users', userId, 'revisions', revisionId));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function mapDocToPublicProfile(raw: Record<string, unknown>): PublicStudentProfile {
  const ts = raw.updatedAt as Timestamp | undefined;
  let updatedAtIso: string | null = null;
  if (ts && typeof ts.toDate === 'function') {
    const d = ts.toDate();
    updatedAtIso = d.toISOString().slice(0, 10);
  }
  return {
    userId: String(raw.userId || ''),
    handle: typeof raw.handle === 'string' && isValidHandle(raw.handle) ? raw.handle : null,
    displayName: String(raw.displayName || 'Student'),
    searchName: String(raw.searchName || ''),
    photoURL: safeExternalPhotoUrl(typeof raw.photoURL === 'string' ? raw.photoURL : null),
    hscCompletedChapters: typeof raw.hscCompletedChapters === 'number' ? raw.hscCompletedChapters : 0,
    hscTotalChapters: typeof raw.hscTotalChapters === 'number' ? raw.hscTotalChapters : 1,
    hscPercent: typeof raw.hscPercent === 'number' ? raw.hscPercent : 0,
    collegeSyllabusName: typeof raw.collegeSyllabusName === 'string' ? raw.collegeSyllabusName : null,
    collegeSyllabusCompleted:
      typeof raw.collegeSyllabusCompleted === 'number' ? raw.collegeSyllabusCompleted : 0,
    collegeSyllabusTotal:
      typeof raw.collegeSyllabusTotal === 'number' ? raw.collegeSyllabusTotal : 0,
    collegeSyllabusPercent:
      typeof raw.collegeSyllabusPercent === 'number' ? raw.collegeSyllabusPercent : 0,
    potentialTotal: typeof raw.potentialTotal === 'number' ? raw.potentialTotal : null,
    potentialMaxTotal: typeof raw.potentialMaxTotal === 'number' ? raw.potentialMaxTotal : 1300,
    potentialAssessedCount:
      typeof raw.potentialAssessedCount === 'number' ? raw.potentialAssessedCount : 0,
    potentialGrade: typeof raw.potentialGrade === 'string' ? raw.potentialGrade : '—',
    potentialGpa: typeof raw.potentialGpa === 'string' ? raw.potentialGpa : '—',
    subjects: Array.isArray(raw.subjects) ? (raw.subjects as PublicStudentProfile['subjects']) : [],
    collegeExams: Array.isArray(raw.collegeExams)
      ? (raw.collegeExams as PublicStudentProfile['collegeExams'])
      : [],
    medicalNextDate: typeof raw.medicalNextDate === 'string' ? raw.medicalNextDate : null,
    medicalMaxMarks: typeof raw.medicalMaxMarks === 'number' ? raw.medicalMaxMarks : 100,
    medicalLatestMarks: typeof raw.medicalLatestMarks === 'number' ? raw.medicalLatestMarks : null,
    medicalAverageMarks: typeof raw.medicalAverageMarks === 'number' ? raw.medicalAverageMarks : null,
    medicalExamCount: typeof raw.medicalExamCount === 'number' ? raw.medicalExamCount : 0,
    medicalRecentMarks: Array.isArray(raw.medicalRecentMarks)
      ? raw.medicalRecentMarks.filter((n): n is number => typeof n === 'number')
      : [],
    medicalRecords: mapPublicAdmissionRecords(raw.medicalRecords),
    duNextDate: typeof raw.duNextDate === 'string' ? raw.duNextDate : null,
    duMaxMarks: typeof raw.duMaxMarks === 'number' ? raw.duMaxMarks : 60,
    duLatestMarks: typeof raw.duLatestMarks === 'number' ? raw.duLatestMarks : null,
    duAverageMarks: typeof raw.duAverageMarks === 'number' ? raw.duAverageMarks : null,
    duExamCount: typeof raw.duExamCount === 'number' ? raw.duExamCount : 0,
    duRecentMarks: Array.isArray(raw.duRecentMarks)
      ? raw.duRecentMarks.filter((n): n is number => typeof n === 'number')
      : [],
    duRecords: mapPublicAdmissionRecords(raw.duRecords),
    updatedAtIso,
  };
}

function mapPublicAdmissionRecords(rawList: unknown): PublicAdmissionProofMeta[] {
  if (!Array.isArray(rawList)) return [];
  const out: PublicAdmissionProofMeta[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    if (typeof r.recordId !== 'string' || typeof r.date !== 'string' || typeof r.marks !== 'number') {
      continue;
    }
    const hasProof = Boolean(r.hasProof);
    out.push({
      recordId: r.recordId,
      date: r.date,
      marks: r.marks,
      hasProof,
      proofName: hasProof && typeof r.proofName === 'string' ? r.proofName : null,
      proofMimeType:
        hasProof && typeof r.proofMimeType === 'string' && isAllowedProofMimeType(r.proofMimeType)
          ? (r.proofMimeType as AdmissionProofMimeType)
          : null,
      proofSizeBytes:
        hasProof && typeof r.proofSizeBytes === 'number' && r.proofSizeBytes > 0
          ? r.proofSizeBytes
          : null,
    });
  }
  return out;
}

function diagnosePublicProfilePayload(
  snapshot: PublicStudentProfile,
  existingHandle: string | null,
  existingUserId: string | null,
  isExisting: boolean
): Record<string, unknown> {
  const keys = Object.keys(snapshot);
  const firstSub = snapshot.subjects[0];
  const firstCol = snapshot.collegeExams[0];
  const firstMed = snapshot.medicalRecords?.[0];
  const firstDu = snapshot.duRecords?.[0];
  return {
    isExisting,
    uidMatchesAuth: auth.currentUser?.uid === snapshot.userId,
    emailVerified: auth.currentUser?.emailVerified ?? null,
    existingUidMatches: !isExisting || existingUserId === snapshot.userId,
    existingHandleMatches: !isExisting || existingHandle === snapshot.handle,
    handleValid: Boolean(snapshot.handle && isValidHandle(snapshot.handle)),
    keyCount: keys.length,
    displayNameLen: snapshot.displayName.length,
    searchNameLen: snapshot.searchName.length,
    photoURLType: snapshot.photoURL === null ? 'null' : snapshot.photoURL.startsWith('data:') ? 'data' : 'url',
    photoURLLen: snapshot.photoURL ? snapshot.photoURL.length : 0,
    hsc: [snapshot.hscCompletedChapters, snapshot.hscTotalChapters, snapshot.hscPercent],
    college: [
      snapshot.collegeSyllabusName ? snapshot.collegeSyllabusName.length : null,
      snapshot.collegeSyllabusCompleted,
      snapshot.collegeSyllabusTotal,
      snapshot.collegeSyllabusPercent,
    ],
    potential: [
      snapshot.potentialTotal,
      snapshot.potentialMaxTotal,
      snapshot.potentialAssessedCount,
      snapshot.potentialGrade.length,
      snapshot.potentialGpa.length,
    ],
    subjectsLen: snapshot.subjects.length,
    subject0Keys: firstSub ? Object.keys(firstSub) : [],
    subject0Types: firstSub
      ? [
          typeof firstSub.completed,
          Number.isInteger(firstSub.completed),
          typeof firstSub.total,
          Number.isInteger(firstSub.total),
          typeof firstSub.percent,
          Number.isInteger(firstSub.percent),
        ]
      : [],
    collegeExamsLen: snapshot.collegeExams.length,
    collegeExam0: firstCol ? { date: firstCol.date, nameLen: firstCol.name.length, ints: [Number.isInteger(firstCol.completed), Number.isInteger(firstCol.total), Number.isInteger(firstCol.percent)] } : null,
    medical: [
      snapshot.medicalNextDate,
      snapshot.medicalMaxMarks,
      Number.isInteger(snapshot.medicalMaxMarks),
      snapshot.medicalLatestMarks,
      snapshot.medicalAverageMarks,
      snapshot.medicalExamCount,
      snapshot.medicalRecentMarks.length,
      snapshot.medicalRecords?.length ?? 0,
    ],
    medicalRecord0: firstMed ? { keys: Object.keys(firstMed), idOk: SAFE_ID_PATTERN.test(firstMed.recordId), date: firstMed.date, marks: firstMed.marks, hasProof: firstMed.hasProof, mime: firstMed.proofMimeType, size: firstMed.proofSizeBytes, nameLen: firstMed.proofName?.length ?? null } : null,
    du: [
      snapshot.duNextDate,
      snapshot.duMaxMarks,
      Number.isInteger(snapshot.duMaxMarks),
      snapshot.duLatestMarks,
      snapshot.duAverageMarks,
      snapshot.duExamCount,
      snapshot.duRecentMarks.length,
      snapshot.duRecords?.length ?? 0,
    ],
    duRecord0: firstDu ? { keys: Object.keys(firstDu), idOk: SAFE_ID_PATTERN.test(firstDu.recordId), date: firstDu.date, marks: firstDu.marks, hasProof: firstDu.hasProof, mime: firstDu.proofMimeType, size: firstDu.proofSizeBytes, nameLen: firstDu.proofName?.length ?? null } : null,
  };
}

export async function persistPublicProfile(workspace: StudentWorkspaceData): Promise<void> {
  if (isDemoUserId(workspace.userId)) return;
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== workspace.userId || !currentUser.emailVerified) {
    return;
  }
  const snapshot = buildPublicProfileSnapshot(workspace);
  if (!snapshot.handle || !isValidHandle(snapshot.handle)) {
    return;
  }
  const path = `publicProfiles/${snapshot.userId}`;
  const publicRef = doc(db, 'publicProfiles', snapshot.userId);
  let operation: OperationType = OperationType.WRITE;
  let isExisting = false;
  let existingHandle: string | null = null;
  let existingUserId: string | null = null;
  try {
    const existingSnap = await getDoc(publicRef);
    isExisting = existingSnap.exists();
    operation = isExisting ? OperationType.UPDATE : OperationType.CREATE;
    let handleAlreadyVerifiedOnDoc = false;
    if (isExisting) {
      const rawExisting = existingSnap.data() as Record<string, unknown>;
      existingHandle = typeof rawExisting.handle === 'string' ? rawExisting.handle : null;
      existingUserId = typeof rawExisting.userId === 'string' ? rawExisting.userId : null;
      const existingData = mapDocToPublicProfile(rawExisting);
      if (existingData.handle === snapshot.handle) {
        if (getPublicProfileDigest(existingData) === getPublicProfileDigest(snapshot)) {
          return;
        }
        handleAlreadyVerifiedOnDoc = true;
      }
    }

    if (!handleAlreadyVerifiedOnDoc) {
      // Avoid spurious permission errors if a sync fires with a stale/unreserved handle
      const handleSnap = await getDoc(doc(db, 'handles', snapshot.handle));
      if (!handleSnap.exists()) {
        console.warn(`Skipping public profile sync: handle @${snapshot.handle} is not reserved yet.`);
        return;
      }
      const handleOwner = (handleSnap.data() as { userId?: string }).userId;
      if (handleOwner !== snapshot.userId) {
        console.warn(
          `Skipping public profile sync: handle @${snapshot.handle} belongs to another account.`
        );
        return;
      }
    }

    await setDoc(publicRef, {
      ...snapshot,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.error(
      'Public profile rule diagnostics:',
      JSON.stringify(diagnosePublicProfilePayload(snapshot, existingHandle, existingUserId, isExisting))
    );
    handleFirestoreError(error, operation, path);
  }
}

export async function fetchPublicProfileByHandle(
  rawHandle: string
): Promise<{ status: 'found'; profile: PublicStudentProfile } | { status: 'not_found' } | { status: 'invalid' }> {
  const normalized = normalizeHandle(rawHandle);
  if (!isValidHandle(normalized)) {
    return { status: 'invalid' };
  }
  try {
    const handleSnap = await getDoc(doc(db, 'handles', normalized));
    if (!handleSnap.exists()) {
      return { status: 'not_found' };
    }
    const ownerId = (handleSnap.data() as { userId?: string }).userId;
    if (!ownerId || !SAFE_ID_PATTERN.test(ownerId)) {
      return { status: 'not_found' };
    }
    const profileSnap = await getDoc(doc(db, 'publicProfiles', ownerId));
    if (!profileSnap.exists()) {
      return { status: 'not_found' };
    }
    return { status: 'found', profile: mapDocToPublicProfile(profileSnap.data() as Record<string, unknown>) };
  } catch (error) {
    console.error('Could not look up student by user ID:', error);
    throw error;
  }
}

export async function fetchPublicProfileById(idOrHandle: string): Promise<PublicStudentProfile | null> {
  const cleaned = idOrHandle.trim().replace(/^@+/, '');
  if (!cleaned || cleaned.length > 128 || !SAFE_ID_PATTERN.test(cleaned)) {
    return null;
  }
  try {
    const lower = cleaned.toLowerCase();
    if (isValidHandle(lower)) {
      const handleSnap = await getDoc(doc(db, 'handles', lower));
      if (handleSnap.exists()) {
        const ownerId = (handleSnap.data() as { userId?: string }).userId;
        if (ownerId && SAFE_ID_PATTERN.test(ownerId)) {
          const profileSnap = await getDoc(doc(db, 'publicProfiles', ownerId));
          if (profileSnap.exists()) {
            return mapDocToPublicProfile(profileSnap.data() as Record<string, unknown>);
          }
        }
      }
    }
    const snap = await getDoc(doc(db, 'publicProfiles', cleaned));
    if (!snap.exists()) return null;
    return mapDocToPublicProfile(snap.data() as Record<string, unknown>);
  } catch (error) {
    console.error('Could not fetch public profile:', error);
    throw error;
  }
}

export async function checkHandleAvailability(
  rawHandle: string,
  currentUserId: string
): Promise<'available' | 'taken' | 'mine' | 'invalid'> {
  const handle = normalizeHandle(rawHandle);
  if (!isValidHandle(handle)) return 'invalid';
  try {
    const snap = await getDoc(doc(db, 'handles', handle));
    if (!snap.exists()) return 'available';
    const ownerId = (snap.data() as { userId?: string }).userId;
    return ownerId === currentUserId ? 'mine' : 'taken';
  } catch (error) {
    console.error('Could not check handle availability:', error);
    throw error;
  }
}

export async function persistUpdateStudentProfile(options: {
  workspace: StudentWorkspaceData;
  displayName: string;
  handle: string;
  photoURL: string | null;
}): Promise<{ displayName: string; handle: string; photoURL: string | null }> {
  const uid = options.workspace.userId;
  const currentUser = auth.currentUser;
  if (!currentUser || currentUser.uid !== uid) {
    throw new Error('You must be signed in as the account owner to update this profile.');
  }
  const cleanName = sanitizeText(options.displayName, 120);
  if (!cleanName) {
    throw new Error('Display name cannot be empty.');
  }

  const normalizedHandle = normalizeHandle(options.handle);
  if (!isValidHandle(normalizedHandle)) {
    throw new Error('A unique user ID is required (3–30 lowercase letters, numbers, _ or -, starting with a letter or number).');
  }

  const cleanPhoto = safeExternalPhotoUrl(options.photoURL);
  if (options.photoURL && options.photoURL.trim() && cleanPhoto === null) {
    throw new Error('Please use a valid https:// image URL or a JPG, PNG, or WebP upload.');
  }

  const oldHandle =
    options.workspace.handle && isValidHandle(options.workspace.handle)
      ? options.workspace.handle
      : null;

  const updatedWorkspace: StudentWorkspaceData = {
    ...options.workspace,
    displayName: cleanName,
    handle: normalizedHandle,
    photoURL: cleanPhoto,
  };
  const publicSnapshot = buildPublicProfileSnapshot(updatedWorkspace);

  const userRef = doc(db, 'users', uid);
  const publicRef = doc(db, 'publicProfiles', uid);

  try {
    await runTransaction(db, async (tx) => {
      const newHandleRef = doc(db, 'handles', normalizedHandle);
      const existingClaim = await tx.get(newHandleRef);
      const shouldDeleteOld = Boolean(oldHandle && oldHandle !== normalizedHandle);
      const oldHandleRef = shouldDeleteOld ? doc(db, 'handles', oldHandle!) : null;
      const oldSnap = oldHandleRef ? await tx.get(oldHandleRef) : null;

      if (existingClaim.exists()) {
        const ownerId = (existingClaim.data() as { userId?: string }).userId;
        if (ownerId !== uid) {
          throw new Error('HANDLE_TAKEN');
        }
      } else {
        tx.set(newHandleRef, {
          handle: normalizedHandle,
          userId: uid,
          updatedAt: serverTimestamp(),
        });
      }

      if (
        oldHandleRef &&
        oldSnap &&
        oldSnap.exists() &&
        (oldSnap.data() as { userId?: string }).userId === uid
      ) {
        tx.delete(oldHandleRef);
      }

      tx.update(userRef, {
        displayName: cleanName,
        handle: normalizedHandle,
        photoURL: cleanPhoto,
        updatedAt: serverTimestamp(),
      });

      tx.set(publicRef, {
        ...publicSnapshot,
        updatedAt: serverTimestamp(),
      });
    });

    return {
      displayName: cleanName,
      handle: normalizedHandle,
      photoURL: cleanPhoto,
    };
  } catch (error) {
    if (error instanceof Error && error.message === 'HANDLE_TAKEN') {
      throw new Error('That unique user ID is already taken. Please choose another.');
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${uid} (profile update)`);
  }
}
