export type PageId = 'home' | 'subjects' | 'potential-mark' | 'exams' | 'revision';
export type PotentialMarkTab = 'assessment' | 'growth' | 'charts' | 'history';
export type SubjectGroup = 'Science' | 'Languages' | 'Computing';
export type PaperStatus = 'unassessed' | 'assessed' | 'pending';
export type AdmissionTrackId = 'medical' | 'dhaka-university';
export type ExamsViewMode = 'overview' | 'college' | AdmissionTrackId;
export type RevisionStatus = 'upcoming' | 'completed' | 'missed';
export type RevisionPatternId = 'balanced' | 'fibonacci' | 'sprint' | 'custom';
export type PotentialMarkPartKey = 'mcq' | 'cq' | 'written';
export type FourthSubjectKey = 'biology' | 'higher-math';

export interface PotentialMarkPartDef {
  key: PotentialMarkPartKey;
  label: string;
  max: number;
  pass: number;
}

export interface PotentialMarkPaperDef {
  subjectId: string;
  groupKey: string;
  title: string;
  paper: string;
  group: SubjectGroup;
  accent: string;
  hasPractical: boolean;
  parts: PotentialMarkPartDef[];
}

export interface HscSubjectGroupDef {
  key: string;
  name: string;
  maxMarks: number;
  paperIds: string[];
}

export type PotentialMarkBreakdown = Partial<Record<PotentialMarkPartKey, number | null>>;

export interface UniversalTopic {
  topicId: string;
  title: string;
}

export interface UniversalChapter {
  chapterId: string;
  number: number;
  label: string;
  title: string;
  topics: UniversalTopic[];
}

export interface UniversalSubject {
  subjectId: string;
  name: string;
  title: string;
  paper: string;
  group: SubjectGroup;
  iconKey?: 'physics' | 'chemistry' | 'biology' | 'math' | 'ict' | 'language';
  accentColor: string;
  accentRgb?: string;
  glowColor?: string;
  glowRgb?: string;
  badgeBg: string;
  borderTint: string;
  surfaceTint: string;
  waveStroke: string;
  trackStroke: string;
  isPanoramic?: boolean;
  chapters: UniversalChapter[];
}

export interface RevisionPatternPreset {
  id: RevisionPatternId;
  label: string;
  summary: string;
  intervals: number[];
}

export interface SubjectProgressRecord {
  subjectId: string;
  completedChapterIds: string[];
  completedTopicIds: string[];
}

export interface CustomTopicRecord {
  topicId: string;
  subjectId: string;
  chapterId: string;
  title: string;
}

export interface PotentialMarkPaperRecord {
  subjectId: string;
  previousMark: number | null;
  currentMark: number | null;
  targetMark: number | null;
  status: PaperStatus;
  history: number[];
  lastAssessedWeekIso: string | null;
  marks?: PotentialMarkBreakdown | null;
  prevMarks?: PotentialMarkBreakdown | null;
}

export interface PotentialMarkHistoryEntry {
  entryId: string;
  week: string;
  date: string;
  weekIso: string;
  subjectId: string;
  prev: number | null;
  mark: number | null;
  status: PaperStatus;
  marks?: PotentialMarkBreakdown | null;
  breakdown?: string | null;
}

export interface CollegeExamRecord {
  examId: string;
  name: string;
  date: string;
  syllabusChapterIds: string[];
}

export type AdmissionProofMimeType =
  | 'image/jpeg'
  | 'image/png'
  | 'image/webp'
  | 'application/pdf';

export interface AdmissionExamScore {
  recordId: string;
  trackId: AdmissionTrackId;
  date: string;
  marks: number;
  hasProof?: boolean;
  proofName?: string | null;
  proofMimeType?: AdmissionProofMimeType | null;
  proofSizeBytes?: number | null;
}

export interface AdmissionExamProofPayload {
  recordId: string;
  trackId: AdmissionTrackId;
  fileName: string;
  mimeType: AdmissionProofMimeType;
  sizeBytes: number;
  dataUrl: string;
}

export interface PublicAdmissionProofMeta {
  recordId: string;
  date: string;
  marks: number;
  hasProof: boolean;
  proofName: string | null;
  proofMimeType: AdmissionProofMimeType | null;
  proofSizeBytes: number | null;
}

export interface AdmissionTrackData {
  trackId: AdmissionTrackId;
  nextExamDate: string | null;
  maxMarks: number;
  records: AdmissionExamScore[];
}

export interface RevisionItemRecord {
  revisionId: string;
  subjectId: string;
  chapterId: string;
  subject: string;
  chapterNum: string;
  title: string;
  cycle: string;
  isoDate: string;
  shiftedDays: number;
  accent: string;
  status: RevisionStatus;
  lastRevisedIso: string | null;
  completedAtIso: string | null;
}

export interface StudentWorkspaceData {
  userId: string;
  handle?: string | null;
  displayName: string;
  email: string;
  photoURL: string | null;
  lastCarriedForwardSatIso: string | null;
  fourthSubjectKey?: FourthSubjectKey;
  subjectProgress: Record<string, SubjectProgressRecord>;
  customTopicsByChapter: Record<string, CustomTopicRecord[]>;
  potentialMarks: {
    papers: PotentialMarkPaperRecord[];
    historyLog: PotentialMarkHistoryEntry[];
  };
  exams: {
    collegeSchedule: CollegeExamRecord[];
    medical: AdmissionTrackData;
    'dhaka-university': AdmissionTrackData;
  };
  revisions: RevisionItemRecord[];
}

export interface PublicSubjectSummary {
  subjectId: string;
  name: string;
  completed: number;
  total: number;
  percent: number;
  currentMark: number | null;
  targetMark: number | null;
}

export interface PublicCollegeExamSummary {
  name: string;
  date: string;
  completed: number;
  total: number;
  percent: number;
}

export interface PublicStudentProfile {
  userId: string;
  handle: string | null;
  displayName: string;
  searchName: string;
  photoURL: string | null;
  hscCompletedChapters: number;
  hscTotalChapters: number;
  hscPercent: number;
  collegeSyllabusName: string | null;
  collegeSyllabusCompleted: number;
  collegeSyllabusTotal: number;
  collegeSyllabusPercent: number;
  potentialTotal: number | null;
  potentialMaxTotal: number;
  potentialAssessedCount: number;
  potentialGrade: string;
  potentialGpa: string;
  subjects: PublicSubjectSummary[];
  collegeExams: PublicCollegeExamSummary[];
  medicalNextDate: string | null;
  medicalMaxMarks: number;
  medicalLatestMarks: number | null;
  medicalAverageMarks: number | null;
  medicalExamCount: number;
  medicalRecentMarks: number[];
  medicalRecords?: PublicAdmissionProofMeta[];
  duNextDate: string | null;
  duMaxMarks: number;
  duLatestMarks: number | null;
  duAverageMarks: number | null;
  duExamCount: number;
  duRecentMarks: number[];
  duRecords?: PublicAdmissionProofMeta[];
  updatedAtIso?: string | null;
}
