import { useEffect, useMemo, useRef, useState } from 'react';
import { UNIVERSAL_ACADEMIC_DATA } from '../data/universalData';
import type {
  FourthSubjectKey,
  PotentialMarkBreakdown,
  PotentialMarkPaperRecord,
} from '../types/studyWorld';
import {
  PRACTICAL_MAX,
  UNIVERSAL_PRACTICAL,
  computeOverallHSC,
  getPaperDef,
  getPaperTotal,
  gradeBadgeClass,
} from '../utils/potentialMark';

interface PotentialMarkCarouselModalProps {
  isOpen: boolean;
  papers: PotentialMarkPaperRecord[];
  fourthSubjectKey: FourthSubjectKey;
  saving: boolean;
  saveError: string | null;
  onClose: () => void;
  onSave: (draftBreakdowns: Record<string, PotentialMarkBreakdown>) => Promise<void>;
}

const GROUPS = UNIVERSAL_ACADEMIC_DATA.hscSubjectGroups;

function draftKey(subjectId: string, partKey: string): string {
  return `${subjectId}:${partKey}`;
}

function buildInitialDrafts(papers: PotentialMarkPaperRecord[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const paper of papers) {
    const def = getPaperDef(paper.subjectId);
    if (!def) continue;
    for (const part of def.parts) {
      const val = paper.marks?.[part.key];
      out[draftKey(paper.subjectId, part.key)] =
        typeof val === 'number' && Number.isFinite(val) ? String(val) : '';
    }
  }
  return out;
}

function parseDraftsToBreakdowns(
  papers: PotentialMarkPaperRecord[],
  drafts: Record<string, string>
): Record<string, PotentialMarkBreakdown> {
  const out: Record<string, PotentialMarkBreakdown> = {};
  for (const paper of papers) {
    const def = getPaperDef(paper.subjectId);
    if (!def) continue;
    const breakdown: PotentialMarkBreakdown = {};
    for (const part of def.parts) {
      const raw = (drafts[draftKey(paper.subjectId, part.key)] ?? '').trim();
      if (raw === '') {
        breakdown[part.key] = null;
      } else {
        const parsed = Number(raw);
        breakdown[part.key] = Number.isFinite(parsed)
          ? Math.min(part.max, Math.max(0, Math.round(parsed)))
          : null;
      }
    }
    out[paper.subjectId] = breakdown;
  }
  return out;
}

