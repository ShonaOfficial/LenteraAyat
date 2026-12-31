export type PosterColorTone =
  | 'sage'
  | 'olive'
  | 'caramel'
  | 'steel'
  | 'terracotta'
  | 'plum'
  | 'quran'
  | 'amber'
  | 'teal'
  | 'rose';

export interface PosterTilePalette {
  tone: PosterColorTone;
  ribbonHex: string;
  tileClass: string;
}

export const POSTER_PALETTES: Record<PosterColorTone, PosterTilePalette> = {
  sage: {
    tone: 'sage',
    ribbonHex: '#5c8d71',
    tileClass: 'la-tile-sage',
  },
  olive: {
    tone: 'olive',
    ribbonHex: '#768c45',
    tileClass: 'la-tile-olive',
  },
  caramel: {
    tone: 'caramel',
    ribbonHex: '#d97736',
    tileClass: 'la-tile-caramel',
  },
  steel: {
    tone: 'steel',
    ribbonHex: '#3e6d9c',
    tileClass: 'la-tile-steel',
  },
  terracotta: {
    tone: 'terracotta',
    ribbonHex: '#b85042',
    tileClass: 'la-tile-terracotta',
  },
  plum: {
    tone: 'plum',
    ribbonHex: '#7a4f7b',
    tileClass: 'la-tile-plum',
  },
  quran: {
    tone: 'quran',
    ribbonHex: '#1e5f4d',
    tileClass: 'la-tile-quran',
  },
  amber: {
    tone: 'amber',
    ribbonHex: '#d97706',
    tileClass: 'la-tile-amber',
  },
  teal: {
    tone: 'teal',
    ribbonHex: '#25877e',
    tileClass: 'la-tile-teal',
  },
  rose: {
    tone: 'rose',
    ribbonHex: '#c9536e',
    tileClass: 'la-tile-rose',
  },
};

const MENU_TONE_BY_ID: Record<string, PosterColorTone> = {
  home: 'quran',
  statistik: 'steel',
  quest: 'amber',
  inbox: 'teal',
  profile: 'plum',
  admin: 'terracotta',
  susun_ayat: 'caramel',
  quran: 'quran',
  iqra: 'sage',
  kuis_ayat: 'plum',
  doa: 'rose',
  dzikir: 'olive',
  tasbih: 'teal',
  ruqyah: 'steel',
  kuis_hadits: 'amber',
  ramadhan: 'plum',
  bekam: 'terracotta',
  kiblat: 'steel',
  umroh: 'olive',
  sholat: 'sage',
  jenazah: 'plum',
  support: 'rose',
  kisah_nabi: 'caramel',
  kisah_sahabat: 'olive',
  settings: 'steel',
};

export function getMenuPalette(menuId: string): PosterTilePalette {
  const tone = MENU_TONE_BY_ID[menuId];
  if (tone && tone in POSTER_PALETTES) {
    return POSTER_PALETTES[tone];
  }
  return POSTER_PALETTES.sage;
}

export const IQRO_RIBBON_COLORS = [
  '#5c8d71', // 1: Sage
  '#768c45', // 2: Olive
  '#d97736', // 3: Caramel
  '#3e6d9c', // 4: Steel
  '#b85042', // 5: Terracotta
  '#7a4f7b', // 6: Plum
] as const;
