import { useEffect, useState } from 'react';
import { buildWavePath } from '../utils/calculations';

export function DeltaBadge({ delta }: { delta: number | null | undefined }) {
  if (delta === null || delta === undefined) {
    return (
      <span className="inline-flex items-center justify-center text-[11px] font-semibold text-slate-400 bg-slate-100/80 border border-slate-200/70 px-2 py-0.5 rounded-md min-w-[46px]">
        —
      </span>
    );
  }
  if (delta > 0) {
    return (
      <span className="inline-flex items-center justify-center gap-0.5 text-[11px] font-bold text-emerald-700 bg-emerald-50/90 border border-emerald-200/70 px-2 py-0.5 rounded-md tabular-nums min-w-[46px]">
        <span className="material-symbols-rounded text-[13px]" aria-hidden="true">
          north
        </span>
        +{delta}
      </span>
    );
  }
  if (delta < 0) {
    return (
      <span className="inline-flex items-center justify-center gap-0.5 text-[11px] font-bold text-rose-700 bg-rose-50/90 border border-rose-200/70 px-2 py-0.5 rounded-md tabular-nums min-w-[46px]">
        <span className="material-symbols-rounded text-[13px]" aria-hidden="true">
          south
        </span>
        {delta}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center gap-0.5 text-[11px] font-semibold text-slate-500 bg-slate-100/90 border border-slate-200/70 px-2 py-0.5 rounded-md tabular-nums min-w-[46px]">
      <span className="material-symbols-rounded text-[12px]" aria-hidden="true">
        remove
      </span>
      0
    </span>
  );
}

export function WaveProgressBar({
  clipId,
  ariaLabel,
  coveragePercent,
  waveStroke,
  trackStroke,
  svgWidth = 340,
  svgHeight = 18,
  amplitude = 3.4,
  wavelength = 26,
  strokeWidth = 4,
}: {
  clipId: string;
  ariaLabel: string;
  coveragePercent: number;
  waveStroke: string;
  trackStroke: string;
  svgWidth?: number;
  svgHeight?: number;
  amplitude?: number;
  wavelength?: number;
  strokeWidth?: number;
}) {
  const centerY = svgHeight / 2;
  const targetWidth = Math.round((svgWidth * coveragePercent) / 100);
  const inactiveStart =
    coveragePercent === 0 ? 4 : Math.min(targetWidth + (svgWidth > 250 ? 8 : 7), svgWidth - 4);
  const wavePath = buildWavePath(svgWidth, centerY, amplitude, wavelength);
  const [renderedWidth, setRenderedWidth] = useState(0);

  useEffect(() => {
    setRenderedWidth(0);
    const id = requestAnimationFrame(() => {
      const timer = window.setTimeout(() => setRenderedWidth(targetWidth), 60);
      return () => window.clearTimeout(timer);
    });
    return () => cancelAnimationFrame(id);
  }, [targetWidth]);

  return (
    <div
      className="w-full"
      role="progressbar"
      aria-label={ariaLabel}
      aria-valuenow={coveragePercent}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <svg
        viewBox={`0 0 ${svgWidth} ${svgHeight}`}
        className="w-full overflow-visible block"
        style={{ height: `${svgHeight}px` }}
        preserveAspectRatio="none"
      >
        <defs>
          <clipPath id={clipId}>
            <rect
              className="m3-wave-clip"
              x="0"
              y="0"
              width={renderedWidth}
              height={svgHeight}
            />
          </clipPath>
        </defs>
        <line
          x1={inactiveStart}
          y1={centerY}
          x2={svgWidth - 2.5}
          y2={centerY}
          stroke={trackStroke}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />
        {coveragePercent > 0 && (
          <path
            d={wavePath}
            fill="none"
            stroke={waveStroke}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            clipPath={`url(#${clipId})`}
          />
        )}
        <circle
          cx={svgWidth - 2.5}
          cy={centerY}
          r={svgHeight >= 18 ? 2.2 : 2}
          fill={waveStroke}
          fillOpacity="0.45"
        />
      </svg>
    </div>
  );
}

export function AcademicExamArtwork({
  examId,
  accentColor,
}: {
  examId: 'college-exams' | 'hsc-board-exam';
  accentColor: string;
}) {
  if (examId === 'college-exams') {
    return (
      <svg viewBox="0 0 300 210" fill="none" className="w-full h-full" aria-hidden="true">
        <g stroke={accentColor} strokeLinecap="round" strokeLinejoin="round">
          <rect x="116" y="40" width="136" height="118" rx="14" fill={accentColor} fillOpacity="0.05" strokeWidth="1.6" opacity="0.52" />
          <line x1="116" y1="74" x2="252" y2="74" strokeWidth="1.5" opacity="0.45" />
          <line x1="150" y1="28" x2="150" y2="50" strokeWidth="2" opacity="0.62" />
          <line x1="218" y1="28" x2="218" y2="50" strokeWidth="2" opacity="0.62" />
          <rect x="134" y="90" width="22" height="16" rx="4" strokeWidth="1.2" opacity="0.32" />
          <rect x="173" y="90" width="22" height="16" rx="4" fill={accentColor} fillOpacity="0.18" strokeWidth="1.4" opacity="0.72" />
          <rect x="212" y="90" width="22" height="16" rx="4" strokeWidth="1.2" opacity="0.32" />
          <rect x="134" y="120" width="22" height="16" rx="4" strokeWidth="1.2" opacity="0.28" />
          <rect x="173" y="120" width="22" height="16" rx="4" strokeWidth="1.2" opacity="0.28" />
          <rect x="212" y="120" width="22" height="16" rx="4" strokeWidth="1.2" opacity="0.28" />
          <circle cx="96" cy="134" r="24" strokeWidth="1.2" strokeDasharray="3 4" opacity="0.28" />
          <path d="M96 122 V134 L105 139" strokeWidth="1.5" opacity="0.48" />
        </g>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 300 210" fill="none" className="w-full h-full" aria-hidden="true">
      <g stroke={accentColor} strokeLinecap="round" strokeLinejoin="round">
        <circle cx="204" cy="96" r="68" strokeWidth="1" strokeDasharray="4 6" opacity="0.2" />
        <circle cx="204" cy="96" r="44" strokeWidth="1" opacity="0.16" />
        <line x1="172" y1="42" x2="236" y2="42" strokeWidth="1.8" opacity="0.6" />
        <line x1="172" y1="150" x2="236" y2="150" strokeWidth="1.8" opacity="0.6" />
        <path d="M180 42 C180 74, 198 86, 204 96 C210 86, 228 74, 228 42" fill={accentColor} fillOpacity="0.06" strokeWidth="1.6" opacity="0.58" />
        <path d="M180 150 C180 118, 198 106, 204 96 C210 106, 228 118, 228 150" fill={accentColor} fillOpacity="0.09" strokeWidth="1.6" opacity="0.58" />
        <line x1="204" y1="96" x2="204" y2="132" strokeWidth="1.3" strokeDasharray="2 4" opacity="0.55" />
        <line x1="70" y1="150" x2="160" y2="150" strokeWidth="1.2" opacity="0.24" />
        <circle cx="96" cy="150" r="3" fill={accentColor} opacity="0.35" />
        <circle cx="134" cy="150" r="3" fill={accentColor} opacity="0.48" />
      </g>
    </svg>
  );
}

export function AdmissionArtwork({
  trackId,
  primaryColor,
  secondaryColor,
}: {
  trackId: 'medical' | 'dhaka-university';
  primaryColor: string;
  secondaryColor: string;
}) {
  if (trackId === 'medical') {
    return (
      <svg viewBox="0 0 300 210" fill="none" className="w-full h-full" aria-hidden="true">
        <g stroke={primaryColor} opacity="0.14" strokeWidth="1">
          <circle cx="215" cy="92" r="76" strokeDasharray="4 5" />
          <circle cx="215" cy="92" r="48" />
          <circle cx="215" cy="92" r="22" strokeDasharray="2 3" />
        </g>
        <g stroke={secondaryColor} strokeWidth="1.4" opacity="0.24" strokeLinejoin="round">
          <path d="M205 56 H225 V82 H251 V102 H225 V128 H205 V102 H179 V82 H205 Z" fill={primaryColor} fillOpacity="0.06" />
        </g>
        <path d="M28 134 H102 L116 116 L128 148 L146 72 L162 158 L176 122 L190 134 H278" stroke={primaryColor} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" opacity="0.62" />
        <circle cx="146" cy="72" r="3.5" fill={primaryColor} opacity="0.7" />
        <circle cx="278" cy="134" r="3" fill={secondaryColor} opacity="0.55" />
        <line x1="28" y1="134" x2="278" y2="134" stroke={primaryColor} strokeWidth="1" strokeDasharray="3 5" opacity="0.18" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 300 210" fill="none" className="w-full h-full" aria-hidden="true">
      <g stroke={primaryColor} opacity="0.14" strokeWidth="1">
        <line x1="42" y1="168" x2="274" y2="168" />
        <line x1="68" y1="176" x2="256" y2="176" />
      </g>
      <g stroke={primaryColor} strokeLinecap="round" strokeLinejoin="round">
        <path d="M150 38 V26" strokeWidth="1.6" opacity="0.6" />
        <circle cx="150" cy="24" r="2.2" fill={primaryColor} opacity="0.6" />
        <path d="M116 74 C116 48, 184 48, 184 74" fill={primaryColor} fillOpacity="0.07" strokeWidth="1.7" opacity="0.58" />
        <line x1="102" y1="74" x2="198" y2="74" strokeWidth="1.6" opacity="0.55" />
        <rect x="86" y="74" width="128" height="22" strokeWidth="1.3" opacity="0.35" />
        <line x1="72" y1="96" x2="228" y2="96" strokeWidth="1.7" opacity="0.58" />
        <path d="M84 168 V96" strokeWidth="1.5" opacity="0.48" />
        <path d="M118 168 V96" strokeWidth="1.5" opacity="0.48" />
        <path d="M182 168 V96" strokeWidth="1.5" opacity="0.48" />
        <path d="M216 168 V96" strokeWidth="1.5" opacity="0.48" />
        <path d="M128 168 V126 C128 108, 172 108, 172 126 V168" fill={secondaryColor} fillOpacity="0.07" strokeWidth="1.8" opacity="0.64" />
        <path d="M92 168 V134 C92 122, 110 122, 110 134 V168" strokeWidth="1.4" opacity="0.45" />
        <path d="M190 168 V134 C190 122, 208 122, 208 134 V168" strokeWidth="1.4" opacity="0.45" />
        <path d="M56 168 V114 H84" strokeWidth="1.2" opacity="0.3" />
        <path d="M244 168 V114 H216" strokeWidth="1.2" opacity="0.3" />
        <circle cx="150" cy="85" r="4" strokeWidth="1.2" opacity="0.45" />
      </g>
    </svg>
  );
}

export function SubjectArtwork({ subjectId, color }: { subjectId: string; color: string }) {
  switch (subjectId) {
    case 'biology-1st':
      return (
        <svg viewBox="0 0 180 150" fill="none" className="w-full h-full" aria-hidden="true">
          <g stroke={color} strokeWidth="1.2" opacity="0.16">
            <polygon points="124,14 142,24 142,44 124,54 106,44 106,24" />
            <polygon points="160,14 178,24 178,44 160,54 142,44 142,24" />
            <polygon points="142,44 160,54 160,74 142,84 124,74 124,54" />
            <circle cx="142" cy="64" r="4" fill={color} opacity="0.35" />
          </g>
          <g stroke={color} strokeLinecap="round" strokeLinejoin="round">
            <path d="M96 132 C102 82, 130 46, 168 32 C164 78, 138 118, 96 132 Z" fill={color} fillOpacity="0.08" strokeWidth="1.6" opacity="0.62" />
            <path d="M90 138 C114 108, 140 72, 166 34" strokeWidth="1.6" opacity="0.7" />
            <path d="M116 105 C115 90, 120 80, 128 73" strokeWidth="1.2" opacity="0.45" />
            <path d="M131 85 C130 72, 135 62, 143 56" strokeWidth="1.2" opacity="0.45" />
            <path d="M122 98 C134 99, 144 94, 152 86" strokeWidth="1.2" opacity="0.45" />
            <path d="M138 76 C148 76, 156 71, 162 64" strokeWidth="1.2" opacity="0.45" />
          </g>
        </svg>
      );
    case 'biology-2nd':
      return (
        <svg viewBox="0 0 180 150" fill="none" className="w-full h-full" aria-hidden="true">
          <g stroke={color} strokeLinecap="round">
            <path d="M108 16 C154 34, 98 66, 144 88 C172 102, 124 124, 152 142" strokeWidth="1.8" opacity="0.58" />
            <path d="M150 16 C104 34, 160 66, 114 88 C86 102, 134 124, 106 142" strokeWidth="1.8" opacity="0.34" />
            <line x1="118" y1="26" x2="140" y2="26" strokeWidth="1.4" opacity="0.42" />
            <line x1="126" y1="42" x2="132" y2="42" strokeWidth="1.4" opacity="0.42" />
            <line x1="114" y1="58" x2="144" y2="58" strokeWidth="1.4" opacity="0.42" />
            <line x1="120" y1="74" x2="138" y2="74" strokeWidth="1.4" opacity="0.42" />
            <line x1="112" y1="96" x2="146" y2="96" strokeWidth="1.4" opacity="0.42" />
            <line x1="118" y1="114" x2="140" y2="114" strokeWidth="1.4" opacity="0.42" />
            <line x1="114" y1="130" x2="144" y2="130" strokeWidth="1.4" opacity="0.42" />
          </g>
          <g stroke={color} opacity="0.22">
            <circle cx="82" cy="48" r="18" strokeWidth="1.2" strokeDasharray="3 3" />
            <circle cx="82" cy="48" r="6" fill={color} fillOpacity="0.25" strokeWidth="1.2" />
          </g>
        </svg>
      );
    case 'physics-1st':
      return (
        <svg viewBox="0 0 180 150" fill="none" className="w-full h-full" aria-hidden="true">
          <g stroke={color} strokeLinecap="round">
            <line x1="78" y1="126" x2="170" y2="126" strokeWidth="1.2" opacity="0.26" />
            <line x1="88" y1="22" x2="88" y2="134" strokeWidth="1.2" opacity="0.26" />
            <path d="M88 126 Q126 14 166 126" strokeWidth="1.8" strokeDasharray="4 4" opacity="0.58" />
            <line x1="88" y1="126" x2="138" y2="48" strokeWidth="1.8" opacity="0.68" />
            <polyline points="130,49 138,48 139,56" strokeWidth="1.8" opacity="0.68" />
            <path d="M108 126 A20 20 0 0 0 99 109" strokeWidth="1.3" opacity="0.45" />
            <circle cx="127" cy="70" r="4.5" fill={color} fillOpacity="0.22" strokeWidth="1.5" opacity="0.65" />
            <line x1="127" y1="70" x2="152" y2="70" strokeWidth="1.3" opacity="0.48" />
            <polyline points="147,66 152,70 147,74" strokeWidth="1.3" opacity="0.48" />
          </g>
        </svg>
      );
    case 'physics-2nd':
      return (
        <svg viewBox="0 0 180 150" fill="none" className="w-full h-full" aria-hidden="true">
          <g stroke={color} strokeLinecap="round">
            <line x1="74" y1="78" x2="174" y2="78" strokeWidth="1.1" opacity="0.25" />
            <path d="M74 78 C86 30, 102 30, 114 78 C126 126, 142 126, 154 78 C160 54, 168 46, 174 52" strokeWidth="1.9" opacity="0.64" />
            <path d="M74 78 C86 106, 102 106, 114 78 C126 50, 142 50, 154 78 C160 92, 168 96, 174 92" strokeWidth="1.3" strokeDasharray="3 3" opacity="0.4" />
            <ellipse cx="128" cy="78" rx="34" ry="52" strokeWidth="1.1" opacity="0.18" transform="rotate(-18 128 78)" />
            <ellipse cx="128" cy="78" rx="18" ry="34" strokeWidth="1.1" opacity="0.24" transform="rotate(-18 128 78)" />
            <circle cx="114" cy="78" r="3.5" fill={color} opacity="0.5" />
            <circle cx="154" cy="78" r="3.5" fill={color} opacity="0.5" />
          </g>
        </svg>
      );
    case 'chemistry-1st':
      return (
        <svg viewBox="0 0 180 150" fill="none" className="w-full h-full" aria-hidden="true">
          <g stroke={color} strokeLinecap="round" strokeLinejoin="round">
            <path d="M122 28 H144" strokeWidth="1.8" opacity="0.6" />
            <path d="M126 28 V58 L100 116 C97 123, 102 130, 110 130 H156 C164 130, 169 123, 166 116 L140 58 V28" strokeWidth="1.7" opacity="0.6" />
            <path d="M108 100 C122 94, 142 106, 158 100 L165 116 C167 122, 163 128, 156 128 H110 C103 128, 99 122, 101 116 Z" fill={color} fillOpacity="0.1" strokeWidth="1.2" opacity="0.5" />
            <circle cx="126" cy="112" r="3.5" strokeWidth="1.3" opacity="0.55" />
            <circle cx="141" cy="116" r="2.5" strokeWidth="1.3" opacity="0.45" />
            <circle cx="133" cy="86" r="3" strokeWidth="1.2" opacity="0.4" />
            <circle cx="130" cy="46" r="2" fill={color} opacity="0.35" />
            <ellipse cx="90" cy="54" rx="18" ry="7" strokeWidth="1.1" opacity="0.25" transform="rotate(-32 90 54)" />
            <ellipse cx="90" cy="54" rx="18" ry="7" strokeWidth="1.1" opacity="0.25" transform="rotate(32 90 54)" />
            <circle cx="90" cy="54" r="2.5" fill={color} opacity="0.4" />
          </g>
        </svg>
      );
    case 'chemistry-2nd':
      return (
        <svg viewBox="0 0 180 150" fill="none" className="w-full h-full" aria-hidden="true">
          <g stroke={color} strokeLinecap="round" strokeLinejoin="round">
            <polygon points="118,32 142,46 142,74 118,88 94,74 94,46" strokeWidth="1.8" opacity="0.62" />
            <circle cx="118" cy="60" r="13" strokeWidth="1.3" strokeDasharray="3 3" opacity="0.45" />
            <polygon points="142,74 166,88 166,116 142,130 118,116 118,88" strokeWidth="1.6" opacity="0.44" />
            <line x1="142" y1="81" x2="160" y2="91" strokeWidth="1.3" opacity="0.4" />
            <line x1="160" y1="112" x2="142" y2="123" strokeWidth="1.3" opacity="0.4" />
            <line x1="124" y1="112" x2="124" y2="92" strokeWidth="1.3" opacity="0.4" />
            <line x1="118" y1="32" x2="118" y2="14" strokeWidth="1.5" opacity="0.45" />
            <line x1="94" y1="74" x2="76" y2="84" strokeWidth="1.5" opacity="0.45" />
            <circle cx="118" cy="14" r="3" fill={color} opacity="0.45" />
            <circle cx="76" cy="84" r="3" fill={color} opacity="0.45" />
          </g>
        </svg>
      );
    case 'higher-math-1st':
      return (
        <svg viewBox="0 0 180 150" fill="none" className="w-full h-full" aria-hidden="true">
          <g stroke={color} opacity="0.14" strokeWidth="1">
            <line x1="82" y1="24" x2="168" y2="24" />
            <line x1="82" y1="52" x2="168" y2="52" />
            <line x1="82" y1="80" x2="168" y2="80" />
            <line x1="82" y1="108" x2="168" y2="108" />
            <line x1="96" y1="14" x2="96" y2="132" />
            <line x1="124" y1="14" x2="124" y2="132" />
            <line x1="152" y1="14" x2="152" y2="132" />
          </g>
          <g stroke={color} strokeLinecap="round">
            <line x1="78" y1="80" x2="170" y2="80" strokeWidth="1.3" opacity="0.38" />
            <line x1="124" y1="16" x2="124" y2="134" strokeWidth="1.3" opacity="0.38" />
            <path d="M82 126 C102 124, 110 34, 124 80 C138 126, 146 36, 166 26" strokeWidth="2" opacity="0.66" />
            <path d="M88 26 H82 V60 H88" strokeWidth="1.5" opacity="0.42" />
            <path d="M108 26 H114 V60 H108" strokeWidth="1.5" opacity="0.42" />
            <circle cx="92" cy="36" r="2" fill={color} opacity="0.45" />
            <circle cx="104" cy="36" r="2" fill={color} opacity="0.45" />
            <circle cx="92" cy="50" r="2" fill={color} opacity="0.45" />
            <circle cx="104" cy="50" r="2" fill={color} opacity="0.45" />
          </g>
        </svg>
      );
    case 'higher-math-2nd':
      return (
        <svg viewBox="0 0 180 150" fill="none" className="w-full h-full" aria-hidden="true">
          <g stroke={color} strokeLinecap="round">
            <ellipse cx="126" cy="78" rx="42" ry="26" strokeWidth="1.7" opacity="0.58" transform="rotate(-24 126 78)" />
            <ellipse cx="126" cy="78" rx="22" ry="42" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.34" transform="rotate(-24 126 78)" />
            <line x1="80" y1="78" x2="172" y2="78" strokeWidth="1.1" opacity="0.26" />
            <line x1="126" y1="22" x2="126" y2="134" strokeWidth="1.1" opacity="0.26" />
            <line x1="126" y1="78" x2="156" y2="42" strokeWidth="1.7" opacity="0.65" />
            <circle cx="156" cy="42" r="3.5" fill={color} opacity="0.6" />
            <path d="M90 34 Q112 78 90 122" strokeWidth="1.3" opacity="0.34" />
          </g>
        </svg>
      );
    case 'bangla-1st':
      return (
        <svg viewBox="0 0 180 150" fill="none" className="w-full h-full" aria-hidden="true">
          <circle cx="134" cy="72" r="46" stroke={color} strokeWidth="1.1" strokeDasharray="3 4" opacity="0.24" />
          <text x="132" y="98" textAnchor="middle" fill={color} fillOpacity="0.16" fontSize="78" fontWeight="700" fontFamily="serif">
            অ
          </text>
          <g stroke={color} strokeLinecap="round" opacity="0.54">
            <path d="M84 118 C104 110, 122 110, 134 122 C146 110, 162 110, 174 118" strokeWidth="1.6" />
            <path d="M92 128 C108 122, 122 122, 134 132 C146 122, 158 122, 168 128" strokeWidth="1.2" opacity="0.55" />
          </g>
        </svg>
      );
    case 'bangla-2nd':
      return (
        <svg viewBox="0 0 180 150" fill="none" className="w-full h-full" aria-hidden="true">
          <g stroke={color} strokeLinecap="round">
            <line x1="84" y1="36" x2="168" y2="36" strokeWidth="1.2" opacity="0.24" />
            <line x1="84" y1="98" x2="168" y2="98" strokeWidth="1.2" opacity="0.24" />
            <line x1="84" y1="118" x2="152" y2="118" strokeWidth="1.2" opacity="0.2" />
            <path d="M90 30 V126" strokeWidth="1.4" opacity="0.28" />
          </g>
          <text x="132" y="88" textAnchor="middle" fill={color} fillOpacity="0.16" fontSize="68" fontWeight="700" fontFamily="serif">
            ক
          </text>
          <g stroke={color} strokeWidth="1.5" opacity="0.5" strokeLinecap="round">
            <line x1="100" y1="110" x2="128" y2="110" />
            <line x1="136" y1="110" x2="160" y2="110" />
          </g>
        </svg>
      );
    case 'english-1st':
      return (
        <svg viewBox="0 0 180 150" fill="none" className="w-full h-full" aria-hidden="true">
          <text x="136" y="70" textAnchor="middle" fill={color} fillOpacity="0.14" fontSize="56" fontStyle="italic" fontFamily="Georgia, serif">
            Aa
          </text>
          <g stroke={color} strokeLinecap="round" strokeLinejoin="round">
            <path d="M84 82 C100 76, 118 78, 130 88 C142 78, 160 76, 174 82 V126 C160 120, 142 122, 130 132 C118 122, 100 120, 84 126 Z" fill={color} fillOpacity="0.06" strokeWidth="1.6" opacity="0.6" />
            <line x1="130" y1="88" x2="130" y2="132" strokeWidth="1.5" opacity="0.58" />
            <line x1="94" y1="96" x2="118" y2="98" strokeWidth="1.2" opacity="0.38" />
            <line x1="94" y1="108" x2="118" y2="110" strokeWidth="1.2" opacity="0.38" />
            <line x1="142" y1="98" x2="164" y2="96" strokeWidth="1.2" opacity="0.38" />
            <line x1="142" y1="110" x2="164" y2="108" strokeWidth="1.2" opacity="0.38" />
          </g>
        </svg>
      );
    case 'english-2nd':
      return (
        <svg viewBox="0 0 180 150" fill="none" className="w-full h-full" aria-hidden="true">
          <text x="140" y="84" textAnchor="middle" fill={color} fillOpacity="0.15" fontSize="76" fontFamily="Georgia, serif">
            §
          </text>
          <g stroke={color} strokeLinecap="round">
            <line x1="84" y1="38" x2="122" y2="38" strokeWidth="1.6" opacity="0.45" />
            <line x1="84" y1="52" x2="114" y2="52" strokeWidth="1.3" opacity="0.3" />
            <line x1="84" y1="106" x2="164" y2="106" strokeWidth="1.4" opacity="0.42" />
            <line x1="84" y1="120" x2="146" y2="120" strokeWidth="1.4" opacity="0.32" />
            <path d="M98 68 L112 88 L126 68" strokeWidth="1.3" opacity="0.38" />
            <circle cx="98" cy="68" r="2.2" fill={color} opacity="0.45" />
            <circle cx="112" cy="88" r="2.2" fill={color} opacity="0.45" />
            <circle cx="126" cy="68" r="2.2" fill={color} opacity="0.45" />
          </g>
        </svg>
      );
    case 'ict':
    default:
      return (
        <svg viewBox="0 0 420 140" fill="none" className="w-full h-full" aria-hidden="true">
          <g fill={color} fillOpacity="0.16" fontFamily="monospace" fontSize="11" fontWeight="600">
            <text x="128" y="32">01001101</text>
            <text x="304" y="34">10110010</text>
            <text x="150" y="122">11010100</text>
            <text x="318" y="118">00101101</text>
          </g>
          <g stroke={color} strokeLinecap="round" strokeLinejoin="round">
            <path d="M40 70 H156 L176 50 H210" strokeWidth="1.6" opacity="0.38" />
            <path d="M84 96 H172 L192 76 H210" strokeWidth="1.6" opacity="0.52" />
            <path d="M110 44 H164 L184 64 H210" strokeWidth="1.4" opacity="0.32" />
            <path d="M270 50 H322 L342 30 H396" strokeWidth="1.6" opacity="0.46" />
            <path d="M270 70 H396" strokeWidth="1.8" opacity="0.58" />
            <path d="M270 90 H320 L340 110 H396" strokeWidth="1.6" opacity="0.38" />
            <rect x="210" y="40" width="60" height="60" rx="10" fill={color} fillOpacity="0.08" strokeWidth="1.8" opacity="0.68" />
            <rect x="224" y="54" width="32" height="32" rx="5" strokeWidth="1.4" opacity="0.52" />
            <circle cx="240" cy="70" r="4" fill={color} opacity="0.55" />
            <circle cx="40" cy="70" r="3" fill={color} opacity="0.4" />
            <circle cx="84" cy="96" r="3.5" fill={color} opacity="0.52" />
            <circle cx="110" cy="44" r="3" fill={color} opacity="0.35" />
            <circle cx="396" cy="70" r="3.5" fill={color} opacity="0.55" />
            <circle cx="342" cy="30" r="3" fill={color} opacity="0.42" />
            <circle cx="340" cy="110" r="3" fill={color} opacity="0.42" />
          </g>
        </svg>
      );
  }
}
