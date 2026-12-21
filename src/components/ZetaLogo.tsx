import React from 'react';

interface ZetaLogoProps {
  size?: number;
  scanning?: boolean;
  variant?: 'default' | 'print';
  className?: string;
}

/**
 * Custom animated geometric emblem for ZetaWHOIS:
 * Hexagonal shield with subtle breathing halo, gently orbiting aperture arc,
 * shimmering signal sweep across the bold Zeta ("Z") glyph, and alternating nodes.
 */
export const ZetaLogo: React.FC<ZetaLogoProps> = ({
  size = 32,
  scanning = false,
  variant = 'default',
  className = '',
}) => {
  const isPrint = variant === 'print';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {/* Subtle outer pulse ring when alive on screen */}
      {!isPrint && (
        <polygon
          points="32,1.8 58.3,17 58.3,47 32,62.2 5.7,47 5.7,17"
          className="zeta-shield-pulse stroke-blue-500/60 dark:stroke-blue-400/60"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}

      {/* Outer hexagonal precision shield */}
      <polygon
        points="32,4 56.4,18.1 56.4,45.9 32,60 7.6,45.9 7.6,18.1"
        className={
          isPrint
            ? 'fill-slate-900 stroke-blue-700'
            : 'fill-slate-900 dark:fill-slate-900 stroke-blue-600/90 dark:stroke-blue-400/90'
        }
        strokeWidth="2.1"
        strokeLinejoin="round"
      />

      {/* Inner hairline reference ring */}
      <circle
        cx="32"
        cy="32"
        r="20"
        className={
          isPrint ? 'stroke-slate-600' : 'stroke-slate-700/75 dark:stroke-slate-600/75'
        }
        strokeWidth="1"
      />

      {/* Gently orbiting aperture arc ring (speeds up during active scans) */}
      <g className={isPrint ? '' : scanning ? 'zeta-orbit-active' : 'zeta-orbit-idle'}>
        <circle
          cx="32"
          cy="32"
          r="20"
          className="stroke-blue-400"
          strokeWidth="2"
          strokeLinecap="round"
          strokeDasharray="17 24.8"
          strokeDashoffset="5"
          opacity={scanning ? 1 : 0.85}
        />
        <circle cx="32" cy="12" r="2.1" className="fill-blue-300" />
        <circle cx="32" cy="52" r="1.5" className="fill-blue-400/75" />
      </g>

      {/* Bold geometric Zeta signal path */}
      <path
        d="M21 21.5H43L21.5 42.5H43"
        className={`${!isPrint ? 'zeta-draw-on-mount' : ''} stroke-white`}
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Alive signal shimmer (fast radar sweep when scanning, calm pulse when idle) */}
      {!isPrint && (
        <path
          d="M21 21.5H43L21.5 42.5H43"
          className={
            scanning
              ? 'zeta-sweep-active stroke-blue-400'
              : 'zeta-shimmer-idle stroke-sky-300'
          }
          strokeWidth={scanning ? '2.2' : '1.9'}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}

      {/* Subtle alternating endpoint nodes */}
      <circle
        cx="21"
        cy="21.5"
        r="2.2"
        className={`fill-blue-300 ${!isPrint ? 'zeta-node-idle' : ''}`}
      />
      <circle
        cx="43"
        cy="42.5"
        r="2.2"
        className={`fill-blue-300 ${!isPrint ? 'zeta-node-idle zeta-node-delayed' : ''}`}
      />
    </svg>
  );
};

interface TekzilverMarkProps {
  compact?: boolean;
}

/**
 * Refined geometric badge and wordmark for "Powered by Tekzilver" branding
 * used in the footer and printed forensic reports.
 */
export const TekzilverMark: React.FC<TekzilverMarkProps> = ({ compact = false }) => {
  return (
    <span className="inline-flex items-center gap-1.5 align-middle">
      <svg
        width={compact ? 14 : 16}
        height={compact ? 14 : 16}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M12 2L21 7V17L12 22L3 17V7L12 2Z"
          className="stroke-slate-500 dark:stroke-slate-400 fill-slate-100 dark:fill-slate-800 print:fill-white print:stroke-slate-700"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path
          d="M8 9H16M12 9V16"
          className="stroke-slate-800 dark:stroke-slate-200 print:stroke-slate-900"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
      </svg>
      <span className="font-semibold tracking-tight text-slate-800 dark:text-slate-100 print:text-slate-900">
        Tekzilver
      </span>
    </span>
  );
};
