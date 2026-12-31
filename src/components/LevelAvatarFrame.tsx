import type { ReactNode } from 'react';
import { getLevelFrameStyle } from '../utils/levelFrames';

interface LevelAvatarFrameProps {
  level: number;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showLevelBadge?: boolean;
  className?: string;
  children: ReactNode;
}

const SIZE_CONFIG = {
  xs: { pad: 'p-[2px]', radius: 'rounded-[14px]', innerRadius: 'rounded-[12px]', badge: 'text-[8px] px-1 py-0.2', crest: 12 },
  sm: { pad: 'p-[3px]', radius: 'rounded-[18px]', innerRadius: 'rounded-[15px]', badge: 'text-[9px] px-1.5 py-0.5', crest: 14 },
  md: { pad: 'p-[3.5px]', radius: 'rounded-[22px]', innerRadius: 'rounded-[18px]', badge: 'text-[9.5px] px-1.5 py-0.5', crest: 16 },
  lg: { pad: 'p-[4px]', radius: 'rounded-[26px]', innerRadius: 'rounded-[22px]', badge: 'text-[10px] px-2 py-0.5', crest: 18 },
  xl: { pad: 'p-[5px]', radius: 'rounded-[28px] sm:rounded-[32px]', innerRadius: 'rounded-[23px] sm:rounded-[27px]', badge: 'text-[10px] px-2 py-0.5', crest: 20 },
} as const;

function CrestGlyph({
  type,
  color,
  highlight,
  size,
}: {
  type: ReturnType<typeof getLevelFrameStyle>['crestType'];
  color: string;
  highlight: string;
  size: number;
}) {
  if (type === 'none') return null;

  if (type === 'dot') {
    return (
      <span
        className="block rounded-full border border-white/80 shadow-sm"
        style={{
          width: Math.max(7, size * 0.55),
          height: Math.max(7, size * 0.55),
          background: `radial-gradient(circle at 35% 35%, ${highlight}, ${color})`,
        }}
      />
    );
  }

  if (type === 'diamond') {
    return (
      <span
        className="block rotate-45 border border-white/85 shadow-sm"
        style={{
          width: Math.max(8, size * 0.56),
          height: Math.max(8, size * 0.56),
          background: `linear-gradient(135deg, ${highlight}, ${color})`,
        }}
      />
    );
  }

  if (type === 'crescent') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="drop-shadow">
        <path
          d="M15.5 3.5a8.5 8.5 0 1 0 5 15.2A7 7 0 1 1 15.5 3.5Z"
          fill={highlight}
          stroke={color}
          strokeWidth="1.2"
        />
      </svg>
    );
  }

  if (type === 'star') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="drop-shadow">
        <path
          d="M12 2l2.4 6.2L21 9.1l-5 4.2 1.6 6.7L12 16.4 6.4 20 8 13.3 3 9.1l6.6-.9L12 2z"
          fill={highlight}
          stroke={color}
          strokeWidth="1.2"
        />
      </svg>
    );
  }

  // crown
  return (
    <svg width={size + 2} height={size} viewBox="0 0 26 22" aria-hidden="true" className="drop-shadow-md">
      <path
        d="M3 17L1.5 6.5l6 4.5L13 3l5.5 8 6-4.5L23 17H3z"
        fill={highlight}
        stroke={color}
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <rect x="4" y="17.5" width="18" height="2.6" rx="1.3" fill={color} />
    </svg>
  );
}

/**
 * Wraps any square avatar with a unique decorative frame based on the user's Level.
 * Each level produces a distinct gradient angle, accent harmony, and ornament variant.
 */
export function LevelAvatarFrame({
  level,
  size = 'xl',
  showLevelBadge = false,
  className = '',
  children,
}: LevelAvatarFrameProps) {
  const frame = getLevelFrameStyle(level);
  const s = SIZE_CONFIG[size];

  // Deterministic corner/edge ornament positions based on ornamentVariant (0..5)
  const showTopBottomPips = frame.level >= 5 && (frame.ornamentVariant === 0 || frame.ornamentVariant === 3 || frame.ornamentVariant === 5);
  const showSidePips = frame.level >= 10 && (frame.ornamentVariant === 1 || frame.ornamentVariant === 2 || frame.ornamentVariant === 4 || frame.ornamentVariant === 5);
  const showCornerJewels = frame.level >= 20 && (frame.ornamentVariant >= 2 || frame.level >= 50);

  return (
    <div
      className={`relative inline-flex items-center justify-center ${s.pad} ${s.radius} ${className}`}
      style={{
        background: frame.ringGradient,
        boxShadow: frame.glowShadow,
      }}
      title={`Bingkai Level ${frame.level} · ${frame.tierName} (${frame.rarityLabel})`}
    >
      {/* Subtle radiant outer ring on high tiers */}
      {frame.isRadiant && (
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute -inset-[2px] ${s.radius} opacity-45 blur-[3px]`}
          style={{ background: frame.ringGradient }}
        />
      )}

      {/* Inner surface bezel separating frame from avatar */}
      <div className={`relative z-[1] w-full h-full ${s.innerRadius} bg-[var(--surface-strong)] p-[2px] overflow-hidden`}>
        <div className={`w-full h-full ${s.innerRadius} overflow-hidden`}>{children}</div>
      </div>

      {/* Top crest emblem */}
      {frame.crestType !== 'none' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 z-[3]"
        >
          <CrestGlyph
            type={frame.crestType}
            color={frame.accentColor}
            highlight={frame.highlightColor}
            size={s.crest}
          />
        </span>
      )}

      {/* Optional top/bottom or side jewel studs for per-level uniqueness */}
      {showTopBottomPips && !showLevelBadge && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-1 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full border border-white/80 z-[3] shadow-sm"
          style={{ background: frame.accentColor }}
        />
      )}
      {showSidePips && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 -left-1 -translate-y-1/2 w-1.5 h-3 rounded-full border border-white/75 z-[3]"
            style={{ background: frame.highlightColor }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 -right-1 -translate-y-1/2 w-1.5 h-3 rounded-full border border-white/75 z-[3]"
            style={{ background: frame.highlightColor }}
          />
        </>
      )}
      {showCornerJewels && (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1.5 right-1.5 w-2 h-2 rotate-45 border border-white/90 z-[3] shadow-sm"
            style={{ background: frame.highlightColor }}
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1.5 left-1.5 w-2 h-2 rotate-45 border border-white/90 z-[3] shadow-sm"
            style={{ background: frame.accentColor }}
          />
        </>
      )}

      {/* Optional level badge at bottom */}
      {showLevelBadge && (
        <span
          className={`pointer-events-none absolute -bottom-2 left-1/2 -translate-x-1/2 z-[4] rounded-full font-black tabular-nums leading-none border border-white/80 shadow-md whitespace-nowrap ${s.badge}`}
          style={{
            background: frame.badgeGradient,
            color: frame.badgeTextColor,
          }}
        >
          Lv.{frame.level}
        </span>
      )}
    </div>
  );
}
