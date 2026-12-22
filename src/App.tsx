/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AuthGate } from './components/AuthGate';
import { BottomNav } from './components/BottomNav';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { RequireUserIdGate } from './components/RequireUserIdGate';
import { StudentSearchModal } from './components/StudentSearchModal';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ExamsPage } from './pages/ExamsPage';
import { HomePage } from './pages/HomePage';
import { PotentialMarkPage } from './pages/PotentialMarkPage';
import { RevisionPage } from './pages/RevisionPage';
import { SubjectsPage } from './pages/SubjectsPage';
import type { ExamsViewMode, PageId } from './types/studyWorld';
import { extractProfileIdFromSearch } from './utils/publicProfile';

function StudyWorldShell() {
  const { user, authReady, workspaceLoading, workspace, setWorkspace, signInWithGoogle, signOutUser } = useAuth();
  const [activePage, setActivePage] = useState<PageId>('home');
  const [initialExamsView, setInitialExamsView] = useState<ExamsViewMode>('overview');
  const [examsNavToken, setExamsNavToken] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [linkedProfileId, setLinkedProfileId] = useState<string | null>(null);

  useEffect(() => {
    const profileId = extractProfileIdFromSearch(window.location.search);
    if (profileId) {
      setLinkedProfileId(profileId);
      setSearchOpen(true);
    }
  }, []);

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

  if (!user) {
    return (
      <>
        <AuthGate onOpenSearch={handleOpenSearch} />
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

  if (workspaceLoading || !workspace) {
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

  if (!workspace.handle) {
    return (
      <RequireUserIdGate
        workspace={workspace}
        googlePhotoURL={user.photoURL}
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
      />

      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-5 pb-24 md:pb-8 flex-1 flex flex-col">
        {activePage === 'home' && (
          <HomePage workspace={workspace} onOpenExamView={handleOpenExamView} />
        )}
        {activePage === 'subjects' && (
          <SubjectsPage workspace={workspace} onUpdateWorkspace={setWorkspace} />
        )}
        {activePage === 'potential-mark' && (
          <PotentialMarkPage workspace={workspace} onUpdateWorkspace={setWorkspace} />
        )}
        {activePage === 'exams' && (
          <ExamsPage
            workspace={workspace}
            onUpdateWorkspace={setWorkspace}
            initialView={initialExamsView}
            navToken={examsNavToken}
          />
        )}
        {activePage === 'revision' && (
          <RevisionPage workspace={workspace} onUpdateWorkspace={setWorkspace} />
        )}
      </div>

      <BottomNav activePage={activePage} onNavigate={handleNavigate} />

      <StudentSearchModal
        isOpen={searchOpen}
        initialProfileId={linkedProfileId}
        currentUserId={workspace.userId}
        workspace={workspace}
        googlePhotoURL={user.photoURL}
        isSignedIn={true}
        onClose={handleCloseSearch}
        onUpdateWorkspace={setWorkspace}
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
