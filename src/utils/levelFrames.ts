export interface LevelFrameStyle {
  level: number;
  tierIndex: number;
  tierName: string;
  rarityLabel: string;
  /** Primary conic gradient CSS for the frame border ring */
  ringGradient: string;
  /** Outer glow shadow */
  glowShadow: string;
  /** Corner ornament color */
  accentColor: string;
  /** Secondary highlight color */
  highlightColor: string;
  /** Badge background gradient */
  badgeGradient: string;
  /** Badge text color */
  badgeTextColor: string;
  /** Unique deterministic ornament variant (0..5) */
  ornamentVariant: number;
  /** Rotation angle unique per level */
  angleDeg: number;
  /** Shows animated shimmer / aurora glow on high levels */
  isRadiant: boolean;
  /** Shows top crown/star crest */
  crestType: 'none' | 'dot' | 'diamond' | 'crescent' | 'star' | 'crown';
}

interface TierSpec {
  minLevel: number;
  tierName: string;
  rarityLabel: string;
  colors: [string, string, string];
  accent: string;
  highlight: string;
  glow: string;
  badgeGrad: string;
  badgeText: string;
  crest: LevelFrameStyle['crestType'];
  radiant: boolean;
}

const FRAME_TIERS: TierSpec[] = [
  {
    minLevel: 1,
    tierName: 'Batu Zamrud',
    rarityLabel: 'Dasar',
    colors: ['#64748b', '#94a3b8', '#475569'],
    accent: '#94a3b8',
    highlight: '#e2e8f0',
    glow: '0 4px 14px -2px rgba(71, 85, 105, 0.32)',
    badgeGrad: 'linear-gradient(135deg, #475569 0%, #64748b 100%)',
    badgeText: '#f8fafc',
    crest: 'none',
    radiant: false,
  },
  {
    minLevel: 3,
    tierName: 'Daun Zaitun',
    rarityLabel: 'Klasik',
    colors: ['#4d7c5f', '#84a98c', '#3b6149'],
    accent: '#84a98c',
    highlight: '#d8f3dc',
    glow: '0 5px 16px -2px rgba(77, 124, 95, 0.38)',
    badgeGrad: 'linear-gradient(135deg, #3b6149 0%, #52796f 100%)',
    badgeText: '#f0fdf4',
    crest: 'dot',
    radiant: false,
  },
  {
    minLevel: 5,
    tierName: 'Zamrud Muda',
    rarityLabel: 'Halus',
    colors: ['#0f766e', '#2dd4bf', '#115e59'],
    accent: '#2dd4bf',
    highlight: '#ccfbf1',
    glow: '0 6px 18px -2px rgba(20, 184, 166, 0.42)',
    badgeGrad: 'linear-gradient(135deg, #0f766e 0%, #14b8a6 100%)',
    badgeText: '#f0fdfa',
    crest: 'dot',
    radiant: false,
  },
  {
    minLevel: 10,
    tierName: 'Pirus Samudra',
    rarityLabel: 'Langka',
    colors: ['#0284c7', '#38bdf8', '#0e7490'],
    accent: '#38bdf8',
    highlight: '#e0f2fe',
    glow: '0 6px 20px -2px rgba(14, 165, 233, 0.46)',
    badgeGrad: 'linear-gradient(135deg, #0369a1 0%, #0ea5e9 100%)',
    badgeText: '#f0f9ff',
    crest: 'diamond',
    radiant: false,
  },
  {
    minLevel: 15,
    tierName: 'Safir Langit',
    rarityLabel: 'Istimewa',
    colors: ['#2563eb', '#60a5fa', '#3730a3'],
    accent: '#60a5fa',
    highlight: '#dbeafe',
    glow: '0 7px 22px -2px rgba(37, 99, 235, 0.48)',
    badgeGrad: 'linear-gradient(135deg, #1d4ed8 0%, #4f46e5 100%)',
    badgeText: '#eff6ff',
    crest: 'diamond',
    radiant: false,
  },
  {
    minLevel: 20,
    tierName: 'Kecubung Senja',
    rarityLabel: 'Epik',
    colors: ['#7c3aed', '#c084fc', '#4c1d95'],
    accent: '#c084fc',
    highlight: '#f3e8ff',
    glow: '0 8px 24px -2px rgba(124, 58, 237, 0.5)',
    badgeGrad: 'linear-gradient(135deg, #6d28d9 0%, #a855f7 100%)',
    badgeText: '#faf5ff',
    crest: 'crescent',
    radiant: true,
  },
  {
    minLevel: 30,
    tierName: 'Mawar Fajar',
    rarityLabel: 'Mulia',
    colors: ['#be185d', '#f472b6', '#fb923c'],
    accent: '#f472b6',
    highlight: '#fce7f3',
    glow: '0 8px 26px -2px rgba(219, 39, 119, 0.46)',
    badgeGrad: 'linear-gradient(135deg, #be185d 0%, #ec4899 55%, #f97316 100%)',
    badgeText: '#fff1f2',
    crest: 'crescent',
    radiant: true,
  },
  {
    minLevel: 40,
    tierName: 'Perak Purnama',
    rarityLabel: 'Elit',
    colors: ['#cbd5e1', '#f8fafc', '#64748b'],
    accent: '#e2e8f0',
    highlight: '#ffffff',
    glow: '0 8px 26px -2px rgba(148, 163, 184, 0.55)',
    badgeGrad: 'linear-gradient(135deg, #475569 0%, #94a3b8 55%, #334155 100%)',
    badgeText: '#f8fafc',
    crest: 'star',
    radiant: true,
  },
  {
    minLevel: 50,
    tierName: 'Emas Lentera',
    rarityLabel: 'Legenda',
    colors: ['#b45309', '#fbbf24', '#d97706'],
    accent: '#fbbf24',
    highlight: '#fef3c7',
    glow: '0 10px 28px -2px rgba(245, 158, 11, 0.56)',
    badgeGrad: 'linear-gradient(135deg, #b45309 0%, #f59e0b 52%, #d97706 100%)',
    badgeText: '#fffbeb',
    crest: 'star',
    radiant: true,
  },
  {
    minLevel: 75,
    tierName: 'Delima Istiqomah',
    rarityLabel: 'Agung',
    colors: ['#9f1239', '#fb7185', '#f59e0b'],
    accent: '#fbbf24',
    highlight: '#ffe4e6',
    glow: '0 10px 30px -2px rgba(225, 29, 72, 0.54)',
    badgeGrad: 'linear-gradient(135deg, #881337 0%, #e11d48 52%, #f59e0b 100%)',
    badgeText: '#fff1f2',
    crest: 'crown',
    radiant: true,
  },
  {
    minLevel: 100,
    tierName: "Cahaya Qur'an",
    rarityLabel: 'Paripurna',
    colors: ['#10b981', '#fbbf24', '#38bdf8'],
    accent: '#fde68a',
    highlight: '#ffffff',
    glow: '0 12px 34px -2px rgba(245, 158, 11, 0.62), 0 0 18px rgba(16, 185, 129, 0.45)',
    badgeGrad: 'linear-gradient(135deg, #047857 0%, #10b981 36%, #f59e0b 72%, #0284c7 100%)',
    badgeText: '#ffffff',
    crest: 'crown',
    radiant: true,
  },
];

