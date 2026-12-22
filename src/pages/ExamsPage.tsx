import { useEffect, useRef, useState } from 'react';
import { AdmissionProofModal } from '../components/AdmissionProofModal';
import { AcademicExamArtwork, AdmissionArtwork } from '../components/Artwork';
import { UNIVERSAL_ACADEMIC_DATA } from '../data/universalData';
import {
  persistAddAdmissionRecord,
  persistAdmissionNextDate,
  persistAttachAdmissionProof,
  persistCollegeExam,
  persistDeleteAdmissionRecord,
  persistDeleteCollegeExam,
  persistRemoveAdmissionProof,
} from '../services/studyWorldStore';
import type {
  AdmissionExamScore,
  AdmissionTrackId,
  CollegeExamRecord,
  ExamsViewMode,
  StudentWorkspaceData,
} from '../types/studyWorld';
import {
  type PreparedProofFile,
  formatProofSize,
  prepareAdmissionProofFile,
} from '../utils/admissionProof';
import {
  buildSmoothLinePath,
  clampDecimalMark,
  computeRemainingDays,
  formatFullAdmissionDate,
  formatScore,
  formatShortAdmissionDate,
  getAdmissionTrackViewModel,
  getTodayISO,
  sanitizeText,
} from '../utils/calculations';

