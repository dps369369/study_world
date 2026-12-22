import { useEffect, useRef, useState } from 'react';
import { UNIVERSAL_ACADEMIC_DATA, getSubjectMetaById } from '../data/universalData';
import {
  checkHandleAvailability,
  fetchPublicProfileByHandle,
  fetchPublicProfileById,
  persistUpdateStudentProfile,
} from '../services/studyWorldStore';
import type {
  FourthSubjectKey,
  PotentialMarkPaperRecord,
  PublicStudentProfile,
  StudentWorkspaceData,
} from '../types/studyWorld';
import { compressAvatarFile } from '../utils/avatar';
import {
  buildSmoothLinePath,
  formatFullAdmissionDate,
  formatShortAdmissionDate,
} from '../utils/calculations';
import {
  PRACTICAL_MAX,
  UNIVERSAL_PRACTICAL,
  computeOverallHSC,
  getPaperDef,
  getPaperTotal,
  hasEnteredBreakdown,
} from '../utils/potentialMark';
import {
  buildPublicProfileSnapshot,
  buildShareProfileUrl,
  isValidHandle,
  normalizeHandle,
  safeExternalPhotoUrl,
} from '../utils/publicProfile';

function Avatar({
  name,
  photoURL,
  size = 'md',
}: {
  name: string;
  photoURL: string | null;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const safeSrc = safeExternalPhotoUrl(photoURL);

  useEffect(() => {
    setImgFailed(false);
  }, [photoURL]);

  const dim =
    size === 'lg' ? 'w-14 h-14 text-xl' : size === 'sm' ? 'w-9 h-9 text-sm' : 'w-11 h-11 text-base';
  if (safeSrc && !imgFailed) {
    return (
      <img
        src={safeSrc}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${dim} rounded-2xl object-cover border border-white/20 shrink-0`}
      />
    );
  }
  return (
    <div
      className={`${dim} rounded-2xl bg-m3-primarySoft text-m3-primary font-extrabold flex items-center justify-center shrink-0 border border-blue-200/60`}
    >
      {(name || 'S').charAt(0).toUpperCase()}
    </div>
  );
}

function MiniSparkline({
  scores,
  maxMarks,
  stroke,
}: {
  scores: number[];
  maxMarks: number;
  stroke: string;
}) {
  if (scores.length < 2) return null;
  const w = 220;
  const h = 48;
  const padX = 6;
  const padY = 6;
  const safeMax = Math.max(1, maxMarks);
  const pts = scores.map((val, i) => ({
    x: padX + (i / (scores.length - 1)) * (w - padX * 2),
    y: padY + (1 - Math.min(1, Math.max(0, val / safeMax))) * (h - padY * 2),
  }));
  const d = buildSmoothLinePath(pts);

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-12 mt-2" aria-hidden="true">
      <path d={d} fill="none" stroke={stroke} strokeWidth="2.5" strokeLinecap="round" />
      {pts.map((p, idx) => (
        <circle key={idx} cx={p.x} cy={p.y} r="3" fill={stroke} />
      ))}
    </svg>
  );
}

export function StudentSearchModal({
  isOpen,
  initialProfileId = null,
  currentUserId = null,
  workspace = null,
  googlePhotoURL = null,
  isSignedIn,
  onClose,
  onRequestSignIn,
  onUpdateWorkspace,
}: {
  isOpen: boolean;
  initialProfileId?: string | null;
  currentUserId?: string | null;
  workspace?: StudentWorkspaceData | null;
  googlePhotoURL?: string | null;
  isSignedIn: boolean;
  onClose: () => void;
  onRequestSignIn?: () => void;
  onUpdateWorkspace?: React.Dispatch<React.SetStateAction<StudentWorkspaceData | null>>;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchingHandle, setSearchingHandle] = useState(false);
  const [searchOutcome, setSearchOutcome] = useState<
    'idle' | 'invalid' | 'not_found' | 'error'
  >('idle');
  const [lastSearchedHandle, setLastSearchedHandle] = useState<string>('');

  const [selectedProfile, setSelectedProfile] = useState<PublicStudentProfile | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [refreshingProfile, setRefreshingProfile] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'progress' | 'potential' | 'exams'>('progress');

  // Own-profile editor state
  const [editingProfile, setEditingProfile] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftHandle, setDraftHandle] = useState('');
  const [draftPhoto, setDraftPhoto] = useState<string | null>(null);
  const [draftPhotoUrlInput, setDraftPhotoUrlInput] = useState('');
  const [handleStatus, setHandleStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken' | 'mine' | 'invalid'
  >('idle');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaveMsg, setProfileSaveMsg] = useState<string | null>(null);
  const [profileEditError, setProfileEditError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setEditingProfile(false);
    setProfileSaveMsg(null);
    setProfileEditError(null);
    setHandleStatus('idle');
    setSearchOutcome('idle');
    setLastSearchedHandle('');

    if (!initialProfileId) {
      setSelectedProfile(null);
      setDetailError(null);
      setSearchQuery('');
      return;
    }

    // When opening own profile directly, render instant live preview matching public view
    if (workspace && initialProfileId === workspace.userId) {
      setLoadingDetail(false);
      setDetailError(null);
      setActiveTab('progress');
      setSelectedProfile(buildPublicProfileSnapshot(workspace));
      return;
    }

    let cancelled = false;
    setLoadingDetail(true);
    setDetailError(null);
    setActiveTab('progress');
    void fetchPublicProfileById(initialProfileId)
      .then((profile) => {
        if (cancelled) return;
        if (!profile) {
          setSelectedProfile(null);
          setDetailError('No student profile was found for this link.');
        } else {
          setSelectedProfile(profile);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setDetailError('Unable to load that student profile right now.');
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, initialProfileId, workspace?.userId]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isOwnProfile =
    selectedProfile !== null &&
    currentUserId !== null &&
    selectedProfile.userId === currentUserId;

  const handleSearchByHandle = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeHandle(searchQuery);
    setSearchQuery(cleaned);
    setDetailError(null);
    setProfileSaveMsg(null);
    if (!cleaned || !isValidHandle(cleaned)) {
      setLastSearchedHandle(cleaned);
      setSearchOutcome('invalid');
      return;
    }
    setSearchingHandle(true);
    setSearchOutcome('idle');
    setLastSearchedHandle(cleaned);
    try {
      const result = await fetchPublicProfileByHandle(cleaned);
      if (result.status === 'invalid') {
        setSearchOutcome('invalid');
      } else if (result.status === 'not_found') {
        setSearchOutcome('not_found');
      } else {
        setSelectedProfile(result.profile);
        setEditingProfile(false);
        setActiveTab('progress');
      }
    } catch {
      setSearchOutcome('error');
    } finally {
      setSearchingHandle(false);
    }
  };

  const handleRefreshProfile = async () => {
    if (!selectedProfile || refreshingProfile) return;
    if (isOwnProfile && workspace) {
      setSelectedProfile(buildPublicProfileSnapshot(workspace));
      return;
    }
    setRefreshingProfile(true);
    setDetailError(null);
    try {
      const fresh = selectedProfile.handle
        ? await fetchPublicProfileByHandle(selectedProfile.handle)
        : null;
      if (fresh && fresh.status === 'found') {
        setSelectedProfile(fresh.profile);
      } else {
        const byId = await fetchPublicProfileById(selectedProfile.userId);
        if (byId) setSelectedProfile(byId);
      }
    } catch {
      setDetailError('Could not refresh this profile right now.');
    } finally {
      setRefreshingProfile(false);
    }
  };

  const handleCopyLink = async (identifier: string) => {
    const shareUrl = buildShareProfileUrl(window.location.origin, identifier);
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedId(identifier);
      window.setTimeout(() => setCopiedId((prev) => (prev === identifier ? null : prev)), 2200);
    } catch {
      setCopiedId(null);
    }
  };

  const openEditor = () => {
    if (!selectedProfile) return;
    const currentName = workspace?.displayName || selectedProfile.displayName;
    const currentHandle = workspace?.handle ?? selectedProfile.handle ?? '';
    const currentPhoto = workspace ? workspace.photoURL : selectedProfile.photoURL;
    setDraftName(currentName);
    setDraftHandle(currentHandle);
    setDraftPhoto(currentPhoto);
    setDraftPhotoUrlInput(
      currentPhoto && !currentPhoto.startsWith('data:') ? currentPhoto : ''
    );
    setHandleStatus(currentHandle ? 'mine' : 'idle');
    setProfileEditError(null);
    setProfileSaveMsg(null);
    setEditingProfile(true);
  };

  const handleCheckHandle = async () => {
    if (!currentUserId) return;
    const trimmed = draftHandle.trim();
    if (!trimmed) {
      setHandleStatus('idle');
      return;
    }
    const normalized = normalizeHandle(trimmed);
    setDraftHandle(normalized);
    if (!isValidHandle(normalized)) {
      setHandleStatus('invalid');
      return;
    }
    setHandleStatus('checking');
    try {
      const result = await checkHandleAvailability(normalized, currentUserId);
      setHandleStatus(result);
    } catch {
      setProfileEditError('Could not check user ID availability right now.');
      setHandleStatus('idle');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProfileEditError(null);
    try {
      const compressed = await compressAvatarFile(file);
      setDraftPhoto(compressed);
      setDraftPhotoUrlInput('');
    } catch (err) {
      setProfileEditError(err instanceof Error ? err.message : 'Could not process image.');
    }
  };

  const handleApplyPhotoUrl = () => {
    const raw = draftPhotoUrlInput.trim();
    if (!raw) {
      setDraftPhoto(null);
      setProfileEditError(null);
      return;
    }
    const safe = safeExternalPhotoUrl(raw);
    if (!safe) {
      setProfileEditError('Please enter a valid https:// image URL.');
      return;
    }
    setDraftPhoto(safe);
    setProfileEditError(null);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace || !onUpdateWorkspace || savingProfile) return;
    setProfileEditError(null);
    setProfileSaveMsg(null);

    const cleanedName = draftName.trim();
    if (!cleanedName) {
      setProfileEditError('Please enter your display name.');
      return;
    }

    const normalizedHandle = normalizeHandle(draftHandle);
    setDraftHandle(normalizedHandle);
    if (!isValidHandle(normalizedHandle)) {
      setHandleStatus('invalid');
      setProfileEditError(
        'A unique user ID is required (3–30 lowercase letters, numbers, _ or -, starting with a letter or number).'
      );
      return;
    }

    // If the user typed a URL directly without clicking Apply, validate it before saving
    let photoToSave = draftPhoto;
    const urlField = draftPhotoUrlInput.trim();
    if (urlField && (!draftPhoto || !draftPhoto.startsWith('data:')) && urlField !== draftPhoto) {
      const safe = safeExternalPhotoUrl(urlField);
      if (!safe) {
        setProfileEditError('Please enter a valid https:// image URL.');
        return;
      }
      photoToSave = safe;
    }

    setSavingProfile(true);
    try {
      const saved = await persistUpdateStudentProfile({
        workspace,
        displayName: cleanedName,
        handle: normalizedHandle,
        photoURL: photoToSave,
      });

      const nextWorkspace: StudentWorkspaceData = {
        ...workspace,
        displayName: saved.displayName,
        handle: saved.handle,
        photoURL: saved.photoURL,
      };
      onUpdateWorkspace(nextWorkspace);

      const freshPublic = buildPublicProfileSnapshot(nextWorkspace);
      setSelectedProfile(freshPublic);
      setEditingProfile(false);
      setHandleStatus('mine');
      setProfileSaveMsg('Profile updated and synced.');
    } catch (err) {
      setProfileEditError(
        err instanceof Error ? err.message : 'Could not save your profile changes.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const myShareIdentifier = workspace?.handle || currentUserId;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search student profiles"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/55 backdrop-blur-sm animate-m3-enter"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[90vh] bg-m3-bg border border-m3-outline rounded-command shadow-command overflow-hidden flex flex-col">
        {/* Top Modal Header */}
        <div className="bg-m3-surface border-b border-m3-outline px-4 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {selectedProfile ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedProfile(null);
                  setEditingProfile(false);
                  setDetailError(null);
                  setProfileSaveMsg(null);
                }}
                aria-label="Back to student search"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-m3-bg hover:bg-slate-200/70 text-xs font-bold text-m3-onSurface transition cursor-pointer shrink-0"
              >
                <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
                  arrow_back
                </span>
                <span className="hidden sm:inline">Search</span>
              </button>
            ) : (
              <div className="w-9 h-9 rounded-xl bg-m3-primarySoft text-m3-primary flex items-center justify-center shrink-0">
                <span className="material-symbols-rounded text-[20px]" aria-hidden="true">
                  person_search
                </span>
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-m3-onSurface truncate">
                {selectedProfile
                  ? isOwnProfile
                    ? 'My Public Profile'
                    : selectedProfile.displayName
                  : 'Find Student by User ID'}
              </h2>
              <p className="text-[11px] sm:text-xs font-medium text-m3-onSurfaceVariant truncate">
                {selectedProfile
                  ? isOwnProfile
                    ? 'Exact view others see when searching your user ID'
                    : 'Read-only · Progress, potential & exams'
                  : 'Exact @user_id lookup only'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {!isSignedIn && onRequestSignIn && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequestSignIn();
                }}
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-m3-onSurface hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
              >
                <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                  login
                </span>
                <span>Sign In</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close student search"
              className="w-9 h-9 rounded-xl bg-m3-bg hover:bg-slate-200/70 text-m3-onSurfaceVariant hover:text-m3-onSurface flex items-center justify-center transition cursor-pointer"
            >
              <span className="material-symbols-rounded text-[20px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 flex flex-col gap-5">
          {loadingDetail && (
            <div className="py-12 flex flex-col items-center gap-3 text-m3-onSurfaceVariant">
              <span className="material-symbols-rounded text-[28px] text-m3-primary animate-spin" aria-hidden="true">
                progress_activity
              </span>
              <p className="text-sm font-semibold">Loading student profile...</p>
            </div>
          )}

          {!loadingDetail && detailError && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 flex items-center justify-between gap-3 flex-wrap">
              <p className="text-xs sm:text-sm font-semibold text-rose-700">{detailError}</p>
              <button
                type="button"
                onClick={() => setDetailError(null)}
                className="px-3 py-1.5 rounded-xl bg-white border border-rose-200 text-xs font-bold text-rose-700 cursor-pointer"
              >
                Search by User ID
              </button>
            </div>
          )}

          {/* Selected Student Public Profile View */}
          {!loadingDetail && selectedProfile && (
            <div className="flex flex-col gap-5">
              {profileSaveMsg && (
                <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-emerald-800">
                  <span className="inline-flex items-center gap-2">
                    <span className="material-symbols-rounded text-[18px] text-emerald-600" aria-hidden="true">
                      check_circle
                    </span>
                    {profileSaveMsg}
                  </span>
                  <button
                    type="button"
                    onClick={() => setProfileSaveMsg(null)}
                    className="text-emerald-700 hover:text-emerald-900 font-bold text-xs cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {/* Hero Banner */}
              <section className="command-banner-bg rounded-command text-white p-5 sm:p-6 flex flex-col gap-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Avatar
                      name={selectedProfile.displayName}
                      photoURL={selectedProfile.photoURL}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate">
                          {selectedProfile.displayName}
                        </h3>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-white/15 text-sky-200 border border-white/15">
                          {isOwnProfile ? 'Public preview' : 'Read-only'}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1 flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2">
                        {selectedProfile.handle ? (
                          <span className="font-bold text-amber-300">
                            @{selectedProfile.handle}
                          </span>
                        ) : (
                          <span className="text-slate-400">No unique user ID set</span>
                        )}
                        {selectedProfile.updatedAtIso && (
                          <>
                            <span className="hidden sm:inline text-slate-500">·</span>
                            <span>
                              Updated {formatFullAdmissionDate(selectedProfile.updatedAtIso)}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {isOwnProfile && workspace && onUpdateWorkspace && (
                      <button
                        type="button"
                        onClick={() => (editingProfile ? setEditingProfile(false) : openEditor())}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                          editingProfile
                            ? 'bg-white text-m3-onSurface'
                            : 'bg-m3-primary hover:bg-blue-600 text-white shadow-sm'
                        }`}
                      >
                        <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
                          {editingProfile ? 'close' : 'edit'}
                        </span>
                        <span>{editingProfile ? 'Close Editor' : 'Edit Profile'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleRefreshProfile()}
                      disabled={refreshingProfile}
                      aria-label="Refresh student profile"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/12 hover:bg-white/20 disabled:opacity-60 border border-white/15 text-xs font-bold text-white transition cursor-pointer"
                    >
                      <span
                        className={`material-symbols-rounded text-[16px] ${refreshingProfile ? 'animate-spin' : ''}`}
                        aria-hidden="true"
                      >
                        refresh
                      </span>
                      <span className="hidden sm:inline">{refreshingProfile ? 'Refreshing...' : 'Refresh'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopyLink(selectedProfile.handle || selectedProfile.userId)
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/12 hover:bg-white/20 border border-white/15 text-xs font-bold text-white transition cursor-pointer"
                    >
                      <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
                        {copiedId === (selectedProfile.handle || selectedProfile.userId)
                          ? 'check'
                          : 'link'}
                      </span>
                      <span>
                        {copiedId === (selectedProfile.handle || selectedProfile.userId)
                          ? 'Link Copied'
                          : 'Copy Link'}
                      </span>
                    </button>
                  </div>
                </div>

                {/* 4 KPI tiles */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-white/10">
                  <div className="rounded-2xl bg-white/10 border border-white/10 px-3.5 py-3">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-300">
                      HSC Progress
                    </span>
                    <span className="block text-2xl font-extrabold tabular-nums mt-1 text-white">
                      {selectedProfile.hscPercent}%
                    </span>
                    <span className="block text-[11px] text-slate-300 tabular-nums">
                      {selectedProfile.hscCompletedChapters}/{selectedProfile.hscTotalChapters} ch.
                    </span>
                  </div>

                  <div className="rounded-2xl bg-white/10 border border-white/10 px-3.5 py-3">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-300">
                      College Syllabus
                    </span>
                    <span className="block text-2xl font-extrabold tabular-nums mt-1 text-white">
                      {selectedProfile.collegeSyllabusTotal > 0
                        ? `${selectedProfile.collegeSyllabusPercent}%`
                        : '—'}
                    </span>
                    <span className="block text-[11px] text-slate-300 truncate">
                      {selectedProfile.collegeSyllabusName || 'No exam scheduled'}
                    </span>
                  </div>

                  {(() => {
                    const isFail = selectedProfile.potentialGrade === 'F';
                    const isGolden =
                      Boolean(selectedProfile.potentialIsGolden) &&
                      selectedProfile.potentialGrade === 'A+';
                    return (
                      <div className="rounded-2xl bg-white/10 border border-white/10 px-3.5 py-3">
                        <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-300">
                          Potential Mark
                        </span>
                        <span
                          className={`block text-2xl font-extrabold tabular-nums mt-1 ${
                            isFail ? 'text-rose-300' : isGolden ? 'text-amber-200' : 'text-amber-300'
                          }`}
                        >
                          {selectedProfile.potentialTotal !== null
                            ? `${selectedProfile.potentialTotal}/${selectedProfile.potentialMaxTotal}`
                            : '—'}
                        </span>
                        <span className="block text-[11px] text-slate-300">
                          {isGolden
                            ? `Golden A+ · GPA ${selectedProfile.potentialGpa}`
                            : `Grade ${selectedProfile.potentialGrade} · GPA ${selectedProfile.potentialGpa}`}
                        </span>
                      </div>
                    );
                  })()}

                  <div className="rounded-2xl bg-white/10 border border-white/10 px-3.5 py-3">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-300">
                      Mock Exams
                    </span>
                    <span className="block text-2xl font-extrabold tabular-nums mt-1 text-emerald-300">
                      {selectedProfile.medicalExamCount + selectedProfile.duExamCount}
                    </span>
                    <span className="block text-[11px] text-slate-300">
                      Med {selectedProfile.medicalExamCount} · DU {selectedProfile.duExamCount}
                    </span>
                  </div>
                </div>
              </section>

              {/* Inline Edit Profile Form (owner only) */}
              {isOwnProfile && editingProfile && (
                <form
                  onSubmit={(e) => void handleSaveProfile(e)}
                  className="animate-m3-enter bg-m3-surface rounded-command border border-m3-outline shadow-surface p-5 sm:p-6 flex flex-col gap-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="text-base font-extrabold text-m3-onSurface">
                        Edit Profile Identity
                      </h4>
                      <p className="text-xs text-m3-onSurfaceVariant">
                        Changes update your header icon, public profile, and shareable link.
                      </p>
                    </div>
                  </div>

                  {/* Avatar picker */}
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl bg-slate-50/80 border border-m3-outline/80">
                    <Avatar name={draftName || selectedProfile.displayName} photoURL={draftPhoto} size="lg" />
                    <div className="flex-1 flex flex-col gap-2.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={(e) => void handleFileUpload(e)}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-m3-onSurface hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
                        >
                          <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                            upload
                          </span>
                          <span>Upload Photo</span>
                        </button>
                        {googlePhotoURL && (
                          <button
                            type="button"
                            onClick={() => {
                              setDraftPhoto(safeExternalPhotoUrl(googlePhotoURL));
                              setDraftPhotoUrlInput(googlePhotoURL);
                              setProfileEditError(null);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-white border border-m3-outline text-xs font-bold text-m3-onSurface hover:bg-slate-100 transition cursor-pointer"
                          >
                            Use Google Photo
                          </button>
                        )}
                        {draftPhoto && (
                          <button
                            type="button"
                            onClick={() => {
                              setDraftPhoto(null);
                              setDraftPhotoUrlInput('');
                            }}
                            className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition cursor-pointer"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="url"
                          value={draftPhotoUrlInput}
                          onChange={(e) => setDraftPhotoUrlInput(e.target.value)}
                          placeholder="Or paste an https:// image URL..."
                          aria-label="Profile picture image URL"
                          className="flex-1 min-w-0 rounded-xl bg-white border border-m3-outline px-3 py-1.5 text-xs font-medium text-m3-onSurface focus:outline-none focus:border-m3-primary"
                        />
                        <button
                          type="button"
                          onClick={handleApplyPhotoUrl}
                          className="px-3 py-1.5 rounded-xl bg-m3-primarySoft text-m3-primary text-xs font-bold hover:bg-blue-100 transition cursor-pointer shrink-0"
                        >
                          Apply
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Name & Unique User ID */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                        Display Name
                      </span>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        placeholder="Your full name"
                        className="rounded-xl bg-slate-50 border border-m3-outline px-3.5 py-2.5 text-sm font-semibold text-m3-onSurface focus:outline-none focus:border-m3-primary"
                      />
                    </label>

                    <div className="flex flex-col gap-1.5">
                      <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                        Unique User ID <span className="text-rose-600">*</span>
                      </span>
                      <div className="flex items-center gap-2">
                        <div className="relative flex-1 min-w-0">
                          <span
                            className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400 pointer-events-none"
                            aria-hidden="true"
                          >
                            @
                          </span>
                          <input
                            type="text"
                            required
                            maxLength={30}
                            value={draftHandle}
                            onChange={(e) => {
                              setDraftHandle(e.target.value);
                              setHandleStatus('idle');
                            }}
                            placeholder="rahim_07"
                            aria-label="Unique user ID"
                            className="w-full rounded-xl bg-slate-50 border border-m3-outline pl-7 pr-3 py-2.5 text-sm font-semibold text-m3-onSurface focus:outline-none focus:border-m3-primary"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCheckHandle()}
                          disabled={handleStatus === 'checking' || !draftHandle.trim()}
                          className="px-3.5 py-2.5 rounded-xl bg-m3-bg border border-m3-outline text-xs font-bold text-m3-onSurface hover:bg-slate-200/70 disabled:opacity-50 transition cursor-pointer shrink-0"
                        >
                          {handleStatus === 'checking' ? '...' : 'Check'}
                        </button>
                      </div>
                      <span
                        className={`text-[11px] font-semibold ${
                          handleStatus === 'available' || handleStatus === 'mine'
                            ? 'text-emerald-700'
                            : handleStatus === 'taken' || handleStatus === 'invalid'
                            ? 'text-rose-600'
                            : 'text-m3-onSurfaceVariant'
                        }`}
                      >
                        {handleStatus === 'available'
                          ? 'Available! Save to claim this unique ID.'
                          : handleStatus === 'mine'
                          ? 'This is your current unique ID.'
                          : handleStatus === 'taken'
                          ? 'Already taken by another student.'
                          : handleStatus === 'invalid'
                          ? 'Use 3–30 lowercase letters, numbers, _ or -.'
                          : '3–30 chars: lowercase letters, numbers, _ or -.'}
                      </span>
                    </div>
                  </div>

                  {profileEditError && (
                    <div
                      role="alert"
                      className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
                    >
                      {profileEditError}
                    </div>
                  )}

                  <div className="flex items-center justify-end gap-2.5">
                    <button
                      type="button"
                      onClick={() => setEditingProfile(false)}
                      disabled={savingProfile}
                      className="px-4 py-2 rounded-xl border border-m3-outline bg-white text-xs sm:text-sm font-semibold text-m3-onSurfaceVariant hover:text-m3-onSurface cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingProfile || handleStatus === 'taken'}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-m3-primary hover:bg-blue-700 disabled:opacity-60 text-white text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer"
                    >
                      <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
                        save
                      </span>
                      <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Section Tabs */}
              <div
                role="tablist"
                aria-label="Profile sections"
                className="grid grid-cols-3 sm:inline-flex items-center p-1 rounded-full bg-m3-surface border border-m3-outline w-full sm:w-auto self-start"
              >
                {[
                  { id: 'progress' as const, label: 'Progress', shortLabel: 'Progress', icon: 'menu_book' },
                  { id: 'potential' as const, label: 'Potential Marks', shortLabel: 'Potential', icon: 'insights' },
                  { id: 'exams' as const, label: 'Exam Results', shortLabel: 'Exams', icon: 'event_note' },
                ].map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      role="tab"
                      type="button"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-3.5 py-1.5 rounded-full text-[11px] sm:text-sm font-bold transition cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-m3-onSurface text-white shadow-sm'
                          : 'text-m3-onSurfaceVariant hover:text-m3-onSurface'
                      }`}
                    >
                      <span className="material-symbols-rounded text-[15px] sm:text-[16px]" aria-hidden="true">
                        {tab.icon}
                      </span>
                      <span className="sm:hidden">{tab.shortLabel}</span>
                      <span className="hidden sm:inline">{tab.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Progress Tab */}
              {activeTab === 'progress' && (
                <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {selectedProfile.subjects.map((sub) => {
                    const meta = getSubjectMetaById(sub.subjectId);
                    return (
                      <div
                        key={sub.subjectId}
                        className="bg-m3-surface rounded-2xl border border-m3-outline p-4 flex flex-col gap-2.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-xs sm:text-sm font-bold text-m3-onSurface leading-snug">
                            {sub.name}
                          </span>
                          <span
                            className="text-xs font-extrabold tabular-nums shrink-0"
                            style={{ color: meta.accentColor }}
                          >
                            {sub.percent}%
                          </span>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{ width: `${sub.percent}%`, backgroundColor: meta.accentColor }}
                          />
                        </div>
                        <span className="text-[11px] font-medium text-m3-onSurfaceVariant tabular-nums">
                          {sub.completed}/{sub.total} chapters completed
                        </span>
                      </div>
                    );
                  })}
                </section>
              )}

              {/* Potential Marks Tab (Official Bangladesh HSC Evaluation) */}
              {activeTab === 'potential' && (() => {
                const fourthKey: FourthSubjectKey =
                  selectedProfile.potentialFourthSubject === 'higher-math'
                    ? 'higher-math'
                    : 'biology';
                const paperRecords: PotentialMarkPaperRecord[] =
                  UNIVERSAL_ACADEMIC_DATA.subjects.map((sub) => {
                    const entry = selectedProfile.subjects.find(
                      (s) => s.subjectId === sub.subjectId
                    );
                    const marks = entry?.marks ?? null;
                    const currentMark =
                      typeof entry?.currentMark === 'number' ? entry.currentMark : null;
                    return {
                      subjectId: sub.subjectId,
                      previousMark: null,
                      currentMark,
                      targetMark: null,
                      marks,
                      prevMarks: null,
                      status: currentMark !== null || marks ? 'assessed' : 'unassessed',
                      history: [],
                      lastAssessedWeekIso: null,
                    };
                  });
                const paperById = new Map(paperRecords.map((p) => [p.subjectId, p]));
                const overall = computeOverallHSC(paperRecords, fourthKey);
                const isGolden =
                  overall.isGolden ||
                  (Boolean(selectedProfile.potentialIsGolden) &&
                    selectedProfile.potentialGrade === 'A+');
                const gradeLabel = overall.finalGrade !== '—' ? overall.finalGrade : selectedProfile.potentialGrade;
                const gpaLabel = overall.finalGpa ?? selectedProfile.potentialGpa;
                const resultBadgeText = overall.examFailed || gradeLabel === 'F'
                  ? 'FAIL · GPA 0.00'
                  : isGolden
                  ? 'GOLDEN A+ · GPA 5.00'
                  : overall.finalGpa !== null
                  ? `PASS · ${gradeLabel} · GPA ${gpaLabel}`
                  : overall.assessedPaperCount > 0
                  ? `${overall.assessedPaperCount}/13 papers entered`
                  : 'Not assessed yet';
                const resultBadgeClass = overall.examFailed || gradeLabel === 'F'
                  ? 'bg-rose-50 text-rose-700 border-rose-200'
                  : isGolden
                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                  : overall.finalGpa !== null
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-200';

                return (
                  <section className="flex flex-col gap-3">
                    {/* Summary Header */}
                    <div className="bg-m3-surface rounded-command border border-m3-outline p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-4">
                        <div>
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-m3-onSurfaceVariant">
                            Total Marks
                          </span>
                          <span className="block text-xl font-extrabold tabular-nums text-m3-onSurface">
                            {overall.assessedPaperCount > 0
                              ? `${overall.grandTotal}/${UNIVERSAL_ACADEMIC_DATA.maxTotalMarks}`
                              : selectedProfile.potentialTotal !== null
                              ? `${selectedProfile.potentialTotal}/${selectedProfile.potentialMaxTotal}`
                              : '—'}
                          </span>
                        </div>
                        <div className="h-8 w-px bg-m3-outline hidden sm:block" />
                        <div>
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-m3-onSurfaceVariant">
                            Papers
                          </span>
                          <span className="block text-sm font-bold tabular-nums text-m3-onSurface">
                            {overall.assessedPaperCount}/13
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-m3-onSurfaceVariant">
                            4th Subject
                          </span>
                          <span className="block text-sm font-bold text-m3-onSurface">
                            {fourthKey === 'higher-math' ? 'Higher Math' : 'Biology'}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center px-3 py-1.5 rounded-full border text-xs font-extrabold tabular-nums ${resultBadgeClass}`}
                      >
                        {resultBadgeText}
                      </span>
                    </div>

                    {/* Official 7-Subject Combined Table */}
                    <div className="bg-m3-surface rounded-command border border-m3-outline overflow-hidden">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-m3-outline text-[10px] font-bold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                              <th className="px-4 py-3">Subject &amp; Papers</th>
                              <th className="px-4 py-3 text-right">Total</th>
                              <th className="px-4 py-3 text-right">Grade</th>
                              <th className="px-4 py-3 text-right">GP</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-m3-outline/70 text-xs sm:text-sm">
                            {overall.results.map((res) => {
                              const isFourth = res.key === fourthKey;
                              return (
                                <tr key={res.key} className="align-top">
                                  <td className="px-4 py-3">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-bold text-m3-onSurface">
                                        {res.name}
                                      </span>
                                      {isFourth && (
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                                          4th
                                        </span>
                                      )}
                                      {res.status === 'fail' && (
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-[10px] font-bold text-rose-700">
                                          Component Fail
                                        </span>
                                      )}
                                    </div>

                                    <div className="mt-1.5 flex flex-col gap-1">
                                      {res.paperIds.map((pid) => {
                                        const def = getPaperDef(pid);
                                        const p = paperById.get(pid);
                                        if (!def || !p) return null;
                                        const pTotal = getPaperTotal(p);
                                        const hasParts = Boolean(
                                          p.marks && hasEnteredBreakdown(pid, p.marks)
                                        );
                                        return (
                                          <div
                                            key={pid}
                                            className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-m3-onSurfaceVariant"
                                          >
                                            <span className="font-semibold text-slate-600">
                                              {def.paper || def.title}:
                                            </span>
                                            {hasParts ? (
                                              <>
                                                {def.parts.map((part) => {
                                                  const val = p.marks?.[part.key];
                                                  const isFailPart =
                                                    typeof val === 'number' && val < part.pass;
                                                  return (
                                                    <span
                                                      key={part.key}
                                                      className={`tabular-nums ${
                                                        isFailPart
                                                          ? 'font-bold text-rose-700'
                                                          : 'text-slate-700'
                                                      }`}
                                                    >
                                                      {part.label} {val ?? '—'}/{part.max}
                                                    </span>
                                                  );
                                                })}
                                                {def.hasPractical && (
                                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-700 tabular-nums">
                                                    Prac {UNIVERSAL_PRACTICAL}/{PRACTICAL_MAX}
                                                  </span>
                                                )}
                                                <span className="font-bold text-m3-onSurface tabular-nums">
                                                  = {pTotal}/100
                                                </span>
                                              </>
                                            ) : pTotal !== null ? (
                                              <span className="font-bold text-m3-onSurface tabular-nums">
                                                {pTotal}/100
                                              </span>
                                            ) : (
                                              <span className="text-slate-400">—</span>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>

                                    {res.failReasons.length > 0 && (
                                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                                        {res.failReasons.map((reason) => (
                                          <span
                                            key={reason}
                                            className="inline-flex items-center px-2 py-0.5 rounded-md bg-rose-50 border border-rose-200 text-[10px] font-semibold text-rose-700"
                                          >
                                            {reason}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-right font-extrabold tabular-nums text-m3-onSurface whitespace-nowrap">
                                    {res.total !== null ? `${res.total}/${res.maxMarks}` : '—'}
                                  </td>
                                  <td
                                    className={`px-4 py-3 text-right font-extrabold whitespace-nowrap ${
                                      res.status === 'fail'
                                        ? 'text-rose-700'
                                        : res.grade === 'A+'
                                        ? 'text-emerald-700'
                                        : 'text-m3-onSurface'
                                    }`}
                                  >
                                    {res.grade}
                                  </td>
                                  <td
                                    className={`px-4 py-3 text-right font-bold tabular-nums whitespace-nowrap ${
                                      res.status === 'fail'
                                        ? 'text-rose-700'
                                        : 'text-m3-onSurfaceVariant'
                                    }`}
                                  >
                                    {res.gp !== null ? res.gp.toFixed(2) : '—'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </section>
                );
              })()}

              {/* Exam Results Tab */}
              {activeTab === 'exams' && (
                <div className="flex flex-col gap-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Medical Track */}
                    <div className="bg-m3-surface rounded-command border border-m3-outline p-5 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-2 text-emerald-700">
                          <span className="material-symbols-rounded text-[20px]" aria-hidden="true">
                            medical_services
                          </span>
                          <h4 className="text-sm sm:text-base font-extrabold text-m3-onSurface">
                            Medical Admission
                          </h4>
                        </div>
                        <span className="text-[11px] font-bold text-m3-onSurfaceVariant tabular-nums">
                          {selectedProfile.medicalExamCount} mock{selectedProfile.medicalExamCount === 1 ? '' : 's'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 mt-1">
                        <div className="rounded-xl bg-emerald-50/70 border border-emerald-100 px-3 py-2">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                            Latest Score
                          </span>
                          <span className="block text-lg font-extrabold tabular-nums text-m3-onSurface">
                            {selectedProfile.medicalLatestMarks !== null
                              ? `${selectedProfile.medicalLatestMarks}/${selectedProfile.medicalMaxMarks}`
                              : '—'}
                          </span>
                        </div>
                        <div className="rounded-xl bg-slate-50 border border-m3-outline/80 px-3 py-2">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-m3-onSurfaceVariant">
                            Average
                          </span>
                          <span className="block text-lg font-extrabold tabular-nums text-m3-onSurface">
                            {selectedProfile.medicalAverageMarks !== null
                              ? `${selectedProfile.medicalAverageMarks}/${selectedProfile.medicalMaxMarks}`
                              : '—'}
                          </span>
                        </div>
                      </div>
                      <p className="text-[11px] font-medium text-m3-onSurfaceVariant mt-1">
                        Next exam: {selectedProfile.medicalNextDate ? formatFullAdmissionDate(selectedProfile.medicalNextDate) : 'Not scheduled'}
                      </p>
                      <MiniSparkline
                        scores={selectedProfile.medicalRecentMarks}
                        maxMarks={selectedProfile.medicalMaxMarks}
                        stroke="#059669"
                      />
                    </div>

                    {/* Dhaka University Track */}
                    <div className="bg-m3-surface rounded-command border border-m3-outline p-5 flex flex-col gap-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-2 text-blue-700">
                          <span className="material-symbols-rounded text-[20px]" aria-hidden="true">
                            account_balance
                          </span>
                          <h4 className="text-sm sm:text-base font-extrabold text-m3-onSurface">
                            Dhaka University
                          </h4>
                        </div>
                        <span className="text-[11px] font-bold text-m3-onSurfaceVariant tabular-nums">
                          {selectedProfile.duExamCount} mock{selectedProfile.duExamCount === 1 ? '' : 's'}
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 mt-1">
                        <div className="rounded-xl bg-blue-50/70 border border-blue-100 px-3 py-2">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-blue-700">
                            Latest Score
                          </span>
                          <span className="block text-lg font-extrabold tabular-nums text-m3-onSurface">
                            {selectedProfile.duLatestMarks !== null
                              ? `${selectedProfile.duLatestMarks}/${selectedProfile.duMaxMarks}`
                              : '—'}
                          </span>
                        </div>
                        <div className="rounded-xl bg-slate-50 border border-m3-outline/80 px-3 py-2">
                          <span className="block text-[10px] font-bold uppercase tracking-wider text-m3-onSurfaceVariant">
                            Average
                          </span>
                          <span className="block text-lg font-extrabold tabular-nums text-m3-onSurface">
                            {selectedProfile.duAverageMarks !== null
                              ? `${selectedProfile.duAverageMarks}/${selectedProfile.duMaxMarks}`
                              : '—'}
                          </span>
                        </div>
                      </div>
                      <p className="text-[11px] font-medium text-m3-onSurfaceVariant mt-1">
                        Next exam: {selectedProfile.duNextDate ? formatFullAdmissionDate(selectedProfile.duNextDate) : 'Not scheduled'}
                      </p>
                      <MiniSparkline
                        scores={selectedProfile.duRecentMarks}
                        maxMarks={selectedProfile.duMaxMarks}
                        stroke="#1D4ED8"
                      />
                    </div>
                  </div>

                  {/* College Exams List */}
                  <div className="bg-m3-surface rounded-command border border-m3-outline p-5 flex flex-col gap-3">
                    <h4 className="text-sm sm:text-base font-extrabold text-m3-onSurface">
                      College Exams
                    </h4>
                    {selectedProfile.collegeExams.length === 0 ? (
                      <p className="text-xs sm:text-sm text-m3-onSurfaceVariant">
                        No college exams added yet.
                      </p>
                    ) : (
                      <div className="flex flex-col divide-y divide-m3-outline/70">
                        {selectedProfile.collegeExams.map((ex, idx) => (
                          <div
                            key={`${ex.name}-${ex.date}-${idx}`}
                            className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <span className="block text-sm font-bold text-m3-onSurface truncate">
                                {ex.name}
                              </span>
                              <span className="block text-xs text-m3-onSurfaceVariant">
                                {formatShortAdmissionDate(ex.date)} · {ex.completed}/{ex.total} ch.
                              </span>
                            </div>
                            <span className="px-2.5 py-1 rounded-full bg-m3-primarySoft text-m3-primary text-xs font-extrabold tabular-nums shrink-0">
                              {ex.total > 0 ? `${ex.percent}%` : '—'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Exact User ID Search View (no account listing) */}
          {!loadingDetail && !selectedProfile && (
            <div className="flex flex-col gap-4">
              <form
                onSubmit={(e) => void handleSearchByHandle(e)}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
              >
                <div className="relative flex-1 min-w-0">
                  <span
                    className="text-sm font-bold text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  >
                    @
                  </span>
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      if (searchOutcome !== 'idle') setSearchOutcome('idle');
                    }}
                    placeholder="Enter exact user_id (e.g. rahim_2028)"
                    aria-label="Enter exact student user ID"
                    autoFocus
                    maxLength={31}
                    className="w-full pl-8 pr-4 py-2.5 rounded-2xl bg-m3-surface border border-m3-outline text-sm font-semibold text-m3-onSurface placeholder:font-medium placeholder:text-slate-400 focus:outline-none focus:border-m3-primary shadow-sm"
                  />
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="submit"
                    disabled={searchingHandle || !searchQuery.trim()}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-2xl bg-m3-onSurface hover:bg-slate-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold transition cursor-pointer whitespace-nowrap"
                  >
                    <span className="material-symbols-rounded text-[17px]" aria-hidden="true">
                      search
                    </span>
                    <span>{searchingHandle ? 'Searching...' : 'Search'}</span>
                  </button>
                  {myShareIdentifier && (
                    <button
                      type="button"
                      onClick={() => void handleCopyLink(myShareIdentifier)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-m3-primarySoft hover:bg-blue-100/80 text-m3-primary text-xs font-bold transition cursor-pointer whitespace-nowrap"
                    >
                      <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
                        {copiedId === myShareIdentifier ? 'check' : 'share'}
                      </span>
                      <span>{copiedId === myShareIdentifier ? 'Copied' : 'My Link'}</span>
                    </button>
                  )}
                </div>
              </form>

              {searchingHandle && (
                <div className="py-12 flex flex-col items-center gap-2.5 text-m3-onSurfaceVariant">
                  <span className="material-symbols-rounded text-[28px] text-m3-primary animate-spin" aria-hidden="true">
                    progress_activity
                  </span>
                  <span className="text-xs sm:text-sm font-semibold">
                    Looking up @{lastSearchedHandle}...
                  </span>
                </div>
              )}

              {!searchingHandle && searchOutcome === 'error' && (
                <div role="alert" className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-700">
                  Could not search right now. Please check your connection and try again.
                </div>
              )}

              {!searchingHandle && searchOutcome === 'invalid' && (
                <div role="alert" className="rounded-2xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs sm:text-sm font-semibold text-amber-800">
                  Enter a valid user ID: 3–30 lowercase letters, numbers, underscores (_), or hyphens (-), starting with a letter or number.
                </div>
              )}

              {!searchingHandle && searchOutcome === 'not_found' && (
                <div className="bg-m3-surface rounded-command border border-m3-outline p-9 sm:p-10 text-center flex flex-col items-center gap-2">
                  <span className="material-symbols-rounded text-[36px] text-slate-300" aria-hidden="true">
                    person_off
                  </span>
                  <h3 className="text-base font-extrabold text-m3-onSurface">
                    No account found for @{lastSearchedHandle}
                  </h3>
                  <p className="text-xs sm:text-sm text-m3-onSurfaceVariant max-w-md">
                    Double-check the exact spelling of the student&apos;s unique user ID. Accounts are private and cannot be browsed.
                  </p>
                </div>
              )}

              {!searchingHandle && searchOutcome === 'idle' && (
                <div className="bg-m3-surface rounded-command border border-m3-outline p-9 sm:p-12 text-center flex flex-col items-center gap-2.5">
                  <div className="w-12 h-12 rounded-2xl bg-m3-primarySoft text-m3-primary flex items-center justify-center mb-1">
                    <span className="material-symbols-rounded text-[26px]" aria-hidden="true">
                      manage_search
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-extrabold text-m3-onSurface">
                    Search by exact unique user ID
                  </h3>
                  <p className="text-xs sm:text-sm text-m3-onSurfaceVariant max-w-md leading-relaxed">
                    Student accounts are hidden from browsing for privacy. Enter a classmate&apos;s exact <span className="font-bold text-m3-onSurface">@user_id</span> above to view their read-only progress, potential marks, and exam results.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
