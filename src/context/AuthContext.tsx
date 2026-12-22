import {
  type User,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
} from 'firebase/auth';
import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { auth, googleProvider } from '../services/firebase';
import {
  ensureAndLoadUserWorkspace,
  persistPublicProfile,
} from '../services/studyWorldStore';
import type { StudentWorkspaceData } from '../types/studyWorld';
import {
  type GoogleSignInErrorResult,
  describeGoogleSignInError,
  isRunningInIframe,
  shouldFallbackToRedirect,
} from '../utils/authErrors';
import {
  buildPublicProfileSnapshot,
  getPublicProfileDigest,
} from '../utils/publicProfile';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  workspaceLoading: boolean;
  workspace: StudentWorkspaceData | null;
  setWorkspace: React.Dispatch<React.SetStateAction<StudentWorkspaceData | null>>;
  authError: string | null;
  authErrorDetails: GoogleSignInErrorResult | null;
  publicProfileSyncError: string | null;
  clearPublicProfileSyncError: () => void;
  syncPublicProfileNow: (nextWorkspace?: StudentWorkspaceData) => Promise<boolean>;
  signInWithGoogle: () => Promise<void>;
  signInWithGoogleRedirect: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspace, setWorkspace] = useState<StudentWorkspaceData | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorDetails, setAuthErrorDetails] = useState<GoogleSignInErrorResult | null>(null);
  const [publicProfileSyncError, setPublicProfileSyncError] = useState<string | null>(null);
  const lastPublicDigestRef = useRef<string | null>(null);
  const syncedPublicDigestRef = useRef<string | null>(null);
  const workspaceRef = useRef<StudentWorkspaceData | null>(null);
  const pendingTimerRef = useRef<number | null>(null);
  const syncSeqRef = useRef(0);
  const popupInFlightRef = useRef(false);

  useEffect(() => {
    workspaceRef.current = workspace;
  }, [workspace]);

  const clearPendingSyncTimer = useCallback(() => {
    if (pendingTimerRef.current !== null) {
      window.clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = null;
    }
  }, []);

  const clearPublicProfileSyncError = useCallback(() => {
    setPublicProfileSyncError(null);
  }, []);

  const syncPublicProfileNow = useCallback(
    async (nextWorkspace?: StudentWorkspaceData): Promise<boolean> => {
      clearPendingSyncTimer();
      const target = nextWorkspace ?? workspaceRef.current;
      if (!target || !target.handle) return false;

      const digest = getPublicProfileDigest(buildPublicProfileSnapshot(target));
      const seq = ++syncSeqRef.current;
      lastPublicDigestRef.current = digest;

      try {
        await persistPublicProfile(target);
        if (seq === syncSeqRef.current) {
          syncedPublicDigestRef.current = digest;
          setPublicProfileSyncError(null);
        }
        return true;
      } catch (err) {
        console.error('Public profile sync failed:', err);
        if (seq === syncSeqRef.current) {
          lastPublicDigestRef.current = null;
          setPublicProfileSyncError(
            'Your public profile status could not be updated right now. Please retry sync.'
          );
        }
        return false;
      }
    },
    [clearPendingSyncTimer]
  );

  // Complete any pending redirect sign-in flow and surface redirect errors clearly
  useEffect(() => {
    void getRedirectResult(auth).catch((err: unknown) => {
      const details = describeGoogleSignInError(err, {
        hostname: window.location.hostname,
        isInIframe: isRunningInIframe(),
      });
      if (!details.silent) {
        console.error('Google redirect sign-in error:', err);
        setAuthError(details.message);
        setAuthErrorDetails(details);
      }
    });
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        setAuthError(null);
        setAuthErrorDetails(null);
      }
      if (!nextUser) {
        clearPendingSyncTimer();
        setWorkspace(null);
        workspaceRef.current = null;
        lastPublicDigestRef.current = null;
        syncedPublicDigestRef.current = null;
        setPublicProfileSyncError(null);
        setWorkspaceLoading(false);
        setAuthReady(true);
        return;
      }

      setWorkspaceLoading(true);
      setAuthReady(true);
      try {
        const ws = await ensureAndLoadUserWorkspace(nextUser);
        workspaceRef.current = ws;
        setWorkspace(ws);
        // Publish public snapshot only once the student has claimed a required unique user ID
        if (ws.handle) {
          void syncPublicProfileNow(ws);
        } else {
          lastPublicDigestRef.current = null;
          syncedPublicDigestRef.current = null;
        }
      } catch (err) {
        console.error('Failed to load workspace:', err);
        setAuthError(
          'We could not load your Study World data. Please check your connection and try signing in again.'
        );
      } finally {
        setWorkspaceLoading(false);
      }
    });

    return () => unsubscribe();
  }, [clearPendingSyncTimer, syncPublicProfileNow]);

  // Short-debounced sync when progress, potential marks, or exam results change (never triggers on revision edits)
  useEffect(() => {
    if (!workspace || !user || !workspace.handle) return;
    const digest = getPublicProfileDigest(buildPublicProfileSnapshot(workspace));
    if (digest === lastPublicDigestRef.current) return;

    clearPendingSyncTimer();
    pendingTimerRef.current = window.setTimeout(() => {
      pendingTimerRef.current = null;
      void syncPublicProfileNow(workspace);
    }, 500);

    return () => {
      clearPendingSyncTimer();
    };
  }, [workspace, user, clearPendingSyncTimer, syncPublicProfileNow]);

  const signInWithGoogleRedirect = useCallback(async () => {
    setAuthError(null);
    setAuthErrorDetails(null);
    try {
      await signInWithRedirect(auth, googleProvider);
    } catch (err: unknown) {
      console.error('Google redirect sign-in failed:', err);
      const details = describeGoogleSignInError(err, {
        hostname: window.location.hostname,
        isInIframe: isRunningInIframe(),
      });
      if (!details.silent) {
        setAuthError(details.message);
        setAuthErrorDetails({ ...details, canTryRedirect: false });
      }
    }
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (popupInFlightRef.current) return;
    popupInFlightRef.current = true;
    setAuthError(null);
    setAuthErrorDetails(null);

    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const inIframe = isRunningInIframe();
      const details = describeGoogleSignInError(err, {
        hostname: window.location.hostname,
        isInIframe: inIframe,
      });
      if (details.silent) return;
      console.error('Google Sign-In error:', err);

      if (shouldFallbackToRedirect(details.code, inIframe)) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr: unknown) {
          console.error('Google redirect fallback failed:', redirectErr);
          const redirectDetails = describeGoogleSignInError(redirectErr, {
            hostname: window.location.hostname,
            isInIframe: inIframe,
          });
          if (!redirectDetails.silent) {
            setAuthError(redirectDetails.message);
            setAuthErrorDetails({ ...redirectDetails, canTryRedirect: false });
          }
          return;
        }
      }

      setAuthError(details.message);
      setAuthErrorDetails(details);
    } finally {
      popupInFlightRef.current = false;
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    setAuthErrorDetails(null);
    try {
      const current = workspaceRef.current;
      if (current && current.handle) {
        const digest = getPublicProfileDigest(buildPublicProfileSnapshot(current));
        const hasPending =
          pendingTimerRef.current !== null || digest !== syncedPublicDigestRef.current;
        if (hasPending) {
          await Promise.race([
            syncPublicProfileNow(current),
            new Promise<boolean>((resolve) => {
              window.setTimeout(() => resolve(false), 3500);
            }),
          ]);
        }
      }
      clearPendingSyncTimer();
      await signOut(auth);
      setWorkspace(null);
      workspaceRef.current = null;
      lastPublicDigestRef.current = null;
      syncedPublicDigestRef.current = null;
      setPublicProfileSyncError(null);
    } catch (err) {
      console.error('Sign-out failed:', err);
      setAuthError('Unable to sign out right now. Please try again.');
      setAuthErrorDetails(null);
    }
  }, [clearPendingSyncTimer, syncPublicProfileNow]);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        workspaceLoading,
        workspace,
        setWorkspace,
        authError,
        authErrorDetails,
        publicProfileSyncError,
        clearPublicProfileSyncError,
        syncPublicProfileNow,
        signInWithGoogle,
        signInWithGoogleRedirect,
        signOutUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
