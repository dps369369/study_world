import { useEffect, useRef, useState } from 'react';
import { getSubjectMetaById } from '../data/universalData';
import {
  checkHandleAvailability,
  fetchPublicProfileById,
  fetchPublicProfilesDirectory,
  persistUpdateStudentProfile,
} from '../services/studyWorldStore';
import type { PublicStudentProfile, StudentWorkspaceData } from '../types/studyWorld';
import { compressAvatarFile } from '../utils/avatar';
import {
  buildSmoothLinePath,
  formatFullAdmissionDate,
  formatShortAdmissionDate,
} from '../utils/calculations';
import {
  buildPublicProfileSnapshot,
  buildShareProfileUrl,
  filterPublicProfiles,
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
  const [profiles, setProfiles] = useState<PublicStudentProfile[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedProfile, setSelectedProfile] = useState<PublicStudentProfile | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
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

  const loadDirectory = async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const list = await fetchPublicProfilesDirectory();
      setProfiles(list);
    } catch {
      setListError('Could not load student profiles right now. Please try again.');
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    void loadDirectory();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setEditingProfile(false);
    setProfileSaveMsg(null);
    setProfileEditError(null);
    setHandleStatus('idle');

    if (!initialProfileId) {
      setSelectedProfile(null);
      setDetailError(null);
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
          setDetailError('No public student profile was found for this link.');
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

  const filteredProfiles = filterPublicProfiles(profiles, searchQuery);
  const isOwnProfile =
    selectedProfile !== null &&
    currentUserId !== null &&
    selectedProfile.userId === currentUserId;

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

    const normalizedHandle = draftHandle.trim() ? normalizeHandle(draftHandle) : '';
    if (normalizedHandle && !isValidHandle(normalizedHandle)) {
      setHandleStatus('invalid');
      setProfileEditError(
        'User ID must be 3–30 lowercase letters, numbers, _ or -, starting with a letter or number.'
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
      setProfiles((prev) => {
        const exists = prev.some((p) => p.userId === freshPublic.userId);
        return exists
          ? prev.map((p) => (p.userId === freshPublic.userId ? freshPublic : p))
          : [freshPublic, ...prev];
      });
      setEditingProfile(false);
      setHandleStatus(saved.handle ? 'mine' : 'idle');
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
                  : 'Search Student Profiles'}
              </h2>
              <p className="text-[11px] sm:text-xs font-medium text-m3-onSurfaceVariant truncate">
                {selectedProfile
                  ? isOwnProfile
                    ? 'Exact view others see when searching your profile'
                    : 'Read-only · Progress, potential & exams'
                  : 'Progress, potential marks & exam results'}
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
                Browse Directory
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

                  <div className="rounded-2xl bg-white/10 border border-white/10 px-3.5 py-3">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-300">
                      Potential Mark
                    </span>
                    <span className="block text-2xl font-extrabold tabular-nums mt-1 text-amber-300">
                      {selectedProfile.potentialTotal !== null
                        ? `${selectedProfile.potentialTotal}/${selectedProfile.potentialMaxTotal}`
                        : '—'}
                    </span>
                    <span className="block text-[11px] text-slate-300">
                      Grade {selectedProfile.potentialGrade} · GPA {selectedProfile.potentialGpa}
                    </span>
                  </div>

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
                        Unique User ID (Optional)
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

              {/* Potential Marks Tab */}
              {activeTab === 'potential' && (
                <section className="bg-m3-surface rounded-command border border-m3-outline overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-m3-outline text-[10px] font-bold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                          <th className="px-4 py-3">Paper</th>
                          <th className="px-4 py-3 text-right">Current</th>
                          <th className="px-4 py-3 text-right">Target</th>
                          <th className="px-4 py-3 text-right">Gap</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-m3-outline/70 text-xs sm:text-sm">
                        {selectedProfile.subjects.map((sub) => {
                          const hasMark = sub.currentMark !== null;
                          const hasTarget = sub.targetMark !== null;
                          const gap =
                            hasMark && hasTarget
                              ? (sub.currentMark as number) - (sub.targetMark as number)
                              : null;
                          return (
                            <tr key={sub.subjectId}>
                              <td className="px-4 py-3 font-semibold text-m3-onSurface">
                                {sub.name}
                              </td>
                              <td className="px-4 py-3 text-right font-extrabold tabular-nums text-m3-onSurface">
                                {hasMark ? `${sub.currentMark}/100` : '—'}
                              </td>
                              <td className="px-4 py-3 text-right font-semibold tabular-nums text-m3-onSurfaceVariant">
                                {hasTarget ? `${sub.targetMark}/100` : '—'}
                              </td>
                              <td
                                className={`px-4 py-3 text-right font-bold tabular-nums ${
                                  gap === null
                                    ? 'text-m3-onSurfaceVariant'
                                    : gap >= 0
                                    ? 'text-emerald-700'
                                    : 'text-amber-700'
                                }`}
                              >
                                {gap === null ? '—' : gap >= 0 ? `+${gap}` : `${gap}`}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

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

          {/* Search Directory List View */}
          {!loadingDetail && !selectedProfile && (
            <>
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <div className="flex items-center gap-2 flex-1 min-w-0">
                  <label className="relative flex-1 min-w-0">
                    <span
                      className="material-symbols-rounded text-[19px] text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    >
                      search
                    </span>
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search by name or @user_id..."
                      aria-label="Search student by name or user ID"
                      className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-m3-surface border border-m3-outline text-sm font-medium text-m3-onSurface placeholder:text-slate-400 focus:outline-none focus:border-m3-primary shadow-sm"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => void loadDirectory()}
                    disabled={loadingList}
                    aria-label="Refresh student directory"
                    className="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-m3-surface border border-m3-outline text-m3-onSurfaceVariant hover:text-m3-onSurface transition cursor-pointer shrink-0"
                  >
                    <span
                      className={`material-symbols-rounded text-[19px] ${loadingList ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    >
                      refresh
                    </span>
                  </button>
                </div>
                {myShareIdentifier && (
                  <button
                    type="button"
                    onClick={() => void handleCopyLink(myShareIdentifier)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-m3-primarySoft hover:bg-blue-100/80 text-m3-primary text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
                      {copiedId === myShareIdentifier ? 'check' : 'share'}
                    </span>
                    <span>{copiedId === myShareIdentifier ? 'Link Copied' : 'Copy My Link'}</span>
                  </button>
                )}
              </div>

              {listError && (
                <div role="alert" className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm font-semibold text-rose-700">
                  {listError}
                </div>
              )}

              {loadingList && (
                <div className="py-10 flex flex-col items-center gap-2 text-m3-onSurfaceVariant">
                  <span className="material-symbols-rounded text-[26px] text-m3-primary animate-spin" aria-hidden="true">
                    progress_activity
                  </span>
                  <span className="text-xs font-semibold">Loading student profiles...</span>
                </div>
              )}

              {!loadingList && !listError && filteredProfiles.length === 0 && (
                <div className="bg-m3-surface rounded-command border border-m3-outline p-10 text-center flex flex-col items-center gap-2">
                  <span className="material-symbols-rounded text-[36px] text-slate-300" aria-hidden="true">
                    group
                  </span>
                  <h3 className="text-base font-extrabold text-m3-onSurface">
                    {searchQuery.trim() ? 'No matching students found' : 'No public profiles yet'}
                  </h3>
                  <p className="text-xs sm:text-sm text-m3-onSurfaceVariant max-w-md">
                    {searchQuery.trim()
                      ? 'Try searching by another name or unique @user_id.'
                      : 'Sign in with Google to create your workspace — your progress, potential marks, and exam results will appear here automatically.'}
                  </p>
                </div>
              )}

              {!loadingList && !listError && filteredProfiles.length > 0 && (
                <div className="flex flex-col gap-2.5">
                  {filteredProfiles.map((profile) => {
                    const isSelf = currentUserId !== null && profile.userId === currentUserId;
                    return (
                      <button
                        key={profile.userId}
                        type="button"
                        onClick={() => {
                          setSelectedProfile(profile);
                          setEditingProfile(false);
                          setProfileSaveMsg(null);
                          setActiveTab('progress');
                        }}
                        className="w-full text-left bg-m3-surface hover:border-m3-primary/50 rounded-2xl border border-m3-outline p-4 shadow-sm hover:shadow-md transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar name={profile.displayName} photoURL={profile.photoURL} size="sm" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-sm font-extrabold text-m3-onSurface truncate">
                                {profile.displayName}
                              </span>
                              {profile.handle && (
                                <span className="text-[11px] font-bold text-m3-primary">
                                  @{profile.handle}
                                </span>
                              )}
                              {isSelf && (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-m3-primarySoft text-m3-primary">
                                  You
                                </span>
                              )}
                            </div>
                            <span className="block text-[11px] font-medium text-m3-onSurfaceVariant truncate">
                              {profile.hscCompletedChapters}/{profile.hscTotalChapters} chapters ·{' '}
                              {profile.potentialAssessedCount}/13 assessed
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between sm:justify-end gap-3 sm:gap-4 shrink-0 pl-12 sm:pl-0">
                          <div className="text-left sm:text-right">
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-m3-onSurfaceVariant">
                              HSC
                            </span>
                            <span className="block text-sm font-extrabold tabular-nums text-m3-primary">
                              {profile.hscPercent}%
                            </span>
                          </div>
                          <div className="text-left sm:text-right">
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-m3-onSurfaceVariant">
                              Potential
                            </span>
                            <span className="block text-sm font-extrabold tabular-nums text-m3-onSurface">
                              {profile.potentialTotal !== null ? profile.potentialTotal : '—'}
                            </span>
                          </div>
                          <div className="text-left sm:text-right">
                            <span className="block text-[10px] font-bold uppercase tracking-wider text-m3-onSurfaceVariant">
                              Exams
                            </span>
                            <span className="block text-sm font-extrabold tabular-nums text-emerald-700">
                              {profile.medicalExamCount + profile.duExamCount}
                            </span>
                          </div>
                          <span className="material-symbols-rounded text-[19px] text-slate-400" aria-hidden="true">
                            chevron_right
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
