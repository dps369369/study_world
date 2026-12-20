import {
  type User,
  onAuthStateChanged,
  signInWithPopup,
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
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspace, setWorkspace] = useState<StudentWorkspaceData | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const lastPublicDigestRef = useRef<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);
      if (!nextUser) {
        setWorkspace(null);
        lastPublicDigestRef.current = null;
        setWorkspaceLoading(false);
        setAuthReady(true);
        return;
      }

      setWorkspaceLoading(true);
      setAuthReady(true);
      try {
        const ws = await ensureAndLoadUserWorkspace(nextUser);
        setWorkspace(ws);
        // Publish public snapshot only once the student has claimed a required unique user ID
        if (ws.handle) {
          const digest = getPublicProfileDigest(buildPublicProfileSnapshot(ws));
          lastPublicDigestRef.current = digest;
          void persistPublicProfile(ws).catch((err) => {
            console.error('Public profile initial sync failed:', err);
          });
        } else {
          lastPublicDigestRef.current = null;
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
  }, []);

  // Debounced sync when progress, potential marks, or exam results change (never triggers on revision edits)
  useEffect(() => {
    if (!workspace || !user || !workspace.handle) return;
    const digest = getPublicProfileDigest(buildPublicProfileSnapshot(workspace));
    if (digest === lastPublicDigestRef.current) return;

    const timer = window.setTimeout(() => {
      lastPublicDigestRef.current = digest;
      void persistPublicProfile(workspace).catch((err) => {
        console.error('Public profile sync failed:', err);
        lastPublicDigestRef.current = null;
      });
    }, 2500);

    return () => window.clearTimeout(timer);
  }, [workspace, user]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      setAuthError('Google Sign-In failed. Please allow popups and try again.');
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    try {
      await signOut(auth);
      setWorkspace(null);
    } catch (err) {
      console.error('Sign-out failed:', err);
      setAuthError('Unable to sign out right now. Please try again.');
    }
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        authReady,
        workspaceLoading,
        workspace,
        setWorkspace,
        authError,
        signInWithGoogle,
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
