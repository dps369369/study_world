import { UNIVERSAL_ACADEMIC_DATA } from '../data/universalData';
import type {
  PublicCollegeExamSummary,
  PublicStudentProfile,
  PublicSubjectSummary,
  StudentWorkspaceData,
} from '../types/studyWorld';
import {
  SAFE_ID_PATTERN,
  calculateCoveragePercent,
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

  const collegeSorted = [...workspace.exams.collegeSchedule].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const collegeExams: PublicCollegeExamSummary[] = collegeSorted.slice(0, 30).map((ex) => {
    const chapterIds = Array.isArray(ex.syllabusChapterIds) ? ex.syllabusChapterIds : [];
    const total = chapterIds.length;
    const completed = chapterIds.filter((cid) => allCompletedChapterIds.has(cid)).length;
    return {
      name: sanitizeText(ex.name, 120),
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

  const roundAvg = (val: number | null) =>
    val === null ? null : Math.round(val * 10) / 10;

  return {
    userId: workspace.userId,
    handle,
    displayName,
    searchName,
    photoURL: safeExternalPhotoUrl(workspace.photoURL),
    hscCompletedChapters,
    hscTotalChapters: Math.max(1, hscTotalChapters),
    hscPercent: calculateCoveragePercent(hscCompletedChapters, hscTotalChapters),
    collegeSyllabusName: nearestCollege ? nearestCollege.name : null,
    collegeSyllabusCompleted: nearestCollege ? nearestCollege.completed : 0,
    collegeSyllabusTotal: nearestCollege ? nearestCollege.total : 0,
    collegeSyllabusPercent: nearestCollege ? nearestCollege.percent : 0,
    potentialTotal: pmSummary.totalCurrent !== null ? Math.round(pmSummary.totalCurrent) : null,
    potentialMaxTotal: UNIVERSAL_ACADEMIC_DATA.maxTotalMarks,
    potentialAssessedCount: pmSummary.assessedCount,
    potentialGrade: pmSummary.projectedGrade,
    potentialGpa: pmSummary.projectedGpa,
    subjects,
    collegeExams,
    medicalNextDate: med.nextExamDate || null,
    medicalMaxMarks: Math.min(500, Math.max(1, Math.round(med.maxMarks || 100))),
    medicalLatestMarks: med.latestMarks !== null ? Math.round(med.latestMarks) : null,
    medicalAverageMarks: roundAvg(med.averageMarks),
    medicalExamCount: med.count,
    medicalRecentMarks: med.sortedExams.slice(-20).map((r) => Math.min(500, Math.max(0, Math.round(r.marks)))),
    duNextDate: du.nextExamDate || null,
    duMaxMarks: Math.min(500, Math.max(1, Math.round(du.maxMarks || 100))),
    duLatestMarks: du.latestMarks !== null ? Math.round(du.latestMarks) : null,
    duAverageMarks: roundAvg(du.averageMarks),
    duExamCount: du.count,
    duRecentMarks: du.sortedExams.slice(-20).map((r) => Math.min(500, Math.max(0, Math.round(r.marks)))),
  };
}

/**
 * Computes a deterministic digest used to avoid redundant Firestore snapshot writes.
 */
export function getPublicProfileDigest(profile: PublicStudentProfile): string {
  const { updatedAtIso: _ignored, ...rest } = profile;
  return JSON.stringify(rest);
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
