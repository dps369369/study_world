import { useEffect } from 'react';
import type { PotentialMarkPaperRecord } from '../types/studyWorld';
import { getPaperDef, getPaperTotal, getPartSeries } from '../utils/potentialMark';

interface PotentialMarkChartDetailModalProps {
  paper: PotentialMarkPaperRecord | null;
  labels: string[];
  onClose: () => void;
}

function MiniTrendChart({
  values,
  maxVal,
  color,
  labels,
}: {
  values: number[];
  maxVal: number;
  color: string;
  labels: string[];
}) {
  if (!values.length) {
    return (
      <div className="py-6 text-center text-xs text-slate-400">
        No recorded entries yet for this component.
      </div>
    );
  }

  const w = 520;
  const h = 135;
  const padL = 38;
  const padR = 20;
  const padT = 18;
  const padB = 26;
  const range = Math.max(1, maxVal);

  const pts = values.map((v, i) => ({
    x:
      values.length === 1
        ? (padL + (w - padR)) / 2
        : padL + (i / Math.max(1, values.length - 1)) * (w - padL - padR),
    y: padT + (1 - Math.min(maxVal, Math.max(0, v)) / range) * (h - padT - padB),
    v,
    lbl: labels[i] || `P${i + 1}`,
  }));

  const linePath = pts
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    pts.length > 1
      ? `${linePath} L ${pts[pts.length - 1].x.toFixed(1)} ${h - padB} L ${pts[0].x.toFixed(1)} ${h - padB} Z`
      : '';
  const gradId = `cd-grad-${color.replace('#', '')}-${maxVal}`;
  const ticks = [0, Math.round(maxVal / 2), maxVal];

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-[135px] block">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.18" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((t) => {
        const ty = padT + (1 - t / range) * (h - padT - padB);
        return (
          <g key={t}>
            <line
              x1={padL}
              y1={ty}
              x2={w - padR}
              y2={ty}
              stroke="#e2e8f0"
              strokeDasharray="3 3"
            />
            <text
              x={padL - 8}
              y={ty + 4}
              textAnchor="end"
              fill="#94a3b8"
              fontSize="10"
              fontWeight="600"
            >
              {t}
            </text>
          </g>
        );
      })}
      {areaPath && <path d={areaPath} fill={`url(#${gradId})`} />}
      {pts.length > 1 && (
        <path
          d={linePath}
          fill="none"
          stroke={color}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
      {pts.map((p, idx) => (
        <g key={`${p.lbl}-${idx}`}>
          <circle cx={p.x} cy={p.y} r="3.8" fill={color} stroke="#fff" strokeWidth="1.8" />
          <text
            x={p.x}
            y={p.y - 8}
            textAnchor="middle"
            fill="#0f172a"
            fontSize="10.5"
            fontWeight="700"
          >
            {p.v}
          </text>
          <text
            x={p.x}
            y={h - 7}
            textAnchor="middle"
            fill="#64748b"
            fontSize="10"
            fontWeight="600"
          >
            {p.lbl}
          </text>
        </g>
      ))}
    </svg>
  );
}

export function PotentialMarkChartDetailModal({
  paper,
  labels,
  onClose,
}: PotentialMarkChartDetailModalProps) {
  useEffect(() => {
    if (!paper) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [paper, onClose]);

  if (!paper) return null;
  const def = getPaperDef(paper.subjectId);
  if (!def) return null;

  const totalSeries =
    paper.history.length > 0
      ? paper.history.slice(-6)
      : (() => {
          const t = getPaperTotal(paper);
          return t !== null ? [t] : [];
        })();
  const alignedLabels = labels.slice(-totalSeries.length);

  const mcqPart = def.parts.find((p) => p.key === 'mcq');
  const cqPart = def.parts.find((p) => p.key === 'cq');
  const mcqSeries = mcqPart ? getPartSeries(paper, 'mcq').slice(-6) : [];
  const cqSeries = cqPart ? getPartSeries(paper, 'cq').slice(-6) : [];
  const totalNow = getPaperTotal(paper);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={`${def.title} component trend details`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.15em] text-blue-700">
              Component Trend Comparison
            </p>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900">
              {def.title}
              {def.paper ? ` ${def.paper}` : ''} — Total, MCQ &amp; CQ
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chart details"
            className="w-8 h-8 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 font-bold cursor-pointer flex items-center justify-center"
          >
            ✕
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
            <div className="flex items-center justify-between text-xs font-bold">
              <span className="text-slate-900">
                Overall {def.title}
                {def.paper ? ` ${def.paper}` : ''}
              </span>
              <span className="tabular-nums" style={{ color: def.accent }}>
                {totalNow ?? '—'} / 100
              </span>
            </div>
            <MiniTrendChart
              values={totalSeries}
              maxVal={100}
              color={def.accent}
              labels={alignedLabels}
            />
          </div>

          {mcqPart && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-900">MCQ Trend</span>
                <span className="text-blue-700 tabular-nums">
                  {typeof paper.marks?.mcq === 'number' ? paper.marks.mcq : '—'} / {mcqPart.max}
                </span>
              </div>
              <MiniTrendChart
                values={mcqSeries}
                maxVal={mcqPart.max}
                color="#2563eb"
                labels={labels.slice(-mcqSeries.length)}
              />
            </div>
          )}

          {cqPart && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-slate-900">CQ Trend</span>
                <span className="text-violet-700 tabular-nums">
                  {typeof paper.marks?.cq === 'number' ? paper.marks.cq : '—'} / {cqPart.max}
                </span>
              </div>
              <MiniTrendChart
                values={cqSeries}
                maxVal={cqPart.max}
                color="#7c3aed"
                labels={labels.slice(-cqSeries.length)}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
