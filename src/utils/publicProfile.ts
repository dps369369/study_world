import { UNIVERSAL_ACADEMIC_DATA } from '../data/universalData';
import type {
  AdmissionExamScore,
  PublicAdmissionProofMeta,
  PublicCollegeExamSummary,
  PublicStudentProfile,
  PublicSubjectSummary,
  StudentWorkspaceData,
} from '../types/studyWorld';
import { isAllowedProofMimeType } from './admissionProof';
import {
  ISO_DATE_PATTERN,
  SAFE_ID_PATTERN,
  calculateCoveragePercent,
  clampDecimalMark,
  computePotentialMarkSummary,
  getAdmissionTrackViewModel,
  getSubjectProgressStats,
  sanitizeText,
} from './calculations';

export const HANDLE_PATTERN = /^[a-z0-9][a-z0-9_-]{2,29}$/;
export const MAX_AVATAR_DATA_URL_LENGTH = 70000;
const SAFE_DATA_IMAGE_PATTERN = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

/**
 * Normalizes a user-supplied unique handle (strips leading '@', trims, lowercases).
 */
export function normalizeHandle(raw: string): string {
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function isValidHandle(raw: string | null | undefined): boolean {
  if (!raw || typeof raw !== 'string') return false;
  return HANDLE_PATTERN.test(raw);
}

/**
 * Allows only https:// image URLs (<= 500 chars) or safe compressed raster data URLs
 * (jpeg, png, or webp <= 70 KB). Blocks SVG, http, and javascript URLs.
 */
export function safeExternalPhotoUrl(url: string | null | undefined): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('data:')) {
    if (trimmed.length > MAX_AVATAR_DATA_URL_LENGTH) return null;
    return SAFE_DATA_IMAGE_PATTERN.test(trimmed) ? trimmed : null;
  }

  if (trimmed.length > 500) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return null;
    return parsed.toString().slice(0, 500);
  } catch {
    return null;
  }
}

/**
 * Builds a strictly non-PII public academic snapshot for search and sharing.
 * Excludes email addresses, custom topics, and revision schedules.
 */
