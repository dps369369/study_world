import { WaveProgressBar } from '../components/Artwork';
import type { ExamsViewMode, StudentWorkspaceData } from '../types/studyWorld';
import {
  getDashboardAdmissionsViewModel,
  getDashboardSyllabusViewModel,
  getUpcomingExamsViewModel,
} from '../utils/calculations';

function mapUpcomingExamToView(id: string): ExamsViewMode {
  if (id === 'medical-mock') return 'medical';
  if (id === 'du-mock') return 'dhaka-university';
  if (id === 'college-exam') return 'college';
  return 'overview';
}

export function HomePage({
  workspace,
  onOpenExamView,
}: {
  workspace: StudentWorkspaceData;
  onOpenExamView?: (view: ExamsViewMode) => void;
}) {
  const upcomingExams = getUpcomingExamsViewModel(workspace);
  const syllabusCards = getDashboardSyllabusViewModel(workspace);
  const admissionCards = getDashboardAdmissionsViewModel(workspace);

  return (
    <main id="page-home" className="flex-1 flex flex-col gap-5 pb-6" aria-label="Home Dashboard">
      {/* Upcoming Exams — Main Command Banner */}
      <section
        id="upcoming-exams-banner"
        aria-label="Upcoming Exams"
        className="animate-m3-enter command-banner-bg rounded-command text-white shadow-command border border-white/10 p-4 sm:px-8 sm:py-7 relative overflow-hidden"
      >
        <svg
          className="pointer-events-none absolute -right-12 -top-16 w-72 h-72 text-sky-400/10"
          viewBox="0 0 240 240"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="120" cy="120" r="108" stroke="currentColor" strokeWidth="1" strokeDasharray="4 6" />
          <circle cx="120" cy="120" r="74" stroke="currentColor" strokeWidth="1" />
          <circle cx="120" cy="120" r="40" stroke="currentColor" strokeWidth="1" strokeDasharray="2 4" />
          <line x1="120" y1="8" x2="120" y2="232" stroke="currentColor" strokeWidth="0.75" />
          <line x1="8" y1="120" x2="232" y2="120" stroke="currentColor" strokeWidth="0.75" />
        </svg>

        <div className="relative z-10 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="material-symbols-rounded text-[18px] text-amber-400" aria-hidden="true">
                schedule
              </span>
              <h2 className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.26em] text-slate-300">
                Upcoming Exams
              </h2>
            </div>
            <span
              className="hidden sm:inline-block h-px flex-1 max-w-[180px] bg-gradient-to-r from-white/15 to-transparent"
              aria-hidden="true"
            />
          </div>

          <div className="flex flex-col md:flex-row items-stretch justify-between gap-4 md:gap-6">
            {upcomingExams.map((exam, index) => {
              const isHighlighted = exam.id === 'college-exam';
              const hasDate = exam.daysRemaining !== null;
              return (
                <div key={exam.id} className="contents">
                  {index > 0 && (
                    <div
                      className="hidden md:block w-px self-stretch banner-divider-v my-1"
                      aria-hidden="true"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenExamView?.(mapUpcomingExamToView(exam.id))}
                    aria-label={`Open ${exam.name}`}
                    className={`group flex-1 flex flex-col items-center justify-center text-center py-2.5 sm:py-1.5 px-2 rounded-2xl transition-colors hover:bg-white/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70 cursor-pointer ${
                      index > 0 ? 'border-t border-white/10 md:border-t-0 pt-5 md:pt-1.5' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-2.5">
                      {isHighlighted && (
                        <span
                          className="w-2 h-2 rounded-full bg-amber-400 shadow-[0_0_10px_rgba(251,191,36,0.9)]"
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={`${
                          isHighlighted
                            ? 'text-xs sm:text-sm font-semibold text-white'
                            : 'text-xs sm:text-sm font-medium text-slate-300/90'
                        } tracking-wide`}
                      >
                        {exam.name}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-center gap-2">
                      {hasDate ? (
                        <>
                          <span
                            className={
                              isHighlighted
                                ? 'fluid-countdown sm:text-[60px] font-extrabold tracking-tight text-amber-400 nearest-exam-glow leading-none tabular-nums'
                                : 'text-3xl sm:text-[46px] font-bold tracking-tight text-white/95 leading-none tabular-nums'
                            }
                          >
                            {exam.daysRemaining}
                          </span>
                          <span
                            className={
                              isHighlighted
                                ? 'text-xs sm:text-sm font-bold uppercase tracking-[0.2em] text-amber-300/90 mt-1.5'
                                : 'text-xs font-semibold uppercase tracking-[0.18em] text-slate-400 mt-1.5'
                            }
                          >
                            Days
                          </span>
                        </>
                      ) : (
                        <span className="text-sm font-semibold text-slate-400">Not scheduled</span>
                      )}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Unified 2x2 Academic Progress Dashboard */}
      <section
        id="dashboard-grid"
        aria-label="Academic Progress Dashboard"
        style={{ animationDelay: '60ms' }}
        className="animate-m3-enter bg-m3-outline rounded-command border border-m3-outline shadow-surface overflow-hidden grid grid-cols-1 md:grid-cols-2 gap-px"
      >
        {syllabusCards.map((card) => (
          <section
            key={card.id}
            aria-label={card.title}
            className="bg-m3-surface hover:bg-m3-surfaceHover transition-colors duration-200 p-4 sm:px-7 sm:py-6 flex flex-col justify-between gap-4"
          >
            <div className="ratio-3-1 items-center">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl ${card.iconBg} ${card.iconColor} flex items-center justify-center shrink-0`}
                >
                  <span className="material-symbols-rounded text-[20px]" aria-hidden="true">
                    {card.icon}
                  </span>
                </div>
                <div className="min-w-0">
                  <h3 className="text-base sm:text-[17px] font-bold tracking-tight text-m3-onSurface leading-snug truncate">
                    {card.title}
                  </h3>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-m3-onSurfaceVariant truncate">
                    {card.subtitle}
                  </p>
                </div>
              </div>
              <span className="fluid-kpi sm:text-[38px] font-extrabold tracking-tight text-m3-onSurface tabular-nums leading-none text-right">
                {card.coveragePercent}
                <span className="text-base sm:text-lg font-bold text-m3-onSurfaceVariant ml-0.5">%</span>
              </span>
            </div>
            <div className="pt-0.5">
              <WaveProgressBar
                clipId={`home-wave-clip-${card.id}`}
                ariaLabel={`${card.title} syllabus coverage`}
                coveragePercent={card.coveragePercent}
                waveStroke={card.waveStroke}
                trackStroke={card.trackStroke}
                svgWidth={340}
                svgHeight={18}
                amplitude={3.4}
                wavelength={26}
                strokeWidth={4}
              />
            </div>
          </section>
        ))}

        {admissionCards.map((card) => {
          const hasLatest = card.latestMarks !== null;
          const [latestScore, latestTotal] = hasLatest
            ? card.latestMarks!.split('/')
            : ['—', '100'];

          return (
            <button
              type="button"
              key={card.id}
              onClick={() => onOpenExamView?.(card.id)}
              aria-label={`Open ${card.title} mock exam tracker`}
              className="group text-left bg-m3-surface hover:bg-m3-surfaceHover active:scale-[0.995] transition-all duration-200 p-4 sm:px-7 sm:py-6 flex flex-col justify-between gap-4 sm:gap-5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-m3-primary"
            >
              <div className="flex items-center justify-between gap-3 w-full">
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-xl ${card.iconBg} ${card.iconColor} flex items-center justify-center shrink-0`}
                  >
                    <span className="material-symbols-rounded text-[20px]" aria-hidden="true">
                      {card.icon}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-[17px] font-bold tracking-tight text-m3-onSurface truncate">
                    {card.title}
                  </h3>
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-[0.12em] ${card.accentText} opacity-80 group-hover:opacity-100 transition-opacity shrink-0`}
                >
                  <span className="hidden sm:inline">View exams</span>
                  <span
                    className="material-symbols-rounded text-[18px] transition-transform duration-200 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  >
                    arrow_forward
                  </span>
                </span>
              </div>

              <div className="flex items-end justify-between gap-6">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-m3-onSurfaceVariant mb-1">
                    Latest exam marks
                  </p>
                  {hasLatest ? (
                    <p
                      className={`text-3xl sm:text-[40px] font-extrabold tracking-tight ${card.accentText} tabular-nums leading-none`}
                    >
                      {latestScore}
                      <span className="text-lg sm:text-xl font-bold text-m3-onSurfaceVariant/70">
                        /{latestTotal}
                      </span>
                    </p>
                  ) : (
                    <p className="text-lg sm:text-xl font-bold text-m3-onSurfaceVariant/80">
                      No scores yet
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-m3-onSurfaceVariant mb-1">
                    All-time average
                  </p>
                  <p
                    className={`text-lg sm:text-xl font-bold tracking-tight ${
                      card.averageMarks ? 'text-m3-onSurface' : 'text-m3-onSurfaceVariant/60'
                    } tabular-nums leading-none`}
                  >
                    {card.averageMarks || '—'}
                  </p>
                </div>
              </div>

              <div className="pt-3.5 border-t border-m3-outline/75 flex items-center justify-between gap-3 text-xs sm:text-sm w-full">
                <span className="inline-flex items-center gap-1.5 text-m3-onSurfaceVariant font-medium">
                  <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
                    event
                  </span>
                  Next exam date
                </span>
                <span
                  className={`font-semibold ${
                    card.nextExamDate ? 'text-m3-onSurface' : 'text-m3-onSurfaceVariant'
                  }`}
                >
                  {card.nextExamDate || 'Not scheduled'}
                </span>
              </div>
            </button>
          );
        })}
      </section>
    </main>
  );
}
