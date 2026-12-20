import type { PageId } from '../types/studyWorld';

const BOTTOM_NAV_ITEMS: Array<{ id: PageId; label: string; icon: string }> = [
  { id: 'home', label: 'Home', icon: 'dashboard' },
  { id: 'subjects', label: 'Subjects', icon: 'menu_book' },
  { id: 'potential-mark', label: 'Marks', icon: 'insights' },
  { id: 'exams', label: 'Exams', icon: 'event_note' },
  { id: 'revision', label: 'Revision', icon: 'event_repeat' },
];

export function BottomNav({
  activePage,
  onNavigate,
}: {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
}) {
  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 left-0 right-0 z-40 frosted-bottom-nav border-t border-m3-outline/80 shadow-[0_-4px_24px_-12px_rgba(15,23,42,0.14)]"
    >
      <div className="grid grid-cols-5 items-stretch max-w-lg mx-auto px-1 pt-1.5">
        {BOTTOM_NAV_ITEMS.map((item) => {
          const isActive = item.id === activePage;
          return (
            <button
              key={item.id}
              type="button"
              id={`bottom-nav-btn-${item.id}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onNavigate(item.id)}
              className="bottom-nav-btn flex flex-col items-center justify-center gap-1 py-1 px-0.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-m3-primary rounded-2xl"
            >
              <span
                className={`inline-flex items-center justify-center rounded-full px-3.5 py-1 transition-all duration-200 ${
                  isActive
                    ? 'bg-m3-onSurface text-white shadow-sm'
                    : 'text-m3-onSurfaceVariant'
                }`}
              >
                <span className="material-symbols-rounded text-[20px]" aria-hidden="true">
                  {item.icon}
                </span>
              </span>
              <span
                className={`text-[10px] leading-none tracking-tight whitespace-nowrap ${
                  isActive ? 'font-extrabold text-m3-onSurface' : 'font-semibold text-m3-onSurfaceVariant'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
