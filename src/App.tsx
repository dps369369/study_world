/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { type Dispatch, type SetStateAction, useEffect, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { BottomNav } from './components/BottomNav';
import { DemoSandboxBar } from './components/DemoSandboxBar';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { RequireUserIdGate } from './components/RequireUserIdGate';
import { StudentSearchModal } from './components/StudentSearchModal';
import { AuthProvider, useAuth } from './context/AuthContext';
import { type DemoPresetId, createDemoWorkspace } from './data/demoWorkspace';
import { ExamsPage } from './pages/ExamsPage';
import { HomePage } from './pages/HomePage';
import { PotentialMarkPage } from './pages/PotentialMarkPage';
import { RevisionPage } from './pages/RevisionPage';
import { SubjectsPage } from './pages/SubjectsPage';
import type { ExamsViewMode, PageId, StudentWorkspaceData } from './types/studyWorld';
import { extractProfileIdFromSearch } from './utils/publicProfile';

function StudyWorldShell() {
  const { user, authReady, workspaceLoading, workspace, setWorkspace, signInWithGoogle, signOutUser } = useAuth();
  const [activePage, setActivePage] = useState<PageId>('home');
  const [initialExamsView, setInitialExamsView] = useState<ExamsViewMode>('overview');
  const [examsNavToken, setExamsNavToken] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [linkedProfileId, setLinkedProfileId] = useState<string | null>(null);
  const [demoMode, setDemoMode] = useState(false);
  const [demoPreset, setDemoPreset] = useState<DemoPresetId>('golden-a-plus');
  const [demoWorkspace, setDemoWorkspace] = useState<StudentWorkspaceData>(() =>
    createDemoWorkspace('golden-a-plus')
  );

  useEffect(() => {
    const profileId = extractProfileIdFromSearch(window.location.search);
    if (profileId) {
      setLinkedProfileId(profileId);
      setSearchOpen(true);
    }
  }, []);

  const handleOpenDemo = () => {
    setDemoPreset('golden-a-plus');
    setDemoWorkspace(createDemoWorkspace('golden-a-plus'));
    setActivePage('potential-mark');
    setDemoMode(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectDemoPreset = (preset: DemoPresetId) => {
    setDemoPreset(preset);
    setDemoWorkspace(createDemoWorkspace(preset));
  };

  const handleExitDemo = () => {
    setDemoMode(false);
    setActivePage('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenSearch = () => {
    setLinkedProfileId(null);
    setSearchOpen(true);
  };

  const handleOpenMyProfile = () => {
    if (!workspace) return;
    setLinkedProfileId(workspace.userId);
    setSearchOpen(true);
  };

  const handleCloseSearch = () => {
    setSearchOpen(false);
    setLinkedProfileId(null);
    if (window.location.search.includes('profile=')) {
      const url = new URL(window.location.href);
      url.searchParams.delete('profile');
      window.history.replaceState({}, '', url.toString());
    }
  };

  const handleNavigate = (page: PageId) => {
    if (page === 'exams') {
      setInitialExamsView('overview');
      setExamsNavToken((t) => t + 1);
    }
    setActivePage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenExamView = (view: ExamsViewMode) => {
    setInitialExamsView(view);
    setExamsNavToken((t) => t + 1);
    setActivePage('exams');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-m3-bg flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-m3-onSurfaceVariant">
          <div className="w-10 h-10 rounded-xl bg-m3-onSurface text-white flex items-center justify-center animate-pulse">
            <span className="material-symbols-rounded text-[22px]" aria-hidden="true">
              auto_stories
            </span>
          </div>
          <p className="text-xs font-bold uppercase tracking-[0.2em]">Loading Study World</p>
        </div>
      </div>
    );
  }

  if (!user && !demoMode) {
    return (
      <>
        <AuthGate onOpenSearch={handleOpenSearch} onOpenDemo={handleOpenDemo} />
        <StudentSearchModal
          isOpen={searchOpen}
          initialProfileId={linkedProfileId}
          currentUserId={null}
          isSignedIn={false}
          onClose={handleCloseSearch}
          onRequestSignIn={() => {
            void signInWithGoogle();
          }}
        />
      </>
    );
  }

  const isDemoActive = !user && demoMode;
  const activeWorkspace = isDemoActive ? demoWorkspace : workspace;
  const updateDemoWorkspace: Dispatch<SetStateAction<StudentWorkspaceData | null>> = (action) => {
    setDemoWorkspace((prev) => {
      const next = typeof action === 'function' ? action(prev) : action;
      return next ?? prev;
    });
  };
  const updateActiveWorkspace = isDemoActive ? updateDemoWorkspace : setWorkspace;

  if (!isDemoActive && (workspaceLoading || !workspace)) {
    return (
      <div className="min-h-screen bg-m3-bg flex items-center justify-center p-6">
        <div className="bg-m3-surface rounded-command border border-m3-outline shadow-surface px-8 py-6 flex flex-col items-center gap-3 text-center">
          <span className="material-symbols-rounded text-[28px] text-m3-primary animate-spin" aria-hidden="true">
            progress_activity
          </span>
          <p className="text-sm font-bold text-m3-onSurface">
            Preparing your Study World workspace...
          </p>
        </div>
      </div>
    );
  }

  if (!activeWorkspace) return null;

  if (!isDemoActive && !activeWorkspace.handle) {
    return (
      <RequireUserIdGate
        workspace={activeWorkspace}
        googlePhotoURL={user?.photoURL ?? null}
        onComplete={(updated) => setWorkspace(updated)}
        onSignOut={() => {
          void signOutUser();
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        activePage={activePage}
        onNavigate={handleNavigate}
        onOpenSearch={handleOpenSearch}
        onOpenMyProfile={handleOpenMyProfile}
        isDemoMode={isDemoActive}
        onExitDemo={handleExitDemo}
      />

      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-5 pb-24 md:pb-8 flex-1 flex flex-col gap-4">
        {isDemoActive && (
          <DemoSandboxBar
            activePreset={demoPreset}
            onSelectPreset={handleSelectDemoPreset}
            onResetCurrent={() => setDemoWorkspace(createDemoWorkspace(demoPreset))}
          />
        )}

        {activePage === 'home' && (
          <HomePage workspace={activeWorkspace} onOpenExamView={handleOpenExamView} />
        )}
        {activePage === 'subjects' && (
          <SubjectsPage workspace={activeWorkspace} onUpdateWorkspace={updateActiveWorkspace} />
        )}
        {activePage === 'potential-mark' && (
          <PotentialMarkPage
            workspace={activeWorkspace}
            onUpdateWorkspace={updateActiveWorkspace}
            isDemoMode={isDemoActive}
          />
        )}
        {activePage === 'exams' && (
          <ExamsPage
            workspace={activeWorkspace}
            onUpdateWorkspace={updateActiveWorkspace}
            initialView={initialExamsView}
            navToken={examsNavToken}
          />
        )}
        {activePage === 'revision' && (
          <RevisionPage workspace={activeWorkspace} onUpdateWorkspace={updateActiveWorkspace} />
        )}
      </div>

      <BottomNav activePage={activePage} onNavigate={handleNavigate} />

      <StudentSearchModal
        isOpen={searchOpen}
        initialProfileId={linkedProfileId}
        currentUserId={isDemoActive ? null : activeWorkspace.userId}
        workspace={isDemoActive ? undefined : activeWorkspace}
        googlePhotoURL={isDemoActive ? null : user?.photoURL ?? null}
        isSignedIn={!isDemoActive}
        onClose={handleCloseSearch}
        onUpdateWorkspace={isDemoActive ? undefined : setWorkspace}
        onRequestSignIn={
          isDemoActive
            ? () => {
                setSearchOpen(false);
                setDemoMode(false);
                void signInWithGoogle();
              }
            : undefined
        }
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <StudyWorldShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
