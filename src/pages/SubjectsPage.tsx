import { useRef, useState } from 'react';
import { SubjectArtwork, WaveProgressBar } from '../components/Artwork';
import { SubjectDetailDrawer } from '../components/SubjectDetailDrawer';
import { UNIVERSAL_ACADEMIC_DATA, getSubjectMetaById } from '../data/universalData';
import { persistSubjectProgress } from '../services/studyWorldStore';
import type { StudentWorkspaceData } from '../types/studyWorld';
import { getSubjectProgressStats } from '../utils/calculations';

export function SubjectsPage({
  workspace,
  onUpdateWorkspace,
}: {
  workspace: StudentWorkspaceData;
  onUpdateWorkspace: React.Dispatch<React.SetStateAction<StudentWorkspaceData | null>>;
}) {
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const drawerRef = useRef<HTMLElement | null>(null);

  const selectedSubject = selectedSubjectId ? getSubjectMetaById(selectedSubjectId) : null;
  const selectedStats = selectedSubjectId
    ? getSubjectProgressStats(workspace, selectedSubjectId)
    : null;

  const handleToggleSubjectCard = (subjectId: string) => {
    setSaveError(null);
    setSelectedSubjectId((prev) => {
      const next = prev === subjectId ? null : subjectId;
      if (next) {
        window.setTimeout(() => {
          drawerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }, 60);
      }
      return next;
    });
  };

  const handleToggleChapter = async (subjectId: string, chapterId: string, checked: boolean) => {
    setSaveError(null);
    const subject = getSubjectMetaById(subjectId);
    const chObj = subject.chapters.find((c) => c.chapterId === chapterId);
    if (!chObj) return;

    const currentProg = workspace.subjectProgress[subjectId] || {
      subjectId,
      completedChapterIds: [],
      completedTopicIds: [],
    };
    const chTopicIds = chObj.topics.map((t) => t.topicId);

    const nextChapterIds = checked
      ? Array.from(new Set([...currentProg.completedChapterIds, chapterId]))
      : currentProg.completedChapterIds.filter((id) => id !== chapterId);

    const nextTopicIds = checked
      ? Array.from(new Set([...currentProg.completedTopicIds, ...chTopicIds]))
      : currentProg.completedTopicIds.filter((id) => !chTopicIds.includes(id));

    onUpdateWorkspace((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        subjectProgress: {
          ...prev.subjectProgress,
          [subjectId]: {
            subjectId,
            completedChapterIds: nextChapterIds,
            completedTopicIds: nextTopicIds,
          },
        },
      };
    });

    try {
      await persistSubjectProgress(workspace.userId, subjectId, nextChapterIds, nextTopicIds);
    } catch (err) {
      console.error(err);
      setSaveError('Could not save chapter progress. Please retry.');
    }
  };

  const handleToggleTopic = async (
    subjectId: string,
    chapterId: string,
    topicId: string,
    checked: boolean
  ) => {
    setSaveError(null);
    const subject = getSubjectMetaById(subjectId);
    const chObj = subject.chapters.find((c) => c.chapterId === chapterId);
    const currentProg = workspace.subjectProgress[subjectId] || {
      subjectId,
      completedChapterIds: [],
      completedTopicIds: [],
    };

    const nextTopicIds = checked
      ? Array.from(new Set([...currentProg.completedTopicIds, topicId]))
      : currentProg.completedTopicIds.filter((id) => id !== topicId);

    let nextChapterIds = [...currentProg.completedChapterIds];
    if (chObj && chObj.topics.length > 0) {
      const allDone = chObj.topics.every((t) => nextTopicIds.includes(t.topicId));
      if (allDone && !nextChapterIds.includes(chapterId)) {
        nextChapterIds.push(chapterId);
      } else if (!allDone) {
        nextChapterIds = nextChapterIds.filter((id) => id !== chapterId);
      }
    }

    onUpdateWorkspace((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        subjectProgress: {
          ...prev.subjectProgress,
          [subjectId]: {
            subjectId,
            completedChapterIds: nextChapterIds,
            completedTopicIds: nextTopicIds,
          },
        },
      };
    });

    try {
      await persistSubjectProgress(workspace.userId, subjectId, nextChapterIds, nextTopicIds);
    } catch (err) {
      console.error(err);
      setSaveError('Could not save topic progress. Please retry.');
    }
  };

  return (
    <div id="page-subjects" className="flex-1 flex flex-col gap-5 pb-8" aria-label="Subjects">
      <div className="animate-m3-enter flex items-baseline justify-between flex-wrap gap-3 px-0.5">
        <div>
          <h2 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-m3-onSurface">
            Subjects
          </h2>
          <p className="text-xs sm:text-sm font-medium text-m3-onSurfaceVariant mt-0.5">
            Complete syllabus coverage across all 13 HSC subject papers
          </p>
        </div>
        <span className="text-xs font-semibold text-m3-onSurfaceVariant tabular-nums">
          13 Papers
        </span>
      </div>

      {saveError && (
        <div
          role="alert"
          className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-2.5 text-xs font-semibold text-rose-700"
        >
          {saveError}
        </div>
      )}

      <section
        id="subjects-grid"
        aria-label="HSC Subjects Syllabus Coverage"
        className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-5"
      >
        {UNIVERSAL_ACADEMIC_DATA.subjects.map((subject, index) => {
          const stats = getSubjectProgressStats(workspace, subject.subjectId);
          const coveragePercent = stats.coveragePercent;
          const isSelected = selectedSubjectId === subject.subjectId;
          const isPanoramic = Boolean(subject.isPanoramic);
          const animDelay = Math.min(index * 28, 340);

          if (isPanoramic) {
            return (
              <button
                key={subject.subjectId}
                type="button"
                onClick={() => handleToggleSubjectCard(subject.subjectId)}
                style={{
                  animationDelay: `${animDelay}ms`,
                  background: subject.surfaceTint,
                  borderColor: subject.borderTint,
                }}
                className={`subject-cover-card subject-panoramic-card cta-press group animate-m3-enter col-span-2 md:col-span-3 lg:col-span-4 relative overflow-hidden rounded-[20px] border text-left p-4 sm:px-7 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6 min-h-[132px] sm:min-h-[144px] cursor-pointer ${
                  isSelected ? 'ring-2 ring-m3-primary ring-offset-2' : ''
                }`}
              >
                <div
                  className="absolute left-0 top-4 bottom-4 w-1 rounded-r-full opacity-80"
                  style={{ backgroundColor: subject.accentColor }}
                  aria-hidden="true"
                />
                <div className="subject-cover-art pointer-events-none absolute right-0 top-0 bottom-0 w-[60%] max-w-[440px] opacity-90 sm:opacity-95">
                  <SubjectArtwork subjectId={subject.subjectId} color={subject.accentColor} />
                </div>
                <div className="relative z-10 flex flex-col justify-center gap-1 sm:gap-1.5 sm:max-w-[42%]">
                  <h3 className="text-xl sm:text-[26px] font-extrabold tracking-tight text-m3-onSurface leading-tight">
                    {subject.title}
                  </h3>
                  <span className="text-[11px] sm:text-xs font-semibold text-m3-onSurfaceVariant">
                    {stats.completedChapters}/{stats.totalChapters} chapters · Tap to view chapters &amp; topics
                  </span>
                </div>
                <div className="relative z-10 flex flex-col gap-2 sm:gap-3 w-full sm:w-[44%] lg:w-[38%]">
                  <div className="flex items-baseline justify-end gap-2">
                    {coveragePercent === 0 && (
                      <span className="text-[11px] font-semibold text-m3-onSurfaceVariant">
                        Not started
                      </span>
                    )}
                    <span
                      className="text-[28px] sm:text-[34px] font-extrabold tracking-tight tabular-nums leading-none"
                      style={{ color: subject.accentColor }}
                    >
                      {coveragePercent}
                      <span className="text-sm sm:text-base font-bold opacity-70 ml-0.5">%</span>
                    </span>
                  </div>
                  <WaveProgressBar
                    clipId={`subject-wave-clip-${subject.subjectId}`}
                    ariaLabel={`${subject.name} syllabus coverage`}
                    coveragePercent={coveragePercent}
                    waveStroke={subject.waveStroke}
                    trackStroke={subject.trackStroke}
                    svgWidth={380}
                    svgHeight={16}
                    amplitude={3.1}
                    wavelength={22}
                    strokeWidth={3.6}
                  />
                </div>
              </button>
            );
          }

          return (
            <button
              key={subject.subjectId}
              type="button"
              onClick={() => handleToggleSubjectCard(subject.subjectId)}
              style={{
                animationDelay: `${animDelay}ms`,
                background: subject.surfaceTint,
                borderColor: subject.borderTint,
              }}
              className={`subject-cover-card cta-press group animate-m3-enter relative overflow-hidden rounded-[20px] border text-left p-4 sm:px-5 sm:pt-5 sm:pb-4.5 flex flex-col justify-between gap-4 sm:gap-7 min-h-[168px] sm:min-h-[212px] cursor-pointer ${
                isSelected ? 'ring-2 ring-m3-primary ring-offset-2' : ''
              }`}
            >
              <div
                className="absolute left-0 top-3.5 bottom-3.5 sm:top-4 sm:bottom-4 w-1 rounded-r-full opacity-80"
                style={{ backgroundColor: subject.accentColor }}
                aria-hidden="true"
              />
              <div className="subject-cover-art pointer-events-none absolute -right-3 -top-2 sm:-right-2 sm:-top-1 w-[112px] h-[96px] sm:w-[156px] sm:h-[132px] opacity-85 sm:opacity-95">
                <SubjectArtwork subjectId={subject.subjectId} color={subject.accentColor} />
              </div>
              <div className="relative z-10 flex flex-col items-start gap-1.5 sm:gap-2 pr-2 sm:pr-6">
                <span
                  className="inline-flex items-center px-2 sm:px-2.5 py-0.5 rounded-full text-[9px] sm:text-[10px] font-bold uppercase tracking-[0.12em] sm:tracking-[0.14em] border"
                  style={{
                    backgroundColor: subject.badgeBg,
                    color: subject.accentColor,
                    borderColor: subject.borderTint,
                  }}
                >
                  {subject.paper}
                </span>
                <h3 className="text-[15px] sm:text-[20px] font-extrabold tracking-tight text-m3-onSurface leading-[1.18]">
                  {subject.title}
                </h3>
              </div>
              <div className="relative z-10 flex flex-col gap-2 sm:gap-2.5 w-full">
                <div className="flex items-baseline justify-between gap-1.5">
                  <span
                    className="text-[24px] sm:text-[30px] font-extrabold tracking-tight tabular-nums leading-none"
                    style={{ color: subject.accentColor }}
                  >
                    {coveragePercent}
                    <span className="text-xs sm:text-[15px] font-bold opacity-70 ml-0.5">%</span>
                  </span>
                  <span className="text-[10px] sm:text-[11px] font-semibold text-m3-onSurfaceVariant tabular-nums text-right truncate">
                    {coveragePercent === 0
                      ? 'Not started'
                      : `${stats.completedChapters}/${stats.totalChapters} ch.`}
                  </span>
                </div>
                <WaveProgressBar
                  clipId={`subject-wave-clip-${subject.subjectId}`}
                  ariaLabel={`${subject.name} syllabus coverage`}
                  coveragePercent={coveragePercent}
                  waveStroke={subject.waveStroke}
                  trackStroke={subject.trackStroke}
                  svgWidth={210}
                  svgHeight={16}
                  amplitude={3.1}
                  wavelength={22}
                  strokeWidth={3.6}
                />
              </div>
            </button>
          );
        })}
      </section>

      {/* Subject-Adaptive Chapters & Topics Drawer */}
      <section
        ref={drawerRef}
        id="subject-detail-drawer"
        aria-label="Subject Chapters and Topics"
        className={selectedSubject ? '' : 'hidden'}
      >
        {selectedSubject && selectedStats && (
          <SubjectDetailDrawer
            subject={selectedSubject}
            completedChapterIds={selectedStats.completedChapterIds}
            completedTopicIds={selectedStats.completedTopicIds}
            onToggleChapter={(chapterId, checked) => {
              void handleToggleChapter(selectedSubject.subjectId, chapterId, checked);
            }}
            onToggleTopic={(chapterId, topicId, checked) => {
              void handleToggleTopic(selectedSubject.subjectId, chapterId, topicId, checked);
            }}
            onClose={() => setSelectedSubjectId(null)}
          />
        )}
      </section>
    </div>
  );
}
