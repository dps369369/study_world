import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import type { PageId } from '../types/studyWorld';
import { safeExternalPhotoUrl } from '../utils/publicProfile';

const NAV_ITEMS: Array<{ id: PageId; label: string; shortLabel: string; icon: string }> = [
  { id: 'home', label: 'Home', shortLabel: 'Home', icon: 'dashboard' },
  { id: 'subjects', label: 'Subjects', shortLabel: 'Subjects', icon: 'menu_book' },
  { id: 'potential-mark', label: 'Potential Mark', shortLabel: 'Marks', icon: 'insights' },
  { id: 'exams', label: 'Exams', shortLabel: 'Exams', icon: 'event_note' },
  { id: 'revision', label: 'Revision', shortLabel: 'Revision', icon: 'event_repeat' },
];

function HeaderAvatarButton({
  name,
  photoURL,
  size,
  onClick,
}: {
  name: string;
  photoURL: string | null;
  size: 'sm' | 'md';
  onClick: () => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const safeSrc = safeExternalPhotoUrl(photoURL);

  useEffect(() => {
    setImgFailed(false);
  }, [photoURL]);

  const dim = size === 'md' ? 'w-8 h-8 text-xs' : 'w-7 h-7 text-[11px]';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Open my profile"
      title={`View & edit profile (${name})`}
      className={`cta-press ${dim} rounded-full overflow-hidden border border-m3-outline hover:border-m3-primary hover:ring-2 hover:ring-m3-primarySoft transition flex items-center justify-center shrink-0 cursor-pointer bg-m3-primarySoft text-m3-primary font-extrabold`}
    >
      {safeSrc && !imgFailed ? (
        <img
          src={safeSrc}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{(name || 'S').charAt(0).toUpperCase()}</span>
      )}
    </button>
  );
}

