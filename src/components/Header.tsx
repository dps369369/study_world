import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import type { PageId } from '../types/studyWorld';
import { safeExternalPhotoUrl } from '../utils/publicProfile';

const NAV_ITEMS: Array<{ id: PageId; label: string; icon: string }> = [
  { id: 'home', label: 'Home', icon: 'dashboard' },
  { id: 'subjects', label: 'Subjects', icon: 'menu_book' },
  { id: 'potential-mark', label: 'Potential Mark', icon: 'insights' },
  { id: 'exams', label: 'Exams', icon: 'event_note' },
  { id: 'revision', label: 'Revision', icon: 'event_repeat' },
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

  const dim = size === 'md' ? 'w-7 h-7 text-xs' : 'w-6 h-6 text-[11px]';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Open my profile"
      title={`View & edit profile (${name})`}
      className={`${dim} rounded-full overflow-hidden border border-m3-outline hover:border-m3-primary hover:ring-2 hover:ring-m3-primarySoft transition flex items-center justify-center shrink-0 cursor-pointer bg-m3-primarySoft text-m3-primary font-extrabold`}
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
}: {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  onOpenSearch: () => void;
  onOpenMyProfile: () => void;
}) {
  const { user, workspace, signOutUser } = useAuth();
  const displayName = workspace?.displayName || user?.displayName || user?.email || 'Student';
  const avatarUrl = workspace ? workspace.photoURL : user?.photoURL ?? null;

  return (
    <header className="animate-m3-enter flex flex-col lg:flex-row lg:items-center justify-between gap-3 py-0.5 mb-4 sm:mb-5">
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="inline-flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary rounded-xl cursor-pointer"
          aria-label="Study World Home"
        >
          <div className="w-8 h-8 rounded-xl bg-m3-onSurface text-white flex items-center justify-center shrink-0">
            <span className="material-symbols-rounded text-[18px]" aria-hidden="true">
              auto_stories
            </span>
          </div>
          <h1 className="text-sm sm:text-base font-extrabold tracking-[0.16em] uppercase text-m3-onSurface">
            Study World
          </h1>
        </button>

        {/* Mobile account actions */}
        {user && (
          <div className="flex lg:hidden items-center gap-1.5">
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search student profiles"
              className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-m3-surface border border-m3-outline text-m3-onSurfaceVariant hover:text-m3-primary transition cursor-pointer"
            >
              <span className="material-symbols-rounded text-[17px]" aria-hidden="true">
                search
              </span>
            </button>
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
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-m3-surface border border-m3-outline text-[11px] font-bold text-m3-onSurfaceVariant hover:text-m3-onSurface cursor-pointer"
            >
              <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                logout
              </span>
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2.5 max-w-full">
        {/* M3 Segmented Page Switcher: Home, Subjects, Potential Mark, Exams & Revision */}
        <nav
          aria-label="Primary Navigation"
          className="inline-flex items-center p-1 rounded-full bg-m3-surface border border-m3-outline shadow-sm max-w-full overflow-x-auto no-scrollbar"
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
                className={`nav-pill-btn inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-m3-onSurface text-white shadow-sm'
                    : 'text-m3-onSurfaceVariant hover:text-m3-onSurface'
                }`}
              >
                <span className="material-symbols-rounded text-[17px]" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Desktop search + account chip */}
        <button
          type="button"
          onClick={onOpenSearch}
          aria-label="Search student profiles"
          title="Search student profiles"
          className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-m3-surface border border-m3-outline shadow-sm text-xs font-bold text-m3-onSurfaceVariant hover:text-m3-primary hover:border-m3-primary/40 transition cursor-pointer shrink-0"
        >
          <span className="material-symbols-rounded text-[16px]" aria-hidden="true">
            search
          </span>
          <span>Search</span>
        </button>

        {user && (
          <div className="hidden lg:inline-flex items-center gap-2 pl-1 pr-1.5 py-1 rounded-full bg-m3-surface border border-m3-outline shadow-sm shrink-0">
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
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-bold text-m3-onSurfaceVariant hover:text-m3-onSurface hover:bg-m3-bg transition cursor-pointer"
            >
              <span className="material-symbols-rounded text-[15px]" aria-hidden="true">
                logout
              </span>
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