function CollegeSyllabusPicker({
  selectedIds,
  onToggle,
}: {
  selectedIds: string[];
  onToggle: (chapterId: string, checked: boolean) => void;
}) {
  const selectedSet = new Set(selectedIds);
  return (
    <div className="mt-2 rounded-2xl bg-white border border-amber-200/80 p-4 flex flex-col gap-3 max-h-[340px] overflow-y-auto">
      <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-m3-outline/70">
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-800">
          Select Chapters for This Exam Syllabus
        </span>
        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 tabular-nums">
          {selectedSet.size} chapter{selectedSet.size === 1 ? '' : 's'} selected
        </span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {UNIVERSAL_ACADEMIC_DATA.subjects.map((sub) => {
          const pickedCount = sub.chapters.filter((c) => selectedSet.has(c.chapterId)).length;
          return (
            <details
              key={sub.subjectId}
              className="rounded-xl border border-m3-outline/80 bg-slate-50/60 overflow-hidden"
            >
              <summary className="px-3 py-2 cursor-pointer flex items-center justify-between text-xs font-bold text-m3-onSurface select-none">
                <span className="inline-flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: sub.accentColor }}
                  />
                  <span>{sub.name}</span>
                </span>
                <span className="text-[10px] font-semibold text-m3-onSurfaceVariant tabular-nums">
                  {pickedCount}/{sub.chapters.length}
                </span>
              </summary>
              <div className="px-3 pb-2.5 pt-1 flex flex-col gap-1.5 border-t border-m3-outline/50 bg-white max-h-44 overflow-y-auto">
                {sub.chapters.map((ch) => (
                  <label
                    key={ch.chapterId}
                    className="flex items-start gap-2 text-[11px] font-medium text-m3-onSurface cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedSet.has(ch.chapterId)}
                      onChange={(e) => onToggle(ch.chapterId, e.target.checked)}
                      className="mt-0.5 w-3.5 h-3.5 accent-amber-700 cursor-pointer shrink-0"
                    />
                    <span>
                      <strong className="text-m3-onSurfaceVariant">{ch.label}:</strong> {ch.title}
                    </span>
                  </label>
                ))}
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}

export function ExamsPage({
  workspace,
  onUpdateWorkspace,
  onSyncPublicProfile,
  initialView = 'overview',
  navToken = 0,
}: {
  workspace: StudentWorkspaceData;
  onUpdateWorkspace: React.Dispatch<React.SetStateAction<StudentWorkspaceData | null>>;
  onSyncPublicProfile?: (nextWorkspace?: StudentWorkspaceData) => Promise<boolean>;
  initialView?: ExamsViewMode;
  navToken?: number;
}) {
  const [activeView, setActiveView] = useState<ExamsViewMode>(initialView);
  const [isAddingCollegeExam, setIsAddingCollegeExam] = useState(false);
  const [collegeExamName, setCollegeExamName] = useState('');
  const [collegeExamDate, setCollegeExamDate] = useState(getTodayISO());
  const [draftChapterIds, setDraftChapterIds] = useState<string[]>([]);
  const [editingSyllabusExamId, setEditingSyllabusExamId] = useState<string | null>(null);
  const [editingExamName, setEditingExamName] = useState('');
  const [editingExamDate, setEditingExamDate] = useState(getTodayISO());
  const [editingSyllabusDraft, setEditingSyllabusDraft] = useState<string[]>([]);

  const [isEditingDate, setIsEditingDate] = useState(false);
  const [admDateDraft, setAdmDateDraft] = useState(getTodayISO());
  const [isRecordingMark, setIsRecordingMark] = useState(false);
  const [admRecordDate, setAdmRecordDate] = useState(getTodayISO());
  const [admRecordMarks, setAdmRecordMarks] = useState('');
  const [admDraftProof, setAdmDraftProof] = useState<PreparedProofFile | null>(null);
  const [preparingProof, setPreparingProof] = useState(false);
  const [savingRecord, setSavingRecord] = useState(false);
  const [attachingRecordId, setAttachingRecordId] = useState<string | null>(null);
  const [viewerRecord, setViewerRecord] = useState<AdmissionExamScore | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const draftProofInputRef = useRef<HTMLInputElement | null>(null);
  const attachProofInputRef = useRef<HTMLInputElement | null>(null);
  const pendingAttachRecordRef = useRef<AdmissionExamScore | null>(null);
  const workspaceRef = useRef(workspace);

  useEffect(() => {
    workspaceRef.current = workspace;
  }, [workspace]);

  const commitWorkspaceUpdate = (
    updater: (prev: StudentWorkspaceData) => StudentWorkspaceData
  ): StudentWorkspaceData => {
    const next = updater(workspaceRef.current);
    workspaceRef.current = next;
    onUpdateWorkspace(next);
    return next;
  };

  const flushPublicProfile = (nextWorkspace: StudentWorkspaceData) => {
    if (onSyncPublicProfile && nextWorkspace.handle) {
      void onSyncPublicProfile(nextWorkspace);
    }
  };

  const sortedSchedule = [...workspace.exams.collegeSchedule].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const nearestCollege = sortedCollegeExam(sortedSchedule);
  const collegeDaysLeft = nearestCollege ? computeRemainingDays(nearestCollege.date) : null;
  const collegeTheme = UNIVERSAL_ACADEMIC_DATA.examThemes.college;
  const hsc = UNIVERSAL_ACADEMIC_DATA.hscBoardExam;
  const hscDaysLeft = computeRemainingDays(hsc.targetDate) ?? 0;

  function sortedCollegeExam(list: CollegeExamRecord[]): CollegeExamRecord | null {
    return list[0] || null;
  }

  const closeToOverview = () => {
    setActiveView('overview');
    setIsAddingCollegeExam(false);
    setEditingSyllabusExamId(null);
    setIsEditingDate(false);
    setIsRecordingMark(false);
    setFeedback(null);
    setErrorMsg(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openTrack = (trackId: AdmissionTrackId) => {
    const tr = workspace.exams[trackId];
    setActiveView(trackId);
    setIsEditingDate(false);
    setIsRecordingMark(false);
    setAdmDateDraft(tr.nextExamDate || getTodayISO());
    setAdmRecordDate(getTodayISO());
    setAdmRecordMarks('');
    setAdmDraftProof(null);
    setViewerRecord(null);
    setFeedback(null);
    setErrorMsg(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    setActiveView(initialView);
    setIsAddingCollegeExam(false);
    setEditingSyllabusExamId(null);
    setIsEditingDate(false);
    setIsRecordingMark(false);
    setAdmRecordDate(getTodayISO());
    setAdmRecordMarks('');
    setAdmDraftProof(null);
    setViewerRecord(null);
    setFeedback(null);
    setErrorMsg(null);
    if (initialView === 'medical' || initialView === 'dhaka-university') {
      setAdmDateDraft(workspace.exams[initialView].nextExamDate || getTodayISO());
    }
    // Intentionally react strictly to explicit navigation changes so edits never bounce the user back.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialView, navToken]);

  const handleAddCollegeExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const name = sanitizeText(collegeExamName, 120);
    if (!name || !collegeExamDate) return;

    const newExam: CollegeExamRecord = {
      examId: `college-${Date.now()}`,
      name,
      date: collegeExamDate,
      syllabusChapterIds: draftChapterIds.slice(0, 200),
    };

    const nextWorkspace = commitWorkspaceUpdate((prev) => ({
      ...prev,
      exams: {
        ...prev.exams,
        collegeSchedule: [...prev.exams.collegeSchedule, newExam],
      },
    }));

    setCollegeExamName('');
    setDraftChapterIds([]);
    setIsAddingCollegeExam(false);

    try {
      await persistCollegeExam(workspace.userId, newExam, true);
      flushPublicProfile(nextWorkspace);
    } catch (err) {
      console.error(err);
      setErrorMsg('Could not save college exam. Please retry.');
    }
  };

  const startEditingCollegeExam = (exam: CollegeExamRecord) => {
    setEditingSyllabusExamId(exam.examId);
    setEditingExamName(exam.name);
    setEditingExamDate(exam.date);
    setEditingSyllabusDraft([...exam.syllabusChapterIds]);
    setIsAddingCollegeExam(false);
    setErrorMsg(null);
  };

  const handleSaveEditedCollegeExam = async (exam: CollegeExamRecord, e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanName = sanitizeText(editingExamName, 120);
    if (!cleanName || !editingExamDate) return;

    const updated: CollegeExamRecord = {
      ...exam,
      name: cleanName,
      date: editingExamDate,
      syllabusChapterIds: editingSyllabusDraft.slice(0, 200),
    };

    const nextWorkspace = commitWorkspaceUpdate((prev) => ({
      ...prev,
      exams: {
        ...prev.exams,
        collegeSchedule: prev.exams.collegeSchedule.map((ex) =>
          ex.examId === exam.examId ? updated : ex
        ),
      },
    }));
    setEditingSyllabusExamId(null);

    try {
      await persistCollegeExam(workspace.userId, updated, false);
      flushPublicProfile(nextWorkspace);
    } catch (err) {
      console.error(err);
      setErrorMsg('Could not save college exam changes. Please retry.');
    }
  };

  const handleDeleteCollegeExam = async (examId: string) => {
    setErrorMsg(null);
    const nextWorkspace = commitWorkspaceUpdate((prev) => ({
      ...prev,
      exams: {
        ...prev.exams,
        collegeSchedule: prev.exams.collegeSchedule.filter((ex) => ex.examId !== examId),
      },
    }));
    try {
      await persistDeleteCollegeExam(workspace.userId, examId);
      flushPublicProfile(nextWorkspace);
    } catch (err) {
      console.error(err);
      setErrorMsg('Could not delete exam. Please retry.');
    }
  };

  const handleSaveAdmissionDate = async (trackId: AdmissionTrackId, e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!admDateDraft) return;
    const maxMarks = workspace.exams[trackId].maxMarks;

    const nextWorkspace = commitWorkspaceUpdate((prev) => ({
      ...prev,
      exams: {
        ...prev.exams,
        [trackId]: { ...prev.exams[trackId], nextExamDate: admDateDraft },
      },
    }));
    setIsEditingDate(false);
    setFeedback(`Updated next mock exam date to ${formatFullAdmissionDate(admDateDraft)}.`);

    try {
      await persistAdmissionNextDate(workspace.userId, trackId, admDateDraft, maxMarks);
      flushPublicProfile(nextWorkspace);
    } catch (err) {
      console.error(err);
      setErrorMsg('Could not update mock exam date.');
    }
  };

  const handleSelectDraftProof = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setPreparingProof(true);
    try {
      const prepared = await prepareAdmissionProofFile(file);
      setAdmDraftProof(prepared);
    } catch (err) {
      setAdmDraftProof(null);
      setErrorMsg(err instanceof Error ? err.message : 'Could not attach proof file.');
    } finally {
      setPreparingProof(false);
    }
  };

  const handleAddAdmissionScore = async (trackId: AdmissionTrackId, e: React.FormEvent) => {
    e.preventDefault();
    if (savingRecord || preparingProof) return;
    setErrorMsg(null);
    const parsed = parseFloat(admRecordMarks);
    if (!admRecordDate || !Number.isFinite(parsed)) return;
    const maxMarks =
      workspace.exams[trackId].maxMarks || (trackId === 'dhaka-university' ? 60 : 100);
    const clamped = clampDecimalMark(parsed, maxMarks);
    const formattedScore = formatScore(clamped);
    const proofToSave = admDraftProof;

    const record: AdmissionExamScore = {
      recordId: `${trackId}-${Date.now()}`,
      trackId,
      date: admRecordDate,
      marks: clamped,
      hasProof: Boolean(proofToSave),
      proofName: proofToSave ? proofToSave.fileName : null,
      proofMimeType: proofToSave ? proofToSave.mimeType : null,
      proofSizeBytes: proofToSave ? proofToSave.sizeBytes : null,
    };

    setSavingRecord(true);
    const nextWorkspace = commitWorkspaceUpdate((prev) => ({
      ...prev,
      exams: {
        ...prev.exams,
        [trackId]: {
          ...prev.exams[trackId],
          records: [...prev.exams[trackId].records, record],
        },
      },
    }));
    setIsRecordingMark(false);
    setAdmRecordMarks('');
    setAdmDraftProof(null);
    setFeedback(
      proofToSave
        ? `Recorded ${formattedScore}/${maxMarks} with proof (${proofToSave.fileName}) for ${formatFullAdmissionDate(admRecordDate)}.`
        : `Recorded ${formattedScore}/${maxMarks} for ${formatFullAdmissionDate(admRecordDate)}.`
    );

    try {
      await persistAddAdmissionRecord(
        workspace.userId,
        record,
        proofToSave,
        Boolean(workspace.handle)
      );
      flushPublicProfile(nextWorkspace);
    } catch (err) {
      console.error(err);
      setErrorMsg('Could not record mock exam score.');
    } finally {
      setSavingRecord(false);
    }
  };

  const handleAttachProofToExisting = async (record: AdmissionExamScore, file: File) => {
    setErrorMsg(null);
    setAttachingRecordId(record.recordId);
    try {
      const prepared = await prepareAdmissionProofFile(file);
      await persistAttachAdmissionProof(
        workspace.userId,
        record,
        prepared,
        Boolean(workspace.handle)
      );
      const updatedRecord: AdmissionExamScore = {
        ...record,
        hasProof: true,
        proofName: prepared.fileName,
        proofMimeType: prepared.mimeType,
        proofSizeBytes: prepared.sizeBytes,
      };
      const nextWorkspace = commitWorkspaceUpdate((prev) => ({
        ...prev,
        exams: {
          ...prev.exams,
          [record.trackId]: {
            ...prev.exams[record.trackId],
            records: prev.exams[record.trackId].records.map((r) =>
              r.recordId === record.recordId ? updatedRecord : r
            ),
          },
        },
      }));
      flushPublicProfile(nextWorkspace);
      if (viewerRecord?.recordId === record.recordId) {
        setViewerRecord(updatedRecord);
      }
      setFeedback(`Attached proof (${prepared.fileName}) for ${formatFullAdmissionDate(record.date)}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not attach proof file.';
      setErrorMsg(msg);
      throw err;
    } finally {
      setAttachingRecordId(null);
    }
  };

  const handleRemoveProofFromRecord = async (record: AdmissionExamScore) => {
    setErrorMsg(null);
    await persistRemoveAdmissionProof(workspace.userId, record.recordId);
    const updatedRecord: AdmissionExamScore = {
      ...record,
      hasProof: false,
      proofName: null,
      proofMimeType: null,
      proofSizeBytes: null,
    };
    const nextWorkspace = commitWorkspaceUpdate((prev) => ({
      ...prev,
      exams: {
        ...prev.exams,
        [record.trackId]: {
          ...prev.exams[record.trackId],
          records: prev.exams[record.trackId].records.map((r) =>
            r.recordId === record.recordId ? updatedRecord : r
          ),
        },
      },
    }));
    flushPublicProfile(nextWorkspace);
    setFeedback(`Removed proof for ${formatFullAdmissionDate(record.date)}.`);
  };

  const handleDeleteAdmissionRecord = async (record: AdmissionExamScore) => {
    setErrorMsg(null);
    const nextWorkspace = commitWorkspaceUpdate((prev) => ({
      ...prev,
      exams: {
        ...prev.exams,
        [record.trackId]: {
          ...prev.exams[record.trackId],
          records: prev.exams[record.trackId].records.filter(
            (r) => r.recordId !== record.recordId
          ),
        },
      },
    }));
    try {
      await persistDeleteAdmissionRecord(workspace.userId, record.recordId);
      flushPublicProfile(nextWorkspace);
      setFeedback(`Deleted mock exam record from ${formatFullAdmissionDate(record.date)}.`);
    } catch (err) {
      console.error(err);
      setErrorMsg('Could not delete exam record.');
    }
  };

  // --- OVERVIEW VIEW ---
  if (activeView === 'overview') {
    const admissionTracks = [
      getAdmissionTrackViewModel(workspace, 'medical'),
      getAdmissionTrackViewModel(workspace, 'dhaka-university'),
    ];

    return (
      <div id="page-exams" className="flex-1 flex flex-col gap-6 pb-8" aria-label="Exams">
        <div className="flex flex-col gap-7">
          <div className="animate-m3-enter flex items-baseline justify-between flex-wrap gap-3 px-0.5">
            <div>
              <h2 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-m3-onSurface">
                Exams
              </h2>
              <p className="text-xs sm:text-sm font-medium text-m3-onSurfaceVariant mt-0.5">
                Academic examination schedules, countdowns, and admission mock exam tracking
              </p>
            </div>
          </div>

          <section aria-label="Academic Exams" className="flex flex-col gap-3.5">
            <div className="flex items-baseline justify-between flex-wrap gap-2 px-0.5">
              <div className="flex items-center gap-2">
                <span className="material-symbols-rounded text-[19px] text-amber-700" aria-hidden="true">
                  calendar_clock
                </span>
                <h3 className="text-base sm:text-[17px] font-extrabold tracking-tight text-m3-onSurface">
                  Academic Exams
                </h3>
              </div>
              <span className="text-xs font-medium text-m3-onSurfaceVariant">
                Examination schedules &amp; countdowns
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* College Exams */}
              <article
                style={{
                  animationDelay: '20ms',
                  background: collegeTheme.surfaceTint,
                  borderColor: collegeTheme.accentSoftBorder,
                }}
                className="adm-card animate-m3-enter group relative overflow-hidden rounded-[22px] border text-left p-4 sm:p-8 flex flex-col justify-between gap-5 sm:gap-7 min-h-0 sm:min-h-[304px] shadow-surface"
              >
                <span
                  className="absolute left-0 top-6 bottom-6 w-1.5 rounded-r-full"
                  style={{ backgroundColor: collegeTheme.accent }}
                  aria-hidden="true"
                />
                <div className="adm-card-art pointer-events-none absolute -right-4 -top-2 w-[160px] sm:w-[255px] h-[126px] sm:h-[170px] opacity-80 sm:opacity-95">
                  <AcademicExamArtwork examId="college-exams" accentColor={collegeTheme.accent} />
                </div>
                <div className="relative z-10">
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-[0.14em] border"
                    style={{
                      backgroundColor: collegeTheme.accentSoft,
                      color: collegeTheme.accent,
                      borderColor: collegeTheme.accentSoftBorder,
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: collegeTheme.accent }}
                    />
                    {collegeTheme.title}
                  </span>
                  <h4 className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-m3-onSurface leading-tight mt-3">
                    {nearestCollege ? nearestCollege.name : 'No exams scheduled'}
                  </h4>
                </div>
                <div className="relative z-10 flex items-baseline gap-2.5 pt-1">
                  {collegeDaysLeft !== null ? (
                    <>
                      <span
                        className="fluid-countdown sm:text-[60px] font-extrabold tracking-tight tabular-nums leading-none"
                        style={{ color: collegeTheme.accent }}
                      >
                        {collegeDaysLeft}
                      </span>
                      <span className="text-xs sm:text-sm font-bold uppercase tracking-[0.18em] text-m3-onSurfaceVariant">
                        {collegeDaysLeft === 1 ? 'Day Remaining' : 'Days Remaining'}
                      </span>
                    </>
                  ) : (
                    <span className="text-sm font-semibold text-m3-onSurfaceVariant">
                      Add your personal college exam schedule to start tracking countdowns.
                    </span>
                  )}
                </div>
                <div
                  className="relative z-10 pt-4 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  style={{ borderColor: collegeTheme.accentSoftBorder }}
                >
                  <div className="flex items-center gap-2 text-xs sm:text-sm">
                    <span
                      className="material-symbols-rounded text-[18px]"
                      style={{ color: collegeTheme.accent }}
                      aria-hidden="true"
                    >
                      event
                    </span>
                    <span className="font-medium text-m3-onSurfaceVariant">Date:</span>
                    <span className="font-bold text-m3-onSurface">
                      {nearestCollege ? formatFullAdmissionDate(nearestCollege.date) : 'Not scheduled'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveView('college');
                      setIsAddingCollegeExam(false);
                      setEditingSyllabusExamId(null);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`cta-press inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-0 rounded-xl text-xs font-bold text-white ${collegeTheme.buttonBg} shadow-sm transition-colors cursor-pointer whitespace-nowrap`}
                  >
                    <span>{nearestCollege ? 'Manage Schedule' : 'Add Exam Schedule'}</span>
                    <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
                      arrow_forward
                    </span>
                  </button>
                </div>
              </article>

              {/* Universal Read-Only HSC Board Exam */}
              <article
                style={{
                  animationDelay: '80ms',
                  background: hsc.theme.surfaceTint,
                  borderColor: hsc.theme.accentSoftBorder,
                }}
                className="adm-card animate-m3-enter group relative overflow-hidden rounded-[22px] border text-left p-4 sm:p-8 flex flex-col justify-between gap-5 sm:gap-7 min-h-0 sm:min-h-[304px] shadow-surface"
              >
                <span
                  className="absolute left-0 top-6 bottom-6 w-1.5 rounded-r-full"
                  style={{ backgroundColor: hsc.theme.accent }}
                  aria-hidden="true"
                />
                <div className="adm-card-art pointer-events-none absolute -right-4 -top-2 w-[160px] sm:w-[255px] h-[126px] sm:h-[170px] opacity-80 sm:opacity-95">
                  <AcademicExamArtwork examId="hsc-board-exam" accentColor={hsc.theme.accent} />
                </div>
                <div className="relative z-10">
                  <span
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-[0.14em] border"
                    style={{
                      backgroundColor: hsc.theme.accentSoft,
                      color: hsc.theme.accent,
                      borderColor: hsc.theme.accentSoftBorder,
                    }}
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ backgroundColor: hsc.theme.accent }}
                    />
                    Universal · {hsc.dateStatus}
                  </span>
                  <h4 className="text-2xl sm:text-[28px] font-extrabold tracking-tight text-m3-onSurface leading-tight mt-3">
                    {hsc.title}
                  </h4>
                </div>
                <div className="relative z-10 flex items-baseline gap-2.5 pt-1">
                  <span
                    className="fluid-countdown sm:text-[60px] font-extrabold tracking-tight tabular-nums leading-none"
                    style={{ color: hsc.theme.accent }}
                  >
                    {hscDaysLeft.toLocaleString()}
                  </span>
                  <span className="text-xs sm:text-sm font-bold uppercase tracking-[0.18em] text-m3-onSurfaceVariant">
                    {hscDaysLeft === 1 ? 'Day Remaining' : 'Days Remaining'}
                  </span>
                </div>
                <div
                  className="relative z-10 pt-4 border-t flex items-center justify-between flex-wrap gap-3"
                  style={{ borderColor: hsc.theme.accentSoftBorder }}
                >
                  <div className="flex items-center gap-2 text-xs sm:text-sm">
                    <span
                      className="material-symbols-rounded text-[18px]"
                      style={{ color: hsc.theme.accent }}
                      aria-hidden="true"
                    >
                      flag
                    </span>
                    <span className="font-medium text-m3-onSurfaceVariant">Target date:</span>
                    <span className="font-bold text-m3-onSurface">
                      {formatFullAdmissionDate(hsc.targetDate)}
                    </span>
                  </div>
                  <span
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border"
                    style={{
                      backgroundColor: hsc.theme.accentSoft,
                      color: hsc.theme.accent,
                      borderColor: hsc.theme.accentSoftBorder,
                    }}
                  >
                    <span className="material-symbols-rounded text-[14px]" aria-hidden="true">
                      lock
                    </span>
                    Read-only
                  </span>
                </div>
              </article>
            </div>
          </section>

          <section aria-label="Admission Exams" className="flex flex-col gap-3.5">
            <div className="flex items-baseline justify-between flex-wrap gap-2 px-0.5">
              <div className="flex items-center gap-2">
                <span className="material-symbols-rounded text-[19px] text-m3-primary" aria-hidden="true">
                  school
                </span>
                <h3 className="text-base sm:text-[17px] font-extrabold tracking-tight text-m3-onSurface">
                  Admission Exams
                </h3>
              </div>
              <span className="text-xs font-medium text-m3-onSurfaceVariant">
                Mock exam schedules &amp; performance tracking
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {admissionTracks.map((track, idx) => (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => openTrack(track.id)}
                  style={{
                    animationDelay: `${idx * 70}ms`,
                    background: track.theme.surfaceTint,
                    borderColor: track.theme.accentSoftBorder,
                  }}
                  className="adm-card cta-press animate-m3-enter group relative overflow-hidden rounded-[22px] border text-left p-4 sm:p-8 flex flex-col justify-between gap-5 sm:gap-8 min-h-0 sm:min-h-[320px] shadow-surface cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary"
                >
                  <span
                    className="absolute left-0 top-6 bottom-6 w-1.5 rounded-r-full"
                    style={{ backgroundColor: track.theme.accent }}
                    aria-hidden="true"
                  />
                  <div className="adm-card-art pointer-events-none absolute -right-4 -top-2 w-[165px] sm:w-[270px] h-[130px] sm:h-[175px] opacity-80 sm:opacity-95">
                    <AdmissionArtwork
                      trackId={track.id}
                      primaryColor={track.theme.accent}
                      secondaryColor={track.theme.accentDark}
                    />
                  </div>
                  <div className="relative z-10 flex items-start justify-between gap-4 w-full">
                    <div>
                      <span
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-[0.14em] border"
                        style={{
                          backgroundColor: track.theme.accentSoft,
                          color: track.theme.accent,
                          borderColor: track.theme.accentSoftBorder,
                        }}
                      >
                        <span
                          className="w-1.5 h-1.5 rounded-full"
                          style={{ backgroundColor: track.theme.accent }}
                        />
                        {track.subtitle}
                      </span>
                      <h3 className="text-3xl sm:text-[34px] font-extrabold tracking-tight text-m3-onSurface leading-tight mt-3">
                        {track.name}
                      </h3>
                    </div>
                    <span
                      className="adm-card-arrow w-10 h-10 rounded-full bg-white/90 border border-m3-outline flex items-center justify-center shrink-0 shadow-sm"
                      style={{ color: track.theme.accent }}
                      aria-hidden="true"
                    >
                      <span className="material-symbols-rounded text-[20px]">arrow_forward</span>
                    </span>
                  </div>
                  <div className="relative z-10 flex items-end justify-between gap-6 pt-2 w-full">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-m3-onSurfaceVariant mb-1.5">
                        Latest exam marks
                      </p>
                      {track.latestMarks !== null ? (
                        <p
                          className="fluid-kpi sm:text-[48px] font-extrabold tracking-tight tabular-nums leading-none"
                          style={{ color: track.theme.accent }}
                        >
                          {formatScore(track.latestMarks)}
                          <span className="text-xl sm:text-2xl font-bold text-m3-onSurfaceVariant/70">
                            /{track.maxMarks}
                          </span>
                        </p>
                      ) : (
                        <p className="text-xl font-bold text-m3-onSurfaceVariant/70">No scores yet</p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-m3-onSurfaceVariant mb-1.5">
                        All-time average
                      </p>
                      <p className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-m3-onSurface tabular-nums leading-none">
                        {track.averageFormatted}
                        {track.averageMarks !== null && (
                          <span className="text-sm font-semibold text-m3-onSurfaceVariant/75">
                            /{track.maxMarks}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div
                    className="relative z-10 pt-4 border-t flex items-center justify-between gap-3 w-full"
                    style={{ borderColor: track.theme.accentSoftBorder }}
                  >
                    <div className="flex items-center gap-2 text-xs sm:text-sm">
                      <span
                        className="material-symbols-rounded text-[18px]"
                        style={{ color: track.theme.accent }}
                        aria-hidden="true"
                      >
                        event
                      </span>
                      <span className="font-medium text-m3-onSurfaceVariant">Next mock exam:</span>
                      <span className="font-bold text-m3-onSurface">
                        {track.nextExamDate ? formatFullAdmissionDate(track.nextExamDate) : 'Not scheduled'}
                      </span>
                    </div>
                    <span
                      className="hidden sm:inline-flex items-center gap-1 text-xs font-bold tracking-tight"
                      style={{ color: track.theme.accent }}
                    >
                      Open
                      <span className="material-symbols-rounded text-[15px] adm-card-arrow" aria-hidden="true">
                        chevron_right
                      </span>
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        </div>
      </div>
    );
  }

  // --- COLLEGE EXAMS DETAIL VIEW ---
  if (activeView === 'college') {
    return (
      <div id="page-exams" className="flex-1 flex flex-col gap-5 pb-8" aria-label="College Exams Schedule">
        <div className="animate-m3-enter flex items-center justify-between flex-wrap gap-3">
          <button
            type="button"
            onClick={closeToOverview}
            className="cta-press inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] sm:min-h-0 rounded-full bg-m3-surface border border-m3-outline text-xs sm:text-sm font-semibold text-m3-onSurface hover:bg-m3-surfaceHover shadow-sm transition-colors cursor-pointer"
          >
            <span className="material-symbols-rounded text-[18px]" aria-hidden="true">
              arrow_back
            </span>
            <span>All Exams</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setIsAddingCollegeExam((v) => !v);
              setEditingSyllabusExamId(null);
              setDraftChapterIds([]);
            }}
            className="cta-press inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] sm:min-h-0 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs sm:text-sm font-bold shadow-sm cursor-pointer"
          >
            <span className="material-symbols-rounded text-[17px]" aria-hidden="true">
              {isAddingCollegeExam ? 'close' : 'add'}
            </span>
            <span>{isAddingCollegeExam ? 'Cancel' : 'Add College Exam'}</span>
          </button>
        </div>

        <section className="animate-m3-enter adm-hero-college rounded-command text-white shadow-command border border-white/10 px-6 py-6 sm:px-8 sm:py-7 relative overflow-hidden">
          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex flex-col gap-2">
              <span className="self-start inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-[0.16em] border bg-amber-400/15 border-amber-400/30 text-amber-200">
                College Exams
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white mt-1">
                {nearestCollege ? nearestCollege.name : 'No Upcoming College Exam'}
              </h2>
              <p className="text-sm font-medium text-slate-300">
                {nearestCollege
                  ? `${formatFullAdmissionDate(nearestCollege.date)} · ${nearestCollege.syllabusChapterIds.length} syllabus chapters linked to Home`
                  : 'Add a personal exam below'}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-end md:items-center gap-4 border-t md:border-t-0 border-white/10 pt-4 md:pt-0">
              {collegeDaysLeft !== null && (
                <div className="flex items-baseline gap-2.5">
                  <span className="text-5xl sm:text-[62px] font-extrabold tracking-tight text-amber-300 leading-none tabular-nums">
                    {collegeDaysLeft}
                  </span>
                  <span className="text-xs sm:text-sm font-bold uppercase tracking-[0.18em] text-slate-300">
                    {collegeDaysLeft === 1 ? 'Day' : 'Days'} Left
                  </span>
                </div>
              )}
              {nearestCollege && (
                <button
                  type="button"
                  onClick={() => startEditingCollegeExam(nearestCollege)}
                  className="cta-press self-start sm:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-0 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white transition cursor-pointer"
                >
                  <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
                    edit_calendar
                  </span>
                  <span>Edit Exam</span>
                </button>
              )}
            </div>
          </div>
        </section>

        {errorMsg && (
          <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-semibold text-rose-700">
            {errorMsg}
          </div>
        )}

        {isAddingCollegeExam && (
          <form
            onSubmit={(e) => void handleAddCollegeExam(e)}
            className="bg-amber-50/60 border border-amber-200 rounded-command p-5 flex flex-col gap-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-end gap-4">
              <label className="flex flex-col gap-1 flex-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-m3-onSurfaceVariant">
                  Exam Name
                </span>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={collegeExamName}
                  onChange={(e) => setCollegeExamName(e.target.value)}
                  placeholder="e.g. Half-Yearly Examination"
                  className="rounded-xl bg-white border border-m3-outline px-3.5 py-2 min-h-[44px] sm:min-h-0 text-sm font-semibold text-m3-onSurface"
                />
              </label>
              <label className="flex flex-col gap-1 sm:w-48">
                <span className="text-[11px] font-bold uppercase tracking-wider text-m3-onSurfaceVariant">
                  Exam Date
                </span>
                <input
                  type="date"
                  required
                  value={collegeExamDate}
                  onChange={(e) => setCollegeExamDate(e.target.value)}
                  className="rounded-xl bg-white border border-m3-outline px-3.5 py-2 min-h-[44px] sm:min-h-0 text-sm font-semibold text-m3-onSurface"
                />
              </label>
            </div>
            <CollegeSyllabusPicker
              selectedIds={draftChapterIds}
              onToggle={(chId, checked) =>
                setDraftChapterIds((prev) =>
                  checked ? Array.from(new Set([...prev, chId])) : prev.filter((id) => id !== chId)
                )
              }
            />
            <div className="flex justify-end">
              <button
                type="submit"
                className="cta-press px-5 py-2 min-h-[44px] sm:min-h-0 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-sm font-bold cursor-pointer"
              >
                Save Exam &amp; Syllabus
              </button>
            </div>
          </form>
        )}

        <section className="animate-m3-enter bg-m3-surface rounded-command border border-m3-outline shadow-surface overflow-hidden">
          <div className="px-6 py-4 sm:px-7 border-b border-m3-outline/80 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-m3-onSurface">
                Examination Schedule
              </h3>
              <p className="text-xs font-medium text-m3-onSurfaceVariant mt-0.5">
                Personal chronological list — the nearest exam powers Home&apos;s College Syllabus bar
              </p>
            </div>
            <span className="text-xs font-bold text-m3-onSurfaceVariant tabular-nums">
              {sortedSchedule.length} scheduled
            </span>
          </div>

          {sortedSchedule.length > 0 ? (
            <div className="divide-y divide-m3-outline/75">
              {sortedSchedule.map((exam, index) => {
                const daysLeft = computeRemainingDays(exam.date);
                const isNearest = index === 0;
                const isEditingThis = editingSyllabusExamId === exam.examId;
                return (
                  <div
                    key={exam.examId}
                    className={isNearest ? 'bg-amber-50/45' : 'hover:bg-m3-surfaceHover transition-colors'}
                  >
                    <div className="px-6 py-5 sm:px-7 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-start gap-3.5">
                        <span
                          className={`w-2.5 h-2.5 rounded-full mt-2 shrink-0 ${
                            isNearest ? 'bg-amber-600 ring-4 ring-amber-100' : 'bg-slate-300'
                          }`}
                        />
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-base sm:text-[17px] font-bold tracking-tight text-m3-onSurface">
                              {exam.name}
                            </h4>
                            {isNearest && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-[0.12em] text-amber-800 bg-amber-100/90">
                                Next Exam
                              </span>
                            )}
                          </div>
                          <p className="text-xs sm:text-sm font-medium text-m3-onSurfaceVariant mt-1 inline-flex items-center gap-1.5">
                            <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                              event
                            </span>
                            {formatFullAdmissionDate(exam.date)}
                          </p>
                        </div>
                      </div>
                      <div className="pl-6 sm:pl-0 flex items-center gap-2.5 sm:gap-3 flex-wrap shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditingThis) {
                              setEditingSyllabusExamId(null);
                            } else {
                              startEditingCollegeExam(exam);
                            }
                          }}
                          className={`inline-flex items-center gap-1 px-3 py-1.5 min-h-[38px] sm:min-h-0 rounded-xl border text-xs font-bold transition cursor-pointer ${
                            isEditingThis
                              ? 'bg-amber-700 border-amber-700 text-white'
                              : 'bg-white border-amber-200 text-amber-800 hover:bg-amber-50'
                          }`}
                          aria-label={`Edit ${exam.name}, date, and syllabus`}
                        >
                          <span className="material-symbols-rounded text-[14px]" aria-hidden="true">
                            edit
                          </span>
                          <span>Edit ({exam.syllabusChapterIds.length} ch.)</span>
                        </button>
                        <div className="flex items-baseline gap-1.5 tabular-nums">
                          <span
                            className={`text-2xl sm:text-[28px] font-extrabold tracking-tight leading-none ${
                              isNearest ? 'text-amber-700' : 'text-m3-onSurface'
                            }`}
                          >
                            {daysLeft}
                          </span>
                          <span className="text-xs font-semibold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                            {daysLeft === 1 ? 'Day Left' : 'Days Left'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteCollegeExam(exam.examId)}
                          className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg cursor-pointer"
                          title="Remove exam"
                          aria-label={`Remove ${exam.name}`}
                        >
                          <span className="material-symbols-rounded text-[18px]" aria-hidden="true">
                            delete
                          </span>
                        </button>
                      </div>
                    </div>

                    {isEditingThis && (
                      <form
                        onSubmit={(e) => void handleSaveEditedCollegeExam(exam, e)}
                        className="px-6 pb-5 sm:px-7 border-t border-amber-200/70 pt-4 bg-amber-50/35 flex flex-col gap-4"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-end gap-4">
                          <label className="flex flex-col gap-1 flex-1">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-m3-onSurfaceVariant">
                              Exam Name
                            </span>
                            <input
                              type="text"
                              required
                              maxLength={120}
                              value={editingExamName}
                              onChange={(e) => setEditingExamName(e.target.value)}
                              className="rounded-xl bg-white border border-m3-outline px-3.5 py-2 min-h-[44px] sm:min-h-0 text-sm font-semibold text-m3-onSurface"
                            />
                          </label>
                          <label className="flex flex-col gap-1 sm:w-48">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-m3-onSurfaceVariant">
                              Exam Date
                            </span>
                            <input
                              type="date"
                              required
                              value={editingExamDate}
                              onChange={(e) => setEditingExamDate(e.target.value)}
                              className="rounded-xl bg-white border border-m3-outline px-3.5 py-2 min-h-[44px] sm:min-h-0 text-sm font-semibold text-m3-onSurface"
                            />
                          </label>
                        </div>
                        <CollegeSyllabusPicker
                          selectedIds={editingSyllabusDraft}
                          onToggle={(chId, checked) =>
                            setEditingSyllabusDraft((prev) =>
                              checked
                                ? Array.from(new Set([...prev, chId]))
                                : prev.filter((id) => id !== chId)
                            )
                          }
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingSyllabusExamId(null)}
                            className="px-3.5 py-1.5 min-h-[40px] sm:min-h-0 rounded-xl border border-m3-outline bg-white text-xs font-bold text-m3-onSurfaceVariant cursor-pointer"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            className="cta-press px-4 py-1.5 min-h-[40px] sm:min-h-0 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold cursor-pointer"
                          >
                            Save Changes
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="px-6 py-12 text-center">
              <span className="material-symbols-rounded text-[34px] text-slate-300" aria-hidden="true">
                event_busy
              </span>
              <p className="text-sm font-bold text-m3-onSurface mt-2">No college exams added yet</p>
              <p className="text-xs text-m3-onSurfaceVariant mt-0.5">
                Use the Add College Exam button above to schedule your personal exams.
              </p>
            </div>
          )}
        </section>
      </div>
    );
  }

  // --- ADMISSION TRACK DETAIL VIEW ---
  const track = getAdmissionTrackViewModel(workspace, activeView);
  const otherTrackId: AdmissionTrackId =
    activeView === 'medical' ? 'dhaka-university' : 'medical';
  const otherTrack = getAdmissionTrackViewModel(workspace, otherTrackId);

  const w = 860;
  const h = 264;
  const padL = 52;
  const padR = 36;
  const padT = 32;
  const padB = 46;
  const minVal = 0;
  const maxVal = track.maxMarks;
  const range = Math.max(1, maxVal - minVal);
  const pts = track.sortedExams.map((ex, idx) => ({
    x:
      track.sortedExams.length === 1
        ? (padL + w - padR) / 2
        : padL + (idx / (track.sortedExams.length - 1)) * (w - padL - padR),
    y: padT + (1 - (Math.min(maxVal, Math.max(minVal, ex.marks)) - minVal) / range) * (h - padT - padB),
    marks: ex.marks,
    shortDate: formatShortAdmissionDate(ex.date),
    fullDate: formatFullAdmissionDate(ex.date),
    recordId: ex.recordId,
  }));
  const linePath = buildSmoothLinePath(pts);
  const areaPath =
    pts.length > 1
      ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${(h - padB).toFixed(1)} L ${pts[0].x.toFixed(1)} ${(h - padB).toFixed(1)} Z`
      : '';
  const lastPt = pts[pts.length - 1];

  return (
    <div id="page-exams" className="flex-1 flex flex-col gap-5 pb-8" aria-label={track.name}>
      <div className="animate-m3-enter flex items-center justify-between flex-wrap gap-3">
        <button
          type="button"
          onClick={closeToOverview}
          className="cta-press inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] sm:min-h-0 rounded-full bg-m3-surface border border-m3-outline text-xs sm:text-sm font-semibold text-m3-onSurface hover:bg-m3-surfaceHover shadow-sm transition-colors cursor-pointer"
        >
          <span className="material-symbols-rounded text-[18px]" aria-hidden="true">
            arrow_back
          </span>
          <span>All Exams</span>
        </button>
        <button
          type="button"
          onClick={() => openTrack(otherTrackId)}
          className="cta-press inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-0 rounded-full bg-m3-surface border border-m3-outline text-xs font-semibold text-m3-onSurfaceVariant hover:text-m3-onSurface hover:bg-m3-surfaceHover transition-colors cursor-pointer"
        >
          <span>Switch to {otherTrack.name}</span>
          <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
            swap_horiz
          </span>
        </button>
      </div>

      <section
        className={`animate-m3-enter ${track.theme.heroClass} rounded-command text-white shadow-command border border-white/10 px-6 py-6 sm:px-8 sm:py-7 relative overflow-hidden`}
      >
        <div className="relative z-10 flex flex-col gap-5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex flex-col gap-2">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-[0.16em] border ${track.theme.heroBadgeBg}`}
                >
                  {track.name}
                </span>
                <span className="text-xs font-medium text-slate-300">{track.subtitle}</span>
              </div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-slate-400 mt-1">
                Next Scheduled Mock Exam
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                {track.nextExamDate ? formatFullAdmissionDate(track.nextExamDate) : 'Not scheduled yet'}
              </h2>
            </div>
            <div className="flex items-center justify-between md:justify-end gap-6 sm:gap-8 border-t md:border-t-0 border-white/10 pt-4 md:pt-0">
              {track.remainingDays !== null && (
                <div className="flex items-baseline gap-2">
                  <span
                    className={`text-5xl sm:text-[62px] font-extrabold tracking-tight ${track.theme.heroAccentText} leading-none tabular-nums`}
                  >
                    {track.remainingDays}
                  </span>
                  <span className="text-xs sm:text-sm font-bold uppercase tracking-[0.18em] text-slate-300">
                    {track.remainingDays === 1 ? 'Day' : 'Days'} Left
                  </span>
                </div>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsEditingDate((v) => !v);
                  setFeedback(null);
                }}
                className="cta-press inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] sm:min-h-0 rounded-xl text-xs font-bold text-white bg-white/10 hover:bg-white/18 border border-white/15 transition-colors cursor-pointer whitespace-nowrap"
              >
                <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
                  edit_calendar
                </span>
                <span>{isEditingDate ? 'Close' : track.nextExamDate ? 'Update Date' : 'Set Date'}</span>
              </button>
            </div>
          </div>

          {isEditingDate && (
            <form
              onSubmit={(e) => void handleSaveAdmissionDate(track.id, e)}
              className="pt-4 border-t border-white/12 flex flex-col sm:flex-row sm:items-end gap-3"
            >
              <label className="flex flex-col gap-1.5 flex-1 max-w-xs">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-300">
                  Select Next Mock Exam Date
                </span>
                <input
                  type="date"
                  required
                  value={admDateDraft}
                  onChange={(e) => setAdmDateDraft(e.target.value)}
                  className="rounded-xl bg-white/10 border border-white/20 px-3.5 py-2 min-h-[44px] sm:min-h-0 text-sm font-semibold text-white"
                />
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="cta-press px-4 py-2 min-h-[44px] sm:min-h-0 rounded-xl text-xs sm:text-sm font-bold text-slate-900 bg-white cursor-pointer"
                >
                  Save Date
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingDate(false)}
                  className="px-3.5 py-2 min-h-[44px] sm:min-h-0 rounded-xl text-xs sm:text-sm font-semibold text-slate-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </section>

      {errorMsg && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-semibold text-rose-700">
          {errorMsg}
        </div>
      )}

      <section className="animate-m3-enter bg-m3-surface rounded-command border border-m3-outline shadow-surface overflow-hidden">
        <div className="p-6 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="grid grid-cols-2 gap-6 sm:gap-12 flex-1">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-m3-onSurfaceVariant mb-1.5">
                Latest exam marks
              </p>
              {track.latestMarks !== null ? (
                <p
                  className="text-4xl sm:text-[46px] font-extrabold tracking-tight tabular-nums leading-none"
                  style={{ color: track.theme.accent }}
                >
                  {formatScore(track.latestMarks)}
                  <span className="text-lg sm:text-xl font-bold text-m3-onSurfaceVariant/70">
                    /{track.maxMarks}
                  </span>
                </p>
              ) : (
                <p className="text-xl font-bold text-m3-onSurfaceVariant/70">—</p>
              )}
            </div>
            <div className="border-l border-m3-outline/80 pl-6 sm:pl-10">
              <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-m3-onSurfaceVariant mb-1.5">
                All-time average
              </p>
              <p className="text-3xl sm:text-[40px] font-extrabold tracking-tight text-m3-onSurface tabular-nums leading-none">
                {track.averageFormatted}
                {track.averageMarks !== null && (
                  <span className="text-lg sm:text-xl font-bold text-m3-onSurfaceVariant/70">
                    /{track.maxMarks}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-start md:items-end gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsRecordingMark((v) => !v);
                setFeedback(null);
              }}
              className={`cta-press inline-flex items-center justify-center gap-2 px-5 py-2.5 min-h-[44px] sm:min-h-0 rounded-xl text-sm font-bold text-white ${track.theme.buttonBg} shadow-sm cursor-pointer`}
            >
              <span className="material-symbols-rounded text-[18px]" aria-hidden="true">
                {isRecordingMark ? 'close' : 'add_chart'}
              </span>
              <span>{isRecordingMark ? 'Close Entry' : 'Record Exam Marks'}</span>
            </button>
            <span className="text-[11px] font-medium text-m3-onSurfaceVariant">
              Actual mock exam scores · {track.count} recorded
            </span>
          </div>
        </div>

        {isRecordingMark && (
          <form
            onSubmit={(e) => void handleAddAdmissionScore(track.id, e)}
            style={{
              backgroundColor: track.theme.accentSoft,
              borderColor: track.theme.accentSoftBorder,
            }}
            className="border-t px-6 py-5 sm:px-7 flex flex-col gap-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-end gap-4">
              <label className="flex flex-col gap-1.5 sm:w-48">
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                  Exam Date
                </span>
                <input
                  type="date"
                  required
                  value={admRecordDate}
                  onChange={(e) => setAdmRecordDate(e.target.value)}
                  className="rounded-xl bg-white border border-m3-outline px-3.5 py-2 min-h-[44px] sm:min-h-0 text-sm font-semibold text-m3-onSurface"
                />
              </label>
              <label className="flex flex-col gap-1.5 sm:w-44">
                <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                  Marks Obtained (0–{track.maxMarks})
                </span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  required
                  min={0}
                  max={track.maxMarks}
                  value={admRecordMarks}
                  onChange={(e) => setAdmRecordMarks(e.target.value)}
                  placeholder={track.id === 'dhaka-university' ? 'e.g. 46.25' : 'e.g. 76.25'}
                  className="pm-mark-input rounded-xl bg-white border border-m3-outline px-3.5 py-2 min-h-[44px] sm:min-h-0 text-sm font-bold text-m3-onSurface tabular-nums"
                />
              </label>
              <div className="flex items-center gap-2.5 sm:ml-auto">
                <button
                  type="submit"
                  disabled={savingRecord || preparingProof}
                  className={`cta-press px-5 py-2 min-h-[44px] sm:min-h-0 rounded-xl text-sm font-bold text-white disabled:opacity-60 ${track.theme.buttonBg} cursor-pointer`}
                >
                  {savingRecord ? 'Saving...' : 'Save Result'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsRecordingMark(false);
                    setAdmDraftProof(null);
                  }}
                  className="px-3.5 py-2 min-h-[44px] sm:min-h-0 rounded-xl text-sm font-semibold text-m3-onSurfaceVariant hover:text-m3-onSurface cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>

            {/* Optional proof upload — hidden from overview/cards, shown only inside detail viewer */}
            <div className="pt-3 border-t border-black/5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <input
                ref={draftProofInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="hidden"
                onChange={(e) => void handleSelectDraftProof(e)}
              />
              <div className="flex items-center gap-2.5 flex-wrap">
                <button
                  type="button"
                  disabled={preparingProof}
                  onClick={() => draftProofInputRef.current?.click()}
                  className="cta-press inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] sm:min-h-0 rounded-xl bg-white border border-m3-outline hover:bg-slate-50 text-xs font-bold text-m3-onSurface disabled:opacity-60 cursor-pointer"
                >
                  <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
                    attach_file
                  </span>
                  <span>
                    {preparingProof
                      ? 'Preparing file...'
                      : admDraftProof
                      ? 'Change Proof'
                      : 'Attach Proof (PDF / Image)'}
                  </span>
                </button>
                {admDraftProof ? (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/90 border border-m3-outline text-xs font-semibold text-m3-onSurface max-w-full">
                    <span className="material-symbols-rounded text-[15px] text-m3-primary shrink-0" aria-hidden="true">
                      {admDraftProof.mimeType === 'application/pdf' ? 'picture_as_pdf' : 'image'}
                    </span>
                    <span className="truncate max-w-[180px] sm:max-w-[240px]">
                      {admDraftProof.fileName}
                    </span>
                    <span className="text-[11px] text-m3-onSurfaceVariant tabular-nums shrink-0">
                      {formatProofSize(admDraftProof.sizeBytes)}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAdmDraftProof(null)}
                      aria-label="Remove selected proof"
                      className="text-slate-400 hover:text-rose-600 cursor-pointer flex items-center"
                    >
                      <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                        close
                      </span>
                    </button>
                  </div>
                ) : (
                  <span className="text-[11px] font-medium text-m3-onSurfaceVariant">
                    Optional · JPG/PNG/WebP (auto-compressed) or PDF up to 600 KB · Hidden until opened in detail
                  </span>
                )}
              </div>
            </div>
          </form>
        )}

        {feedback && (
          <div className="px-6 sm:px-7 py-2.5 bg-m3-bg/70 border-t border-m3-outline/70 flex items-center gap-2 text-xs font-semibold text-m3-onSurface">
            <span
              className="material-symbols-rounded text-[16px]"
              style={{ color: track.theme.accent }}
              aria-hidden="true"
            >
              check_circle
            </span>
            <span>{feedback}</span>
          </div>
        )}
      </section>

      <section className="animate-m3-enter bg-m3-surface rounded-command border border-m3-outline shadow-surface p-6 sm:p-7">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-5">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold tracking-tight text-m3-onSurface">
              Performance Graph
            </h3>
            <p className="text-xs font-medium text-m3-onSurfaceVariant mt-0.5">
              Chronological mock examination marks out of {track.maxMarks}
            </p>
          </div>
          {track.latestMarks !== null && (
            <span
              className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full self-start sm:self-auto border tabular-nums"
              style={{
                backgroundColor: track.theme.accentSoft,
                color: track.theme.accent,
                borderColor: track.theme.accentSoftBorder,
              }}
            >
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: track.theme.accent }}
              />
              Latest: {formatScore(track.latestMarks)}/{track.maxMarks}
            </span>
          )}
        </div>

        {track.sortedExams.length > 0 ? (
          <div className="w-full overflow-x-auto">
            <svg viewBox={`0 0 ${w} ${h}`} className="w-full min-w-[560px] h-[264px] block" aria-label={`${track.name} performance chart`}>
              <defs>
                <linearGradient id={`adm-area-grad-${track.id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={track.theme.accent} stopOpacity="0.20" />
                  <stop offset="100%" stopColor={track.theme.accent} stopOpacity="0.0" />
                </linearGradient>
                <linearGradient id={`adm-line-grad-${track.id}`} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor={track.theme.lineStart} />
                  <stop offset="100%" stopColor={track.theme.lineEnd} />
                </linearGradient>
              </defs>
              {[0, 25, 50, 75, 100].map((tick) => {
                const ty = padT + (1 - (tick - minVal) / range) * (h - padT - padB);
                return (
                  <g key={tick}>
                    <line
                      x1={padL}
                      y1={ty}
                      x2={w - padR}
                      y2={ty}
                      stroke={tick === 0 ? '#CBD5E1' : '#E2E8F0'}
                      strokeWidth="1"
                      strokeDasharray={tick === 0 ? '0' : '3 4'}
                    />
                    <text x={padL - 12} y={ty + 4} textAnchor="end" fill="#64748B" fontSize="11" fontWeight="600">
                      {tick}
                    </text>
                  </g>
                );
              })}
              {areaPath && <path d={areaPath} fill={`url(#adm-area-grad-${track.id})`} />}
              {pts.length > 1 && (
                <path
                  d={linePath}
                  fill="none"
                  stroke={`url(#adm-line-grad-${track.id})`}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />
              )}
              {lastPt && (
                <circle cx={lastPt.x} cy={lastPt.y} r="12" fill={track.theme.accent} fillOpacity="0.16" />
              )}
              {pts.map((pt, idx) => {
                const isLatest = idx === pts.length - 1;
                return (
                  <g key={pt.recordId}>
                    <title>
                      {pt.fullDate}: {formatScore(pt.marks)}/{track.maxMarks}
                    </title>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isLatest ? 6 : 4.2}
                      fill={isLatest ? track.theme.accent : '#FFFFFF'}
                      stroke={track.theme.accent}
                      strokeWidth={isLatest ? 2.5 : 2.2}
                    />
                    <text
                      x={pt.x}
                      y={Math.max(16, pt.y - (isLatest ? 16 : 12))}
                      textAnchor="middle"
                      fill={isLatest ? track.theme.accent : '#334155'}
                      fontSize={isLatest ? '13' : '11.5'}
                      fontWeight={isLatest ? '800' : '700'}
                    >
                      {pt.marks}
                    </text>
                    <text
                      x={pt.x}
                      y={h - 14}
                      textAnchor="middle"
                      fill={isLatest ? '#0F172A' : '#64748B'}
                      fontSize="11"
                      fontWeight={isLatest ? '700' : '500'}
                    >
                      {pt.shortDate}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        ) : (
          <div className="py-10 text-center">
            <span className="material-symbols-rounded text-[34px] text-slate-300" aria-hidden="true">
              show_chart
            </span>
            <p className="text-sm font-bold text-m3-onSurface mt-2">
              No mock exam scores recorded
            </p>
            <p className="text-xs text-m3-onSurfaceVariant mt-0.5">
              Record your first exam mark above to plot your chronological performance curve.
            </p>
          </div>
        )}
      </section>

      {/* Collapsed-by-default detailed records drawer: proofs are NEVER displayed unless explicitly opened */}
      {track.sortedExams.length > 0 && (
        <details className="animate-m3-enter group bg-m3-surface rounded-command border border-m3-outline shadow-surface overflow-hidden">
          <summary className="px-5 sm:px-7 py-4 flex items-center justify-between gap-3 cursor-pointer list-none select-none hover:bg-m3-surfaceHover transition-colors">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="material-symbols-rounded text-[19px] shrink-0"
                style={{ color: track.theme.accent }}
                aria-hidden="true"
              >
                receipt_long
              </span>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-extrabold tracking-tight text-m3-onSurface">
                  Exam Records &amp; Proof Details
                </h3>
                <p className="text-[11px] sm:text-xs font-medium text-m3-onSurfaceVariant">
                  {track.sortedExams.length} recorded ·{' '}
                  {track.sortedExams.filter((r) => r.hasProof).length} with proof attached
                </p>
              </div>
            </div>
            <span className="material-symbols-rounded text-[20px] text-m3-onSurfaceVariant transition-transform group-open:rotate-180 shrink-0" aria-hidden="true">
              expand_more
            </span>
          </summary>

          <input
            ref={attachProofInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              const target = pendingAttachRecordRef.current;
              pendingAttachRecordRef.current = null;
              if (file && target) {
                void handleAttachProofToExisting(target, file).catch(() => {});
              }
            }}
          />

          <div className="border-t border-m3-outline/80 divide-y divide-m3-outline/70">
            {[...track.sortedExams].reverse().map((rec) => {
              const isAttaching = attachingRecordId === rec.recordId;
              return (
                <div
                  key={rec.recordId}
                  className="px-5 sm:px-7 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-m3-surfaceHover/70 transition-colors"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <span
                      className="text-lg sm:text-xl font-extrabold tabular-nums shrink-0"
                      style={{ color: track.theme.accent }}
                    >
                      {formatScore(rec.marks)}
                      <span className="text-xs font-semibold text-m3-onSurfaceVariant">
                        /{track.maxMarks}
                      </span>
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-bold text-m3-onSurface truncate">
                        {formatFullAdmissionDate(rec.date)}
                      </p>
                      <p className="text-[11px] font-medium text-m3-onSurfaceVariant truncate">
                        {rec.hasProof
                          ? `Proof attached · ${rec.proofMimeType === 'application/pdf' ? 'PDF' : 'Image'}${rec.proofSizeBytes ? ` · ${formatProofSize(rec.proofSizeBytes)}` : ''}`
                          : 'No proof attached'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {rec.hasProof ? (
                      <button
                        type="button"
                        onClick={() => setViewerRecord(rec)}
                        className="cta-press inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] sm:min-h-0 rounded-xl bg-m3-primarySoft hover:bg-blue-100/90 text-m3-primary text-xs font-bold cursor-pointer"
                      >
                        <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                          {rec.proofMimeType === 'application/pdf' ? 'picture_as_pdf' : 'image'}
                        </span>
                        <span>View Proof</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={isAttaching}
                        onClick={() => {
                          pendingAttachRecordRef.current = rec;
                          attachProofInputRef.current?.click();
                        }}
                        className="cta-press inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] sm:min-h-0 rounded-xl bg-m3-bg hover:bg-slate-200/80 border border-m3-outline text-xs font-bold text-m3-onSurface disabled:opacity-60 cursor-pointer"
                      >
                        <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                          attach_file
                        </span>
                        <span>{isAttaching ? 'Uploading...' : 'Add Proof'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => void handleDeleteAdmissionRecord(rec)}
                      aria-label={`Delete exam from ${formatFullAdmissionDate(rec.date)}`}
                      title="Delete record"
                      className="cta-press p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                    >
                      <span className="material-symbols-rounded text-[17px]" aria-hidden="true">
                        delete
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </details>
      )}

      <AdmissionProofModal
        isOpen={Boolean(viewerRecord)}
        ownerUserId={workspace.userId}
        recordId={viewerRecord?.recordId ?? null}
        scope="private"
        title={viewerRecord ? `${track.name} · ${viewerRecord.marks}/${track.maxMarks}` : ''}
        subtitle={viewerRecord ? formatFullAdmissionDate(viewerRecord.date) : ''}
        canManage={true}
        onClose={() => setViewerRecord(null)}
        onReplaceProof={
          viewerRecord
            ? (file) => handleAttachProofToExisting(viewerRecord, file)
            : undefined
        }
        onRemoveProof={
          viewerRecord
            ? () => handleRemoveProofFromRecord(viewerRecord)
            : undefined
        }
      />
    </div>
  );
}
