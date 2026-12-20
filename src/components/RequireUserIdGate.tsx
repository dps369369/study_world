import { useState } from 'react';
import {
  checkHandleAvailability,
  persistUpdateStudentProfile,
} from '../services/studyWorldStore';
import type { StudentWorkspaceData } from '../types/studyWorld';
import {
  isValidHandle,
  normalizeHandle,
  safeExternalPhotoUrl,
} from '../utils/publicProfile';

export function RequireUserIdGate({
  workspace,
  googlePhotoURL,
  onComplete,
  onSignOut,
}: {
  workspace: StudentWorkspaceData;
  googlePhotoURL: string | null;
  onComplete: (nextWorkspace: StudentWorkspaceData) => void;
  onSignOut: () => void;
}) {
  const [displayName, setDisplayName] = useState(workspace.displayName || '');
  const [handleInput, setHandleInput] = useState('');
  const [handleStatus, setHandleStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken' | 'mine' | 'invalid'
  >('idle');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const previewPhoto = safeExternalPhotoUrl(workspace.photoURL || googlePhotoURL);

  const handleCheck = async () => {
    const trimmed = handleInput.trim();
    if (!trimmed) {
      setHandleStatus('invalid');
      setError('Please enter a unique user ID to check.');
      return;
    }
    const normalized = normalizeHandle(trimmed);
    setHandleInput(normalized);
    setError(null);
    if (!isValidHandle(normalized)) {
      setHandleStatus('invalid');
      return;
    }
    setHandleStatus('checking');
    try {
      const result = await checkHandleAvailability(normalized, workspace.userId);
      setHandleStatus(result);
    } catch {
      setHandleStatus('idle');
      setError('Could not check user ID availability right now. Please try again.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setError(null);

    const cleanedName = displayName.trim();
    if (!cleanedName) {
      setError('Please enter your display name.');
      return;
    }

    const normalized = normalizeHandle(handleInput);
    setHandleInput(normalized);
    if (!isValidHandle(normalized)) {
      setHandleStatus('invalid');
      setError(
        'Choose a unique user ID: 3–30 lowercase letters, numbers, _ or -, starting with a letter or number.'
      );
      return;
    }

    setSaving(true);
    try {
      const availability = await checkHandleAvailability(normalized, workspace.userId);
      if (availability === 'taken') {
        setHandleStatus('taken');
        setError('That user ID is already taken. Please pick another one.');
        setSaving(false);
        return;
      }

      const saved = await persistUpdateStudentProfile({
        workspace,
        displayName: cleanedName,
        handle: normalized,
        photoURL: workspace.photoURL ?? safeExternalPhotoUrl(googlePhotoURL),
      });

      onComplete({
        ...workspace,
        displayName: saved.displayName,
        handle: saved.handle,
        photoURL: saved.photoURL,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not save your unique user ID right now.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-m3-bg flex flex-col justify-center px-4 sm:px-6 py-8">
      <main className="w-full max-w-lg mx-auto animate-m3-enter">
        <div className="bg-m3-surface rounded-command border border-m3-outline shadow-command overflow-hidden">
          <div className="command-banner-bg text-white p-6 sm:p-7 flex items-center gap-4">
            {previewPhoto && !imgFailed ? (
              <img
                src={previewPhoto}
                alt={displayName || 'Student'}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-14 h-14 rounded-2xl object-cover border border-white/25 shrink-0"
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/20 text-white text-xl font-extrabold flex items-center justify-center shrink-0">
                {(displayName || 'S').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em] text-amber-300">
                <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                  badge
                </span>
                <span>Required Setup</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight leading-tight mt-0.5">
                Choose your unique user ID
              </h1>
              <p className="text-xs text-slate-300 mt-1">
                Accounts stay hidden from browsing and can only be found by exact @user_id.
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="p-6 sm:p-7 flex flex-col gap-5">
            <label className="flex flex-col gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-m3-onSurfaceVariant">
                Display Name
              </span>
              <input
                type="text"
                required
                maxLength={120}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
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
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400 pointer-events-none"
                    aria-hidden="true"
                  >
                    @
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={30}
                    autoFocus
                    value={handleInput}
                    onChange={(e) => {
                      setHandleInput(e.target.value);
                      setHandleStatus('idle');
                      setError(null);
                    }}
                    placeholder="rahim_2028"
                    aria-label="Unique user ID"
                    className="w-full rounded-xl bg-slate-50 border border-m3-outline pl-8 pr-3 py-2.5 text-sm font-semibold text-m3-onSurface focus:outline-none focus:border-m3-primary"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void handleCheck()}
                  disabled={handleStatus === 'checking' || !handleInput.trim()}
                  className="px-4 py-2.5 rounded-xl bg-m3-bg border border-m3-outline text-xs font-bold text-m3-onSurface hover:bg-slate-200/70 disabled:opacity-50 transition cursor-pointer shrink-0"
                >
                  {handleStatus === 'checking' ? 'Checking...' : 'Check'}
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
                  ? 'Available! Click below to claim this unique user ID.'
                  : handleStatus === 'taken'
                  ? 'Already taken by another student. Try a different ID.'
                  : handleStatus === 'invalid'
                  ? 'Use 3–30 lowercase letters, numbers, _ or - (start with letter or number).'
                  : '3–30 chars: lowercase letters, numbers, _ or -. You can change it later from your profile.'}
              </span>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={saving || handleStatus === 'taken'}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-m3-primary hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold shadow-sm transition cursor-pointer"
            >
              <span className="material-symbols-rounded text-[18px]" aria-hidden="true">
                check_circle
              </span>
              <span>{saving ? 'Saving your ID...' : 'Claim User ID & Continue'}</span>
            </button>

            <div className="pt-3 border-t border-m3-outline/70 flex items-center justify-between gap-2 text-xs text-m3-onSurfaceVariant">
              <span className="truncate">{workspace.email}</span>
              <button
                type="button"
                onClick={onSignOut}
                className="font-bold text-m3-onSurfaceVariant hover:text-m3-onSurface cursor-pointer shrink-0"
              >
                Sign out
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