export function PotentialMarkCarouselModal({
  isOpen,
  papers,
  fourthSubjectKey,
  saving,
  saveError,
  onClose,
  onSave,
}: PotentialMarkCarouselModalProps) {
  const [slideIdx, setSlideIdx] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [carryNotice, setCarryNotice] = useState<string | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setSlideIdx(0);
    setDrafts(buildInitialDrafts(papers));
    setCarryNotice(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, saving, onClose]);

  const livePapers = useMemo(() => {
    return papers.map((paper) => {
      const def = getPaperDef(paper.subjectId);
      if (!def) return paper;
      const nextMarks: PotentialMarkBreakdown = {};
      let hasAny = false;
      for (const part of def.parts) {
        const raw = (drafts[draftKey(paper.subjectId, part.key)] ?? '').trim();
        if (raw === '') {
          nextMarks[part.key] = null;
        } else {
          const parsed = Number(raw);
          if (Number.isFinite(parsed)) {
            nextMarks[part.key] = Math.min(part.max, Math.max(0, Math.round(parsed)));
            hasAny = true;
          } else {
            nextMarks[part.key] = null;
          }
        }
      }
      return {
        ...paper,
        marks: nextMarks,
        currentMark: hasAny ? null : null,
      };
    });
  }, [papers, drafts]);

  const overall = useMemo(
    () => computeOverallHSC(livePapers, fourthSubjectKey),
    [livePapers, fourthSubjectKey]
  );

  const paperById = useMemo(() => {
    const map = new Map<string, PotentialMarkPaperRecord>();
    for (const p of livePapers) map.set(p.subjectId, p);
    return map;
  }, [livePapers]);

  const origPaperById = useMemo(() => {
    const map = new Map<string, PotentialMarkPaperRecord>();
    for (const p of papers) map.set(p.subjectId, p);
    return map;
  }, [papers]);

  if (!isOpen) return null;

  const isLast = slideIdx === GROUPS.length - 1;

  const handleInputChange = (subjectId: string, partKey: string, max: number, rawValue: string) => {
    if (rawValue === '') {
      setDrafts((prev) => ({ ...prev, [draftKey(subjectId, partKey)]: '' }));
      return;
    }
    const parsed = Number(rawValue);
    if (!Number.isFinite(parsed)) {
      setDrafts((prev) => ({ ...prev, [draftKey(subjectId, partKey)]: '' }));
      return;
    }
    const clamped = Math.min(max, Math.max(0, parsed));
    const nextStr = parsed > max || parsed < 0 ? String(Math.round(clamped)) : rawValue;
    setDrafts((prev) => ({ ...prev, [draftKey(subjectId, partKey)]: nextStr }));
  };

  const handleSave = async () => {
    if (saving) return;
    const breakdowns = parseDraftsToBreakdowns(papers, drafts);
    await onSave(breakdowns);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const input = e.currentTarget;
    const slide = input.closest('[data-modal-slide]');
    const slideInputs = Array.from(
      slide?.querySelectorAll<HTMLInputElement>('input[data-pm-entry-input]') ?? []
    );
    const curIdx = slideInputs.indexOf(input);
    if (curIdx >= 0 && curIdx < slideInputs.length - 1) {
      const next = slideInputs[curIdx + 1];
      next.focus();
      next.select?.();
      return;
    }
    if (slideIdx < GROUPS.length - 1) {
      const nextSlideIdx = slideIdx + 1;
      setSlideIdx(nextSlideIdx);
      window.setTimeout(() => {
        const nextSlide = trackRef.current?.children[nextSlideIdx] as HTMLElement | undefined;
        const firstInput = nextSlide?.querySelector<HTMLInputElement>('input[data-pm-entry-input]');
        firstInput?.focus();
        firstInput?.select?.();
      }, 80);
      return;
    }
    void handleSave();
  };

  const handleCarryForwardGroup = (groupKey: string, groupName: string, paperIds: string[]) => {
    const patch: Record<string, string> = {};
    for (const id of paperIds) {
      const orig = origPaperById.get(id);
      const def = getPaperDef(id);
      if (!orig?.prevMarks || !def) continue;
      for (const part of def.parts) {
        const val = orig.prevMarks[part.key];
        patch[draftKey(id, part.key)] =
          typeof val === 'number' && Number.isFinite(val) ? String(val) : '';
      }
    }
    if (Object.keys(patch).length > 0) {
      setDrafts((prev) => ({ ...prev, ...patch }));
      setCarryNotice(`Carried forward last week's marks for ${groupName}`);
      window.setTimeout(() => {
        setCarryNotice((cur) => (cur?.includes(groupName) ? null : cur));
      }, 2400);
    }
    void groupKey;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Add or update Saturday marks"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-blue-700">
              Saturday Assessment Entry
            </p>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              Add / Update Marks
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close modal"
            className="w-8 h-8 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 font-bold cursor-pointer flex items-center justify-center disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        {/* Horizontal Subject Tabs / Progress Strip */}
        <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {GROUPS.map((grp, idx) => {
            const res = overall.results[idx];
            const active = idx === slideIdx;
            const dotColor =
              res.status === 'fail'
                ? 'bg-rose-500'
                : res.status === 'pass'
                  ? 'bg-emerald-500'
                  : 'bg-slate-300';
            return (
              <button
                key={grp.key}
                type="button"
                onClick={() => setSlideIdx(idx)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition ${
                  active
                    ? 'bg-slate-900 text-white shadow-sm'
                    : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                <span>{grp.name}</span>
              </button>
            );
          })}
        </div>

        {carryNotice && (
          <div className="px-5 py-2 bg-blue-50 border-b border-blue-100 text-xs font-bold text-blue-800">
            {carryNotice}
          </div>
        )}

        {saveError && (
          <div className="px-5 py-2.5 bg-rose-50 border-b border-rose-200 text-xs font-bold text-rose-700">
            {saveError}
          </div>
        )}

        {/* Sliding Carousel Viewport */}
        <div className="overflow-hidden flex-1 overflow-y-auto">
          <div
            ref={trackRef}
            className="flex transition-transform duration-300 ease-out"
            style={{
              width: `${GROUPS.length * 100}%`,
              transform: `translateX(-${(slideIdx * 100) / GROUPS.length}%)`,
            }}
          >
            {GROUPS.map((grp, idx) => {
              const res = overall.results[idx];
              const isFourth = grp.key === fourthSubjectKey;
              const hasPrevMarks = grp.paperIds.some((id) => Boolean(origPaperById.get(id)?.prevMarks));

              return (
                <div
                  key={grp.key}
                  data-modal-slide={grp.key}
                  className="shrink-0 p-5 sm:p-6 space-y-4 overflow-y-auto"
                  style={{ width: `${100 / GROUPS.length}%` }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-lg font-extrabold text-slate-900">{grp.name}</h3>
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                          isFourth
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {isFourth ? '4th Subject' : 'Main Subject'}
                      </span>
                      {hasPrevMarks && (
                        <button
                          type="button"
                          onClick={() => handleCarryForwardGroup(grp.key, grp.name, grp.paperIds)}
                          className="text-[11px] font-bold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 px-2.5 py-0.5 rounded-lg cursor-pointer transition"
                        >
                          Carry Forward Last Week
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2 tabular-nums">
                      <span className="text-xs font-bold text-slate-500">
                        {res.total !== null ? `${res.total} / ${res.maxMarks}` : `— / ${res.maxMarks}`}
                      </span>
                      <span
                        className={`text-xs font-extrabold px-2.5 py-0.5 rounded-md border ${gradeBadgeClass(res.grade)}`}
                      >
                        {res.grade}
                        {res.gp !== null ? ` (${res.gp.toFixed(2)})` : ''}
                      </span>
                    </div>
                  </div>

                  {res.failReasons.length > 0 && (
                    <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2 text-xs font-bold text-rose-700">
                      Component Fail: {res.failReasons.join(' · ')}
                    </div>
                  )}

                  <div className="space-y-3">
                    {grp.paperIds.map((paperId) => {
                      const def = getPaperDef(paperId);
                      const paper = paperById.get(paperId);
                      if (!def || !paper) return null;
                      const pTotal = getPaperTotal(paper);

                      return (
                        <div
                          key={paperId}
                          className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-1.5 h-5 rounded-full"
                                style={{ backgroundColor: def.accent }}
                              />
                              <span className="text-sm font-extrabold text-slate-900">
                                {def.title}
                                {def.paper ? ` ${def.paper}` : ''}
                              </span>
                            </div>
                            <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                              {pTotal !== null ? `${pTotal}/100` : '—/100'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                            {def.parts.map((part) => {
                              const k = draftKey(paperId, part.key);
                              const rawVal = drafts[k] ?? '';
                              const numVal = rawVal !== '' ? Number(rawVal) : null;
                              const belowPass =
                                numVal !== null && Number.isFinite(numVal) && numVal < part.pass;

                              return (
                                <label key={k} className="flex flex-col gap-1">
                                  <span
                                    className={`text-[11px] font-bold uppercase tracking-wider ${
                                      belowPass ? 'text-rose-600' : 'text-slate-500'
                                    }`}
                                  >
                                    {part.label} (max {part.max} · pass {part.pass})
                                  </span>
                                  <input
                                    type="number"
                                    inputMode="numeric"
                                    min={0}
                                    max={part.max}
                                    step={1}
                                    placeholder={`0–${part.max}`}
                                    value={rawVal}
                                    data-pm-entry-input="true"
                                    onChange={(e) =>
                                      handleInputChange(paperId, part.key, part.max, e.target.value)
                                    }
                                    onKeyDown={handleInputKeyDown}
                                    className={`pm-mark-input w-full rounded-xl border px-3 py-2 text-base font-extrabold tabular-nums focus:outline-none focus:ring-2 ${
                                      belowPass
                                        ? 'border-rose-400 bg-rose-50 text-rose-800 focus:ring-rose-200'
                                        : 'border-slate-300 bg-white text-slate-900 focus:border-blue-600 focus:ring-blue-100'
                                    }`}
                                  />
                                </label>
                              );
                            })}

                            {def.hasPractical && (
                              <div className="flex flex-col gap-1">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                  Practical (fixed)
                                </span>
                                <div className="w-full rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-800 px-3 py-2 text-base font-extrabold tabular-nums">
                                  {UNIVERSAL_PRACTICAL} / {PRACTICAL_MAX}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={slideIdx === 0 || saving}
            onClick={() => setSlideIdx((i) => Math.max(0, i - 1))}
            className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            ← Previous
          </button>
          <span className="text-xs font-bold text-slate-500 tabular-nums">
            {slideIdx + 1} / {GROUPS.length}
          </span>
          <div className="flex items-center gap-2">
            {!isLast ? (
              <button
                type="button"
                disabled={saving}
                onClick={() => setSlideIdx((i) => Math.min(GROUPS.length - 1, i + 1))}
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-slate-900 text-white hover:bg-slate-800 cursor-pointer disabled:opacity-60"
              >
                Next →
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  void handleSave();
                }}
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Done & Save'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