// Harmonious subtle accent palette mixed per level so even adjacent levels look unique
const LEVEL_ACCENT_SWATCHES = [
  '#f59e0b', // amber
  '#14b8a6', // teal
  '#38bdf8', // sky
  '#a78bfa', // violet
  '#fb7185', // rose
  '#34d399', // emerald
  '#fbbf24', // gold
  '#818cf8', // indigo
  '#f472b6', // pink
  '#22d3ee', // cyan
];

export const LEVEL_FRAME_SHOWCASE_LEVELS = [1, 3, 5, 10, 15, 20, 30, 40, 50, 75, 100];

export function getLevelFrameStyle(rawLevel: number): LevelFrameStyle {
  const level = Math.max(1, Math.floor(Number(rawLevel) || 1));
  let tierIndex = 0;
  for (let i = 0; i < FRAME_TIERS.length; i += 1) {
    if (level >= FRAME_TIERS[i].minLevel) tierIndex = i;
  }
  const tier = FRAME_TIERS[tierIndex];

  // Unique deterministic twist per level so every level has its own visual identity
  const angleDeg = (level * 47 + tierIndex * 31) % 360;
  const swatch = LEVEL_ACCENT_SWATCHES[(level * 3 + tierIndex) % LEVEL_ACCENT_SWATCHES.length];
  const ornamentVariant = level % 6;
  const [c1, c2, c3] = tier.colors;

  const ringGradient =
    level >= 100
      ? `conic-gradient(from ${angleDeg}deg, ${c1}, ${swatch}, ${c2}, ${c3}, ${tier.highlight}, ${c1})`
      : level === 1
        ? `conic-gradient(from ${angleDeg}deg, ${c1}, ${c2}, ${c3}, ${c2}, ${c1})`
        : `conic-gradient(from ${angleDeg}deg, ${c1}, ${c2}, ${swatch}, ${tier.highlight}, ${c3}, ${c1})`;

  return {
    level,
    tierIndex,
    tierName: tier.tierName,
    rarityLabel: tier.rarityLabel,
    ringGradient,
    glowShadow: tier.glow,
    accentColor: level % 2 === 0 ? swatch : tier.accent,
    highlightColor: tier.highlight,
    badgeGradient: tier.badgeGrad,
    badgeTextColor: tier.badgeText,
    ornamentVariant,
    angleDeg,
    isRadiant: tier.radiant,
    crestType: tier.crest,
  };
}