export function buildPublicProfileSnapshot(workspace: StudentWorkspaceData): PublicStudentProfile {
  const displayName = sanitizeText(workspace.displayName || 'Student', 120) || 'Student';
  const searchName = displayName.toLowerCase();
  const normalizedHandle = workspace.handle ? normalizeHandle(workspace.handle) : '';
  const handle = isValidHandle(normalizedHandle) ? normalizedHandle : null;

  let hscCompletedChapters = 0;
  let hscTotalChapters = 0;
  const allCompletedChapterIds = new Set<string>();

  const subjects: PublicSubjectSummary[] = UNIVERSAL_ACADEMIC_DATA.subjects.map((sub) => {
    const stats = getSubjectProgressStats(workspace, sub.subjectId);
    hscCompletedChapters += stats.completedChapters;
    hscTotalChapters += stats.totalChapters;
    for (const cid of stats.completedChapterIds) {
      allCompletedChapterIds.add(cid);
    }
    const paper = workspace.potentialMarks.papers.find((p) => p.subjectId === sub.subjectId);
    return {
      subjectId: sub.subjectId,
      name: sanitizeText(sub.name, 80),
      completed: stats.completedChapters,
      total: stats.totalChapters,
      percent: stats.coveragePercent,
      currentMark: paper && typeof paper.currentMark === 'number' ? Math.round(paper.currentMark) : null,
      targetMark: paper && typeof paper.targetMark === 'number' ? Math.round(paper.targetMark) : null,
    };
  });

  const collegeSorted = [...workspace.exams.collegeSchedule]
    .filter((ex) => typeof ex.date === 'string' && ISO_DATE_PATTERN.test(ex.date))
    .sort((a, b) => a.date.localeCompare(b.date));
  const collegeExams: PublicCollegeExamSummary[] = collegeSorted.slice(0, 30).map((ex) => {
    const chapterIds = Array.isArray(ex.syllabusChapterIds) ? ex.syllabusChapterIds : [];
    const total = Math.min(500, Math.max(0, chapterIds.length));
    const completed = Math.min(
      500,
      Math.max(0, chapterIds.filter((cid) => allCompletedChapterIds.has(cid)).length)
    );
    return {
      name: sanitizeText(ex.name, 120) || 'College Exam',
      date: ex.date,
      completed,
      total,
      percent: total > 0 ? calculateCoveragePercent(completed, total) : 0,
    };
  });

  const nearestCollege = collegeExams[0] || null;
  const pmSummary = computePotentialMarkSummary(workspace.potentialMarks.papers);
  const med = getAdmissionTrackViewModel(workspace, 'medical');
  const du = getAdmissionTrackViewModel(workspace, 'dhaka-university');

  const safeBoundedNum = (val: number | null, maxVal: number): number | null => {
    if (val === null || !Number.isFinite(val)) return null;
    return Math.min(maxVal, Math.max(0, Math.round(val * 100) / 100));
  };
  const safeIsoOrNull = (val: string | null | undefined): string | null =>
    typeof val === 'string' && ISO_DATE_PATTERN.test(val) ? val : null;

  const mapPublicRecords = (records: AdmissionExamScore[]): PublicAdmissionProofMeta[] =>
    records
      .filter(
        (r) =>
          typeof r.recordId === 'string' &&
          r.recordId.length >= 1 &&
          r.recordId.length <= 128 &&
          SAFE_ID_PATTERN.test(r.recordId) &&
          typeof r.date === 'string' &&
          ISO_DATE_PATTERN.test(r.date)
      )
      .slice(-30)
      .map((r) => {
        const hasProof = Boolean(r.hasProof);
        const safeName = hasProof && r.proofName ? sanitizeText(r.proofName, 120) : '';
        const safeSize =
          hasProof && typeof r.proofSizeBytes === 'number' && Number.isFinite(r.proofSizeBytes)
            ? Math.min(750_000, Math.round(r.proofSizeBytes))
            : 0;
        return {
          recordId: r.recordId,
          date: r.date,
          marks: clampDecimalMark(r.marks, 500),
          hasProof,
          proofName: safeName.length >= 1 ? safeName : null,
          proofMimeType:
            hasProof && isAllowedProofMimeType(r.proofMimeType) ? r.proofMimeType : null,
          proofSizeBytes: safeSize > 0 ? safeSize : null,
        };
      });

  const safePotentialTotal =
    pmSummary.totalCurrent !== null && Number.isFinite(pmSummary.totalCurrent)
      ? Math.min(1300, Math.max(0, Math.round(pmSummary.totalCurrent)))
      : null;

  return {
    userId: workspace.userId,
    handle,
    displayName,
    searchName,
    photoURL: safeExternalPhotoUrl(workspace.photoURL),
    hscCompletedChapters: Math.min(500, Math.max(0, Math.round(hscCompletedChapters))),
    hscTotalChapters: Math.min(500, Math.max(1, Math.round(hscTotalChapters))),
    hscPercent: calculateCoveragePercent(hscCompletedChapters, hscTotalChapters),
    collegeSyllabusName: nearestCollege ? sanitizeText(nearestCollege.name, 120) || null : null,
    collegeSyllabusCompleted: nearestCollege ? nearestCollege.completed : 0,
    collegeSyllabusTotal: nearestCollege ? nearestCollege.total : 0,
    collegeSyllabusPercent: nearestCollege ? nearestCollege.percent : 0,
    potentialTotal: safePotentialTotal,
    potentialMaxTotal: UNIVERSAL_ACADEMIC_DATA.maxTotalMarks,
    potentialAssessedCount: Math.min(13, Math.max(0, Math.round(pmSummary.assessedCount))),
    potentialGrade: sanitizeText(pmSummary.projectedGrade || '—', 10) || '—',
    potentialGpa: sanitizeText(pmSummary.projectedGpa || '—', 10) || '—',
    subjects,
    collegeExams,
    medicalNextDate: safeIsoOrNull(med.nextExamDate),
    medicalMaxMarks: Math.min(500, Math.max(1, Math.round(med.maxMarks || 100))),
    medicalLatestMarks: safeBoundedNum(med.latestMarks, 500),
    medicalAverageMarks: safeBoundedNum(med.averageMarks, 500),
    medicalExamCount: Math.min(500, Math.max(0, Math.round(med.count))),
    medicalRecentMarks: med.sortedExams.slice(-20).map((r) => clampDecimalMark(r.marks, 500)),
    medicalRecords: mapPublicRecords(med.sortedExams),
    duNextDate: safeIsoOrNull(du.nextExamDate),
    duMaxMarks: Math.min(500, Math.max(1, Math.round(du.maxMarks || 60))),
    duLatestMarks: safeBoundedNum(du.latestMarks, 500),
    duAverageMarks: safeBoundedNum(du.averageMarks, 500),
    duExamCount: Math.min(500, Math.max(0, Math.round(du.count))),
    duRecentMarks: du.sortedExams.slice(-20).map((r) => clampDecimalMark(r.marks, 500)),
    duRecords: mapPublicRecords(du.sortedExams),
  };
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

/**
 * Computes a deterministic key-order-independent digest used to avoid redundant
 * Firestore snapshot writes (Firestore does not preserve map key insertion order).
 */
export function getPublicProfileDigest(profile: PublicStudentProfile): string {
  const { updatedAtIso: _ignored, ...rest } = profile;
  return stableStringify(rest);
}

/**
 * Filters public student profiles by name, unique handle (@user_id), or raw UID.
 */
export function filterPublicProfiles(
  profiles: PublicStudentProfile[],
  rawQuery: string
): PublicStudentProfile[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return profiles;
  const qNoAt = q.replace(/^@+/, '');
  return profiles.filter(
    (p) =>
      p.searchName.includes(q) ||
      p.displayName.toLowerCase().includes(q) ||
      (p.handle !== null && (p.handle.includes(qNoAt) || `@${p.handle}`.includes(q))) ||
      p.userId.toLowerCase() === qNoAt
  );
}

/**
 * Validates and extracts a profile ID or handle from a URL query string (?profile=...).
 */
export function extractProfileIdFromSearch(search: string): string | null {
  try {
    const params = new URLSearchParams(search);
    const id = params.get('profile')?.trim().replace(/^@+/, '');
    if (!id || id.length > 128 || !SAFE_ID_PATTERN.test(id)) return null;
    return id;
  } catch {
    return null;
  }
}

/**
 * Builds a clean shareable link pointing directly to a student's public profile.
 * Prefers the student's unique handle when set.
 */
export function buildShareProfileUrl(origin: string, identifier: string): string {
  const url = new URL(origin);
  url.search = '';
  url.searchParams.set('profile', identifier);
  return url.toString();
}
