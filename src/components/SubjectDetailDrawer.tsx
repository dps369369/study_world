import { type CSSProperties, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import type { UniversalChapter, UniversalSubject } from '../types/studyWorld';

type DrawerFilterMode = 'all' | 'remaining' | 'done';

const RING_RADIUS = 23;
const RING_CIRC = 2 * Math.PI * RING_RADIUS;

function hexToRgbString(hex: string, fallback = '29, 78, 216'): string {
  const clean = hex.replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return fallback;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `${r}, ${g}, ${b}`;
}

function SubjectHeroIcon({ iconKey }: { iconKey?: UniversalSubject['iconKey'] }) {
  const cls = 'w-6 h-6';
  const style: CSSProperties = { color: 'var(--accent-glow)' };

  switch (iconKey) {
    case 'chemistry':
      return (
        <svg
          className={cls}
          style={style}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M9 3h6M10 3v6.5L4.5 19A1.5 1.5 0 0 0 5.8 21h12.4a1.5 1.5 0 0 0 1.3-2L14 9.5V3" />
          <path d="M7 15h10" />
        </svg>
      );
    case 'biology':
      return (
        <svg
          className={cls}
          style={style}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 18h8M3 22h18M14 22a7 7 0 1 0 0-14h-1" />
          <path d="M9 14h2M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2Z" />
        </svg>
      );
    case 'math':
      return (
        <svg
          className={cls}
          style={style}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="4" y="3" width="16" height="18" rx="3" />
          <path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2" />
        </svg>
      );
    case 'ict':
      return (
        <svg
          className={cls}
          style={style}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <rect x="3" y="4" width="18" height="12" rx="2" />
          <path d="M8 20h8M12 16v4" />
          <path d="m9 9-2 2 2 2M15 9l2 2-2 2" />
        </svg>
      );
    case 'language':
      return (
        <svg
          className={cls}
          style={style}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
          <path d="M9 7h6M9 11h4" />
        </svg>
      );
    case 'physics':
    default:
      return (
        <svg
          className={cls}
          style={style}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="2.2" />
          <ellipse cx="12" cy="12" rx="10" ry="4.2" />
          <ellipse cx="12" cy="12" rx="10" ry="4.2" transform="rotate(60 12 12)" />
          <ellipse cx="12" cy="12" rx="10" ry="4.2" transform="rotate(120 12 12)" />
        </svg>
      );
  }
}

function CheckboxIndicator({ mode }: { mode: 'checked' | 'indeterminate' | 'unchecked' }) {
  if (mode === 'checked') {
    return (
      <span className="w-5 h-5 rounded-md bg-emerald-600 border border-emerald-600 flex items-center justify-center shrink-0 shadow-sm">
        <svg
          className="w-3.5 h-3.5 text-white"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </span>
    );
  }
  if (mode === 'indeterminate') {
    return (
      <span
        className="w-5 h-5 rounded-md flex items-center justify-center shrink-0 shadow-sm"
        style={{ background: 'var(--accent)', border: '1px solid var(--accent)' }}
      >
        <svg
          className="w-3 h-3 text-white"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <line x1="6" y1="12" x2="18" y2="12" />
        </svg>
      </span>
    );
  }
  return (
    <span className="w-5 h-5 rounded-md bg-white border-2 border-slate-300 group-hover:border-slate-500 shrink-0 transition" />
  );
}

function renderHighlighted(text: string, query: string): ReactNode {
  const trimmed = query.trim();
  if (!trimmed) return text;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'ig');
  const parts = text.split(regex);
  if (parts.length === 1) return text;
  return parts.map((part, idx) =>
    idx % 2 === 1 ? (
      <mark key={idx} className="hl">
        {part}
      </mark>
    ) : (
      part
    )
  );
}

interface ChapterComputedStats {
  hasTopics: boolean;
  done: number;
  total: number;
  pct: number;
  isComplete: boolean;
  isInProgress: boolean;
}