export function Header({
  activePage,
  onNavigate,
  onOpenSearch,
  onOpenMyProfile,
  isDemoMode = false,
  onExitDemo,
}: {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onOpenSearch: () => void;
  onOpenMyProfile: () => void;
  isDemoMode?: boolean;
  onExitDemo?: () => void;
}) {
  const { user, workspace, signOutUser } = useAuth();
  const displayName = workspace?.displayName || user?.displayName || user?.email || 'Student';
  const avatarUrl = workspace ? workspace.photoURL : user?.photoURL ?? null;
  const activeItem = NAV_ITEMS.find((item) => item.id === activePage) ?? NAV_ITEMS[0];

  return (
    <header className="sticky top-0 z-30 w-full frosted-top-bar border-b border-m3-outline/70">
      {/* Android / Mobile Compact Sticky Top App Bar (< 768px) */}
      <div className="md:hidden h-14 px-3.5 sm:px-5 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="cta-press inline-flex items-center gap-2 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary rounded-xl cursor-pointer min-w-0 shrink-0"
          aria-label="Study World Home"
        >
          <div className="w-7.5 h-7.5 rounded-xl bg-m3-onSurface text-white flex items-center justify-center shrink-0">
            <span className="material-symbols-rounded text-[17px]" aria-hidden="true">
              auto_stories
            </span>
          </div>
          <span className="text-[12px] sm:text-sm font-extrabold tracking-[0.14em] uppercase text-m3-onSurface whitespace-nowrap">
            Study World
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-white/90 border border-m3-outline text-[10px] font-bold uppercase tracking-[0.1em] text-m3-onSurfaceVariant whitespace-nowrap">
            {activeItem.shortLabel}
          </span>
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search student by user ID"
            className="cta-press inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/90 border border-m3-outline text-m3-onSurfaceVariant hover:text-m3-primary transition cursor-pointer"
          >
            <span className="material-symbols-rounded text-[17px]" aria-hidden="true">
              search
            </span>
          </button>
          {isDemoMode && onExitDemo ? (
            <button
              type="button"
              onClick={onExitDemo}
              aria-label="Exit demo mode"
              className="cta-press inline-flex items-center gap-1 px-2.5 h-8 rounded-full bg-slate-900 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
            >
              <span>Exit</span>
            </button>
          ) : (
            user && (
              <>
                <HeaderAvatarButton
                  name={displayName}
                  photoURL={avatarUrl}
                  size="md"
                  onClick={onOpenMyProfile}
                />
                <button
                  type="button"
                  onClick={signOutUser}
                  aria-label="Sign out"
                  title={`Sign out (${user.email || displayName})`}
                  className="cta-press inline-flex items-center justify-center w-8 h-8 rounded-full bg-white/90 border border-m3-outline text-m3-onSurfaceVariant hover:text-m3-onSurface cursor-pointer"
                >
                  <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
                    logout
                  </span>
                </button>
              </>
            )
          )}
        </div>
      </div>

      {/* Desktop / Monitor Sticky Frosted Top Bar (>= 768px) */}
      <div className="hidden md:flex h-16 max-w-6xl mx-auto px-6 lg:px-8 items-center justify-between gap-3 lg:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="cta-press inline-flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary rounded-xl cursor-pointer shrink-0"
          aria-label="Study World Home"
        >
          <div className="w-8 h-8 rounded-xl bg-m3-onSurface text-white flex items-center justify-center shrink-0">
            <span className="material-symbols-rounded text-[18px]" aria-hidden="true">
              auto_stories
            </span>
          </div>
          <h1 className="text-sm lg:text-base font-extrabold tracking-[0.15em] uppercase text-m3-onSurface whitespace-nowrap">
            Study World
          </h1>
        </button>

        {/* Centered M3 Segmented Pill Navigation */}
        <nav
          aria-label="Primary Navigation"
          className="inline-flex items-center p-1 rounded-full bg-m3-surface/95 border border-m3-outline shadow-sm overflow-x-auto no-scrollbar max-w-full"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = item.id === activePage;
            return (
              <button
                key={item.id}
                type="button"
                id={`nav-btn-${item.id}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onNavigate(item.id)}
                className={`nav-pill-btn inline-flex items-center gap-1.5 px-2.5 lg:px-4 py-1.5 rounded-full text-xs lg:text-sm font-semibold cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-m3-onSurface text-white shadow-sm'
                    : 'text-m3-onSurfaceVariant hover:text-m3-onSurface'
                }`}
              >
                <span className="material-symbols-rounded text-[17px]" aria-hidden="true">
                  {item.icon}
                </span>
                <span className="lg:hidden">{item.shortLabel}</span>
                <span className="hidden lg:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Actions: Search + Avatar + Sign Out */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search student by user ID"
            title="Search student by user ID"
            className="cta-press inline-flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-full bg-m3-surface/95 border border-m3-outline shadow-sm text-xs font-bold text-m3-onSurfaceVariant hover:text-m3-primary hover:border-m3-primary/40 transition cursor-pointer shrink-0"
          >
            <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
              search
            </span>
            <span className="hidden lg:inline">Search</span>
          </button>

          {isDemoMode && onExitDemo ? (
            <button
              type="button"
              onClick={onExitDemo}
              className="cta-press inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition cursor-pointer shrink-0 whitespace-nowrap"
            >
              <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                login
              </span>
              <span>Sign In / Exit</span>
            </button>
          ) : (
            user && (
              <div className="inline-flex items-center gap-1.5 pl-1 pr-1.5 py-1 rounded-full bg-m3-surface/95 border border-m3-outline shadow-sm shrink-0">
                <HeaderAvatarButton
                  name={displayName}
                  photoURL={avatarUrl}
                  size="sm"
                  onClick={onOpenMyProfile}
                />
                <button
                  type="button"
                  onClick={signOutUser}
                  aria-label="Sign out"
                  title={`Sign out (${user.email || displayName})`}
                  className="cta-press inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold text-m3-onSurfaceVariant hover:text-m3-onSurface hover:bg-m3-bg transition cursor-pointer"
                >
                  <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                    logout
                  </span>
                  <span className="hidden xl:inline">Sign Out</span>
                </button>
              </div>
            )
          )}
        </div>
      </div>
    </header>
  );
}
