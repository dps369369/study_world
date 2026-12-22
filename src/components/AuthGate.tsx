import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { UNIVERSAL_ACADEMIC_DATA } from '../data/universalData';
import { computeRemainingDays, formatFullAdmissionDate } from '../utils/calculations';

export function AuthGate({
  onOpenSearch,
  onOpenDemo,
}: {
  onOpenSearch: () => void;
  onOpenDemo: () => void;
}) {
  const { signInWithGoogle, signInWithGoogleRedirect, authError, authErrorDetails } = useAuth();
  const [signingIn, setSigningIn] = useState(false);

  const hscDays = computeRemainingDays(UNIVERSAL_ACADEMIC_DATA.hscBoardExam.targetDate);

  const handleSignIn = async () => {
    setSigningIn(true);
    try {
      await signInWithGoogle();
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-m3-bg flex flex-col justify-center px-4 sm:px-6 py-4 sm:py-10">
      <main className="w-full max-w-4xl mx-auto flex flex-col gap-3.5 sm:gap-6 animate-m3-enter">
        {/* Top brand mark */}
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-m3-onSurface text-white flex items-center justify-center shrink-0">
            <span className="material-symbols-rounded text-[20px]" aria-hidden="true">
              auto_stories
            </span>
          </div>
          <h1 className="text-base font-extrabold tracking-[0.16em] uppercase text-m3-onSurface">
            Study World
          </h1>
        </div>

        {/* Split Command Card */}
        <section className="grid grid-cols-1 md:grid-cols-12 rounded-command overflow-hidden shadow-command border border-m3-outline bg-m3-surface">
          {/* Dark atmosphere left panel matching Upcoming Exams banner */}
          <div className="md:col-span-6 lg:col-span-7 command-banner-bg text-white p-5 sm:p-7 lg:p-10 relative overflow-hidden flex flex-col justify-between gap-4 sm:gap-8">
            <svg
              className="pointer-events-none absolute -right-12 -top-16 w-72 h-72 text-sky-400/10"
              viewBox="0 0 240 240"
              fill="none"
              aria-hidden="true"
            >
              <circle cx="120" cy="120" r="108" stroke="currentColor" strokeWidth="1" strokeDasharray="4 6" />
              <circle cx="120" cy="120" r="74" stroke="currentColor" strokeWidth="1" />
              <circle cx="120" cy="120" r="40" stroke="currentColor" strokeWidth="1" strokeDasharray="2 4" />
            </svg>

            <div className="relative z-10 flex flex-col gap-2.5 sm:gap-4">
              <div className="inline-flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-bold uppercase tracking-[0.12em] sm:tracking-[0.2em] text-amber-300 whitespace-nowrap">
                <span className="material-symbols-rounded text-[16px] sm:text-[17px]" aria-hidden="true">
                  school
                </span>
                <span>HSC Academic Command Center</span>
              </div>
              <h2 className="text-[24px] sm:text-[32px] lg:text-[36px] font-extrabold tracking-tight leading-[1.12]">
                Track every chapter, weekly mark, exam, and revision.
              </h2>
              <p className="text-[13px] sm:text-sm text-slate-300 leading-relaxed max-w-md">
                Every student gets a private, cloud-synced workspace built on all 13 official NCTB HSC papers with Saturday-locked weekly assessments and conflict-free revision scheduling.
              </p>
            </div>

            <div className="relative z-10 pt-4 sm:pt-5 border-t border-white/10 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-[0.12em] sm:tracking-[0.16em] text-slate-400">
                  HSC Board Target ({UNIVERSAL_ACADEMIC_DATA.hscBoardExam.dateStatus})
                </p>
                <p className="text-sm font-bold text-white mt-0.5">
                  {formatFullAdmissionDate(UNIVERSAL_ACADEMIC_DATA.hscBoardExam.targetDate)}
                </p>
              </div>
              <div className="flex items-baseline gap-1.5 tabular-nums shrink-0">
                <span className="text-2xl sm:text-3xl font-extrabold text-amber-400 nearest-exam-glow leading-none">
                  {hscDays}
                </span>
                <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.16em] text-amber-300/90">
                  Days
                </span>
              </div>
            </div>
          </div>

          {/* Right sign-in panel */}
          <div className="md:col-span-6 lg:col-span-5 bg-m3-surface p-5 sm:p-7 lg:p-10 flex flex-col justify-center gap-5 sm:gap-7">
            <div className="flex flex-col gap-2 sm:gap-3">
              <h3 className="text-xl font-extrabold tracking-tight text-m3-onSurface">
                Sign in to your workspace
              </h3>
              <p className="text-xs sm:text-sm text-m3-onSurfaceVariant leading-relaxed">
                Sign in with your Google account to save progress across devices, search student profiles, or explore the unlocked Demo sandbox.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={handleSignIn}
                disabled={signingIn}
                className="cta-press w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 sm:gap-3 px-4 sm:px-5 py-3 rounded-xl bg-m3-onSurface hover:bg-slate-800 disabled:opacity-65 text-white text-sm font-bold shadow-sm transition cursor-pointer whitespace-nowrap"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#EA4335"
                    d="M12 10.2v3.9h5.5c-.2 1.3-1.5 3.8-5.5 3.8-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.2 14.7 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"
                  />
                  <path
                    fill="#34A853"
                    d="M3.3 7.3l3.2 2.3C7.4 7.7 9.5 6.2 12 6.2c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3.2 14.7 2.2 12 2.2 8.2 2.2 4.9 4.3 3.3 7.3z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M12 21.8c2.6 0 4.8-.9 6.4-2.4l-3-2.5c-.8.6-1.9 1-3.4 1-2.6 0-4.8-1.7-5.6-4.1l-3.2 2.5c1.6 3.2 4.9 5.5 8.8 5.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M21.4 12.2c0-.6-.1-1.1-.2-1.6H12v3.9h5.5c-.3 1.4-1.1 2.5-2.1 3.2l3 2.5c1.8-1.7 3-4.1 3-8z"
                  />
                </svg>
                <span>{signingIn ? 'Signing in...' : 'Continue with Google'}</span>
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onOpenSearch}
                  className="cta-press w-full min-h-[46px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-m3-bg hover:bg-slate-200/70 border border-m3-outline text-m3-onSurface text-sm font-bold transition cursor-pointer whitespace-nowrap"
                >
                  <span className="material-symbols-rounded text-[18px] text-m3-primary" aria-hidden="true">
                    person_search
                  </span>
                  <span>Search Profiles</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenDemo}
                  className="cta-press w-full min-h-[46px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-sm font-bold transition cursor-pointer whitespace-nowrap"
                >
                  <span className="material-symbols-rounded text-[18px] text-emerald-700" aria-hidden="true">
                    play_circle
                  </span>
                  <span>Try Demo</span>
                </button>
              </div>

              {authError && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700 flex flex-col gap-2"
                >
                  <span>{authError}</span>
                  {authErrorDetails?.canTryRedirect && (
                    <button
                      type="button"
                      onClick={() => {
                        void signInWithGoogleRedirect();
                      }}
                      className="cta-press self-start inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-bold transition cursor-pointer"
                    >
                      <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                        login
                      </span>
                      <span>Try redirect sign-in</span>
                    </button>
                  )}
                  {authErrorDetails?.suggestOpenNewTab && typeof window !== 'undefined' && (
                    <a
                      href={window.location.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="cta-press self-start inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-[11px] font-bold transition cursor-pointer"
                    >
                      <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                        open_in_new
                      </span>
                      <span>Open in new tab</span>
                    </a>
                  )}
                </div>
              )}

              <div className="pt-3 border-t border-m3-outline/80 grid grid-cols-3 gap-2 text-center">
                <div>
                  <span className="block text-sm font-extrabold text-m3-onSurface tabular-nums">13</span>
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-m3-onSurfaceVariant">
                    Papers
                  </span>
                </div>
                <div>
                  <span className="block text-sm font-extrabold text-m3-onSurface tabular-nums">5</span>
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-m3-onSurfaceVariant">
                    Views
                  </span>
                </div>
                <div>
                  <span className="block text-sm font-extrabold text-m3-secondary">Private</span>
                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-m3-onSurfaceVariant">
                    Cloud DB
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