function computeChapterStats(
  ch: UniversalChapter,
  completedChapterSet: Set<string>,
  completedTopicSet: Set<string>
): ChapterComputedStats {
  const hasTopics = ch.topics.length > 0;
  if (!hasTopics) {
    const done = completedChapterSet.has(ch.chapterId);
    return {
      hasTopics: false,
      done: done ? 1 : 0,
      total: 1,
      pct: done ? 100 : 0,
      isComplete: done,
      isInProgress: false,
    };
  }
  const done = ch.topics.reduce((sum, tp) => sum + (completedTopicSet.has(tp.topicId) ? 1 : 0), 0);
  const total = ch.topics.length;
  const pct = Math.round((done / total) * 100);
  return {
    hasTopics: true,
    done,
    total,
    pct,
    isComplete: done === total,
    isInProgress: done > 0 && done < total,
  };
}

export function SubjectDetailDrawer({
  subject,
  completedChapterIds,
  completedTopicIds,
  onToggleChapter,
  onToggleTopic,
  onClose,
}: {
  subject: UniversalSubject;
  completedChapterIds: string[];
  completedTopicIds: string[];
  onToggleChapter: (chapterId: string, nextChecked: boolean) => void;
  onToggleTopic: (chapterId: string, topicId: string, nextChecked: boolean) => void;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState<DrawerFilterMode>('all');
  const [query, setQuery] = useState('');
  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(() => {
    const hasTopics = subject.chapters.some((c) => c.topics.length > 0);
    return hasTopics && subject.chapters[0]
      ? new Set([subject.chapters[0].chapterId])
      : new Set();
  });
  const [pulseKey, setPulseKey] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  const hasAnyTopics = useMemo(
    () => subject.chapters.some((c) => c.topics.length > 0),
    [subject]
  );

  // Reset toolbar/accordion state cleanly when opening a different subject
  useEffect(() => {
    setFilter('all');
    setQuery('');
    setPulseKey(null);
    if (subject.chapters.some((c) => c.topics.length > 0) && subject.chapters[0]) {
      setExpandedChapters(new Set([subject.chapters[0].chapterId]));
    } else {
      setExpandedChapters(new Set());
    }
  }, [subject.subjectId, subject.chapters]);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current !== null) {
        window.clearTimeout(pulseTimerRef.current);
      }
    };
  }, []);

  const completedChapterSet = useMemo(
    () => new Set(completedChapterIds),
    [completedChapterIds]
  );
  const completedTopicSet = useMemo(() => new Set(completedTopicIds), [completedTopicIds]);

  const chapterStatsMap = useMemo(() => {
    const map = new Map<string, ChapterComputedStats>();
    for (const ch of subject.chapters) {
      map.set(ch.chapterId, computeChapterStats(ch, completedChapterSet, completedTopicSet));
    }
    return map;
  }, [subject.chapters, completedChapterSet, completedTopicSet]);

  const totalChapters = subject.chapters.length;
  const doneChapters = subject.chapters.filter(
    (ch) => chapterStatsMap.get(ch.chapterId)?.isComplete
  ).length;
  const totalTopics = subject.chapters.reduce((sum, ch) => sum + ch.topics.length, 0);
  const doneTopics = hasAnyTopics
    ? subject.chapters.reduce((sum, ch) => sum + (chapterStatsMap.get(ch.chapterId)?.done ?? 0), 0)
    : 0;

  const pct = hasAnyTopics
    ? totalTopics > 0
      ? Math.round((doneTopics / totalTopics) * 100)
      : 0
    : totalChapters > 0
    ? Math.round((doneChapters / totalChapters) * 100)
    : 0;

  const remainingCount = hasAnyTopics ? totalTopics - doneTopics : totalChapters - doneChapters;

  const nextItem = useMemo(() => {
    for (const ch of subject.chapters) {
      if (ch.topics.length > 0) {
        for (const tp of ch.topics) {
          if (!completedTopicSet.has(tp.topicId)) {
            return {
              type: 'topic' as const,
              chId: ch.chapterId,
              key: tp.topicId,
              label: tp.title,
            };
          }
        }
      } else if (!completedChapterSet.has(ch.chapterId)) {
        return {
          type: 'chapter' as const,
          chId: ch.chapterId,
          key: ch.chapterId,
          label: ch.title,
        };
      }
    }
    return null;
  }, [subject.chapters, completedChapterSet, completedTopicSet]);

  const normalizedQuery = query.trim().toLowerCase();

  const entries = useMemo(() => {
    const out: Array<{
      ch: UniversalChapter;
      stats: ChapterComputedStats;
      matchedTopics: UniversalChapter['topics'];
      forceOpen: boolean;
    }> = [];

    for (const ch of subject.chapters) {
      const stats = chapterStatsMap.get(ch.chapterId)!;
      if (filter === 'remaining' && stats.isComplete) continue;
      if (filter === 'done' && !stats.isComplete) continue;

      if (!normalizedQuery) {
        out.push({ ch, stats, matchedTopics: ch.topics, forceOpen: false });
        continue;
      }

      const chNum = String(ch.number).padStart(2, '0');
      const titleMatch =
        ch.title.toLowerCase().includes(normalizedQuery) ||
        `chapter ${chNum}`.includes(normalizedQuery) ||
        chNum === normalizedQuery;
      const matchedTopics = ch.topics.filter((t) =>
        t.title.toLowerCase().includes(normalizedQuery)
      );

      if (titleMatch || matchedTopics.length > 0) {
        out.push({
          ch,
          stats,
          matchedTopics: titleMatch ? ch.topics : matchedTopics,
          forceOpen: matchedTopics.length > 0,
        });
      }
    }
    return out;
  }, [subject.chapters, chapterStatsMap, filter, normalizedQuery]);

  const allOpen =
    hasAnyTopics &&
    entries.length > 0 &&
    entries.every((e) => expandedChapters.has(e.ch.chapterId) || e.forceOpen);

  const toggleExpandChapter = (chapterId: string) => {
    setExpandedChapters((prev) => {
      const next = new Set(prev);
      if (next.has(chapterId)) next.delete(chapterId);
      else next.add(chapterId);
      return next;
    });
  };

  const handleToggleAll = () => {
    if (allOpen) {
      setExpandedChapters(new Set());
    } else {
      setExpandedChapters(new Set(subject.chapters.map((c) => c.chapterId)));
    }
  };

  const handleNextUpJump = () => {
    if (!nextItem) return;
    setFilter('all');
    setQuery('');
    if (nextItem.type === 'topic') {
      setExpandedChapters((prev) => {
        const next = new Set(prev);
        next.add(nextItem.chId);
        return next;
      });
    }
    setPulseKey(nextItem.key);
    if (pulseTimerRef.current !== null) {
      window.clearTimeout(pulseTimerRef.current);
    }
    pulseTimerRef.current = window.setTimeout(() => {
      setPulseKey(null);
      pulseTimerRef.current = null;
    }, 1250);

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        const targetEl = listRef.current?.querySelector(
          `[data-jump-target="${nextItem.key}"]`
        );
        targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
    });
  };

  const accent = subject.accentColor;
  const accentRgb = subject.accentRgb || hexToRgbString(accent);
  const glowColor = subject.glowColor || accent;
  const glowRgb = subject.glowRgb || hexToRgbString(glowColor, '56, 189, 248');

  const themeVars = {
    '--accent': accent,
    '--accent-soft': subject.badgeBg,
    '--accent-glow': glowColor,
    '--accent-ring': glowColor,
    '--accent-border': subject.borderTint,
    '--accent-rgb': accentRgb,
    '--glow-rgb': glowRgb,
  } as CSSProperties;

  const eyebrowLabel = hasAnyTopics
    ? `Universal Syllabus · ${subject.group}`
    : `Universal Syllabus · ${subject.group} · Chapter Only`;

  return (
    <div
      style={themeVars}
      className="animate-m3-enter w-full bg-white rounded-[26px] border border-slate-200 drawer-shell-shadow overflow-hidden mt-2"
    >
      {/* Dynamic Dark Command Hero Header */}
      <div className="subject-hero-surface px-5 pt-5 pb-4 sm:px-8 sm:pt-7 sm:pb-6 text-white">
        <div className="flex items-start justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
            <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/10 border border-white/15 backdrop-blur-sm flex items-center justify-center shrink-0">
              <SubjectHeroIcon iconKey={subject.iconKey} />
            </div>

            <div className="min-w-0">
              <span
                className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.16em]"
                style={{ color: 'var(--accent-glow)' }}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: 'var(--accent-glow)' }}
                  aria-hidden="true"
                />
                <span className="truncate">{eyebrowLabel}</span>
              </span>
              <h3 className="text-lg sm:text-2xl font-extrabold tracking-tight text-white truncate mt-0.5">
                {subject.name}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {/* Animated Radial Progress Ring */}
            <div
              className="relative w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center"
              aria-label={`Overall progress ${pct}%`}
            >
              <svg className="w-full h-full -rotate-90" viewBox="0 0 56 56" aria-hidden="true">
                <circle
                  cx="28"
                  cy="28"
                  r={RING_RADIUS}
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="5"
                  fill="none"
                />
                <circle
                  className="ring-progress"
                  cx="28"
                  cy="28"
                  r={RING_RADIUS}
                  stroke={pct === 100 ? '#34D399' : glowColor}
                  strokeWidth="5"
                  strokeLinecap="round"
                  fill="none"
                  strokeDasharray={RING_CIRC.toFixed(2)}
                  strokeDashoffset={String(RING_CIRC * (1 - pct / 100))}
                />
              </svg>
              <span className="absolute text-[11px] sm:text-xs font-extrabold tabular-nums text-white">
                {pct}%
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="cta-press inline-flex items-center justify-center w-9 h-9 min-w-[36px] min-h-[36px] rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-white transition cursor-pointer"
              aria-label="Close syllabus drawer"
              title="Close"
            >
              <svg
                className="w-4 h-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>

        {/* Compact Stats Strip + Next Up Shortcut */}
        <div className="mt-4 sm:mt-5 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <div className="px-3 sm:px-3.5 py-2 rounded-xl bg-white/[0.07] border border-white/10">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300/80">
                Chapters
              </div>
              <div className="text-sm font-extrabold tabular-nums text-white mt-0.5">
                {doneChapters} / {totalChapters}
              </div>
            </div>

            {hasAnyTopics && (
              <div className="px-3 sm:px-3.5 py-2 rounded-xl bg-white/[0.07] border border-white/10">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300/80">
                  Topics
                </div>
                <div className="text-sm font-extrabold tabular-nums text-white mt-0.5">
                  {doneTopics} / {totalTopics}
                </div>
              </div>
            )}

            <div className="px-3 sm:px-3.5 py-2 rounded-xl bg-white/[0.07] border border-white/10">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300/80">
                Remaining
              </div>
              <div
                className="text-sm font-extrabold tabular-nums mt-0.5"
                style={{ color: remainingCount === 0 ? '#6EE7B7' : 'var(--accent-glow)' }}
              >
                {remainingCount === 0 ? 'All done!' : `${remainingCount} left`}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={!nextItem}
            onClick={handleNextUpJump}
            className={`cta-press group inline-flex items-center gap-2 px-3.5 py-2 min-h-[44px] sm:min-h-0 rounded-xl border text-left transition max-w-full sm:max-w-[270px] ${
              nextItem ? 'cursor-pointer hover:brightness-110' : 'opacity-60 cursor-default'
            }`}
            style={{
              backgroundColor: 'rgba(var(--glow-rgb), 0.16)',
              borderColor: 'rgba(var(--glow-rgb), 0.34)',
            }}
          >
            <div className="min-w-0">
              <div
                className="text-[10px] font-bold uppercase tracking-wider"
                style={{ color: 'var(--accent-glow)' }}
              >
                Next up
              </div>
              <div className="text-xs font-bold text-white truncate">
                {nextItem ? nextItem.label : 'Syllabus completed'}
              </div>
            </div>
            <svg
              className="w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5"
              style={{ color: 'var(--accent-glow)' }}
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M5 12h14M13 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      </div>

      {/* Control Toolbar (Search + Filter + Expand All) */}
      <div className="px-4 py-3 sm:px-7 sm:py-3.5 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[190px] max-w-sm">
          <svg
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M21 21l-4.35-4.35" />
          </svg>
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={hasAnyTopics ? 'Search chapters or topics...' : 'Search chapters...'}
            aria-label={hasAnyTopics ? 'Search chapters or topics' : 'Search chapters'}
            className="w-full min-h-[40px] sm:min-h-0 rounded-full bg-white border border-slate-200 pl-9 pr-8 py-1.5 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-400 transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                searchInputRef.current?.focus();
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-900 text-sm leading-none cursor-pointer px-1"
              aria-label="Clear search"
            >
              &times;
            </button>
          )}
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <div
            className="inline-flex items-center p-1 rounded-full bg-slate-200/70"
            role="tablist"
            aria-label="Filter chapters"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'remaining', label: 'Remaining' },
                { id: 'done', label: 'Done' },
              ] as const
            ).map((opt) => {
              const active = filter === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFilter(opt.id)}
                  className={`px-3 py-1 min-h-[32px] sm:min-h-0 rounded-full text-[11px] font-bold transition cursor-pointer ${
                    active ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {hasAnyTopics && (
            <button
              type="button"
              onClick={handleToggleAll}
              className="text-[11px] font-bold text-slate-500 hover:text-slate-900 transition cursor-pointer whitespace-nowrap px-1 py-1"
            >
              {allOpen ? 'Collapse all' : 'Expand all'}
            </button>
          )}
        </div>
      </div>

      {/* Floating Accordion Chapter Cards List */}
      {entries.length > 0 ? (
        <div
          ref={listRef}
          className="p-3.5 sm:p-6 bg-[#F6F8FC] flex flex-col gap-3 max-h-[540px] overflow-y-auto thin-scroll"
        >
          {entries.map(({ ch, stats, matchedTopics, forceOpen }) => {
            const chNum = String(ch.number).padStart(2, '0');
            const isOpen = stats.hasTopics && (forceOpen || expandedChapters.has(ch.chapterId));
            const cbMode = stats.isComplete
              ? 'checked'
              : stats.isInProgress
              ? 'indeterminate'
              : 'unchecked';
            const isChapterPulsing = !stats.hasTopics && pulseKey === ch.chapterId;

            return (
              <article
                key={ch.chapterId}
                className="chapter-card shrink-0 relative bg-white rounded-2xl border border-slate-200 overflow-hidden"
                data-open={isOpen}
                data-complete={stats.isComplete}
                data-pulse={isChapterPulsing}
                data-jump-target={ch.chapterId}
              >
                {/* 4px left status accent bar */}
                <span
                  className="absolute left-0 top-0 bottom-0 w-1 transition-colors"
                  style={{
                    background: stats.isComplete
                      ? '#059669'
                      : stats.isInProgress
                      ? 'var(--accent)'
                      : 'transparent',
                  }}
                  aria-hidden="true"
                />

                <div className="flex items-center gap-3 sm:gap-3.5 pl-4 sm:pl-5 pr-3.5 sm:pr-4 py-3 sm:py-4">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleChapter(ch.chapterId, !stats.isComplete);
                    }}
                    className="group flex items-center justify-center p-1 min-w-[32px] min-h-[32px] cursor-pointer shrink-0"
                    aria-label={`Mark Chapter ${chNum} as ${stats.isComplete ? 'incomplete' : 'complete'}`}
                    aria-checked={
                      cbMode === 'checked' ? true : cbMode === 'indeterminate' ? 'mixed' : false
                    }
                    role="checkbox"
                  >
                    <CheckboxIndicator mode={cbMode} />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (stats.hasTopics) {
                        toggleExpandChapter(ch.chapterId);
                      } else {
                        onToggleChapter(ch.chapterId, !stats.isComplete);
                      }
                    }}
                    aria-expanded={stats.hasTopics ? isOpen : undefined}
                    className="flex-1 min-w-0 flex items-center justify-between gap-2.5 sm:gap-3 text-left cursor-pointer py-0.5"
                  >
                    <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                      <span
                        className="text-[11px] font-extrabold tabular-nums px-2 py-0.5 rounded-lg shrink-0"
                        style={
                          stats.isComplete
                            ? { background: '#ECFDF5', color: '#059669' }
                            : stats.isInProgress
                            ? { background: 'var(--accent-soft)', color: 'var(--accent)' }
                            : { background: '#F1F5F9', color: '#64748B' }
                        }
                      >
                        {chNum}
                      </span>
                      <span
                        className={`text-sm font-bold truncate ${
                          stats.isComplete ? 'text-slate-500 line-through' : 'text-slate-900'
                        }`}
                      >
                        {renderHighlighted(ch.title, query)}
                      </span>
                      {stats.isComplete ? (
                        <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-bold shrink-0">
                          Done
                        </span>
                      ) : stats.isInProgress ? (
                        <span
                          className="hidden md:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          In progress
                        </span>
                      ) : null}
                    </div>

                    <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                      {stats.hasTopics ? (
                        <>
                          <div className="hidden sm:block w-16 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${stats.pct}%`,
                                background: stats.isComplete ? '#059669' : 'var(--accent)',
                              }}
                            />
                          </div>
                          <span
                            className={`text-[11px] font-bold tabular-nums w-9 text-right ${
                              stats.isComplete ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {stats.done}/{stats.total}
                          </span>
                          <svg
                            className="syllabus-chevron w-4 h-4 text-slate-400 shrink-0"
                            data-open={isOpen}
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                          >
                            <polyline points="6 9 12 15 18 9" />
                          </svg>
                        </>
                      ) : (
                        <span
                          className={`text-[11px] font-bold whitespace-nowrap ${
                            stats.isComplete ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {stats.isComplete ? 'Completed' : 'Tap to complete'}
                        </span>
                      )}
                    </div>
                  </button>
                </div>

                {stats.hasTopics && (
                  <div className="accordion-body" data-open={isOpen}>
                    <div className="accordion-inner">
                      <div className="mx-3.5 sm:mx-5 mb-3.5 sm:mb-4 pt-2 border-t border-slate-100 flex flex-col gap-0.5">
                        {matchedTopics.map((tp) => {
                          const origIdx = ch.topics.findIndex((item) => item.topicId === tp.topicId);
                          const tNum = String(origIdx + 1).padStart(2, '0');
                          const tDone = completedTopicSet.has(tp.topicId);
                          const isPulsing = pulseKey === tp.topicId;

                          return (
                            <button
                              key={tp.topicId}
                              type="button"
                              data-jump-target={tp.topicId}
                              data-pulse={isPulsing}
                              onClick={() => {
                                setPulseKey(null);
                                onToggleTopic(ch.chapterId, tp.topicId, !tDone);
                              }}
                              className={`topic-row w-full flex items-center gap-3 px-3 sm:px-3.5 py-2.5 min-h-[44px] sm:min-h-0 rounded-xl border border-transparent text-left cursor-pointer ${
                                tDone ? 'bg-emerald-50/70 border-emerald-100' : ''
                              }`}
                            >
                              <span
                                className={`w-[18px] h-[18px] rounded-full flex items-center justify-center shrink-0 transition border ${
                                  tDone
                                    ? 'bg-emerald-600 border-emerald-600'
                                    : 'bg-white border-slate-300'
                                }`}
                              >
                                {tDone && (
                                  <svg
                                    className="w-2.5 h-2.5 text-white"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="3.5"
                                    strokeLinecap="round"
                                    strokeLinejoin="round"
                                    aria-hidden="true"
                                  >
                                    <polyline points="20 6 9 17 4 12" />
                                  </svg>
                                )}
                              </span>
                              <span
                                className={`text-[11px] font-bold tabular-nums w-5 shrink-0 ${
                                  tDone ? 'text-emerald-700/70' : 'text-slate-400'
                                }`}
                              >
                                {tNum}
                              </span>
                              <span
                                className={`text-[13px] font-medium leading-snug ${
                                  tDone ? 'text-emerald-900/70 line-through' : 'text-slate-900'
                                }`}
                              >
                                {renderHighlighted(tp.title, query)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="px-6 py-14 bg-[#F6F8FC] text-center">
          <p className="text-sm font-bold text-slate-900">
            {query.trim() ? `No results for "${query.trim()}"` : 'Nothing here yet'}
          </p>
          <p className="text-xs font-medium text-slate-500 mt-1">
            {query.trim()
              ? 'Try another keyword or clear search.'
              : 'Switch filters to view all chapters.'}
          </p>
        </div>
      )}
    </div>
  );
}
