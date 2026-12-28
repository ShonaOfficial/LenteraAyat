function parseHexRgb(hex?: string): [number, number, number] | null {
  const cleaned = String(hex || '').replace(/^#/, '').trim();
  if (!/^[0-9A-Fa-f]{6}$/.test(cleaned)) return null;
  return [
    parseInt(cleaned.slice(0, 2), 16),
    parseInt(cleaned.slice(2, 4), 16),
    parseInt(cleaned.slice(4, 6), 16),
  ];
}

function colorDist(a: [number, number, number], b: [number, number, number]): number {
  const dr = a[0] - b[0];
  const dg = a[1] - b[1];
  const db = a[2] - b[2];
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Detects whether a QR PNG already contains an embedded center logo.
 * Protects against stamping a second fallback logo if a proxy/CDN strips X-QR-Logo-Applied.
 */
export function hasEmbeddedCenterLogo(
  img: HTMLImageElement,
  fgHex = '06211F',
  bgHex = 'FFFFFF'
): boolean {
  try {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h || w < 64 || h < 64) return false;

    const sampleSize = Math.max(12, Math.round(Math.min(w, h) * 0.14));
    const sx = Math.round((w - sampleSize) / 2);
    const sy = Math.round((h - sampleSize) / 2);

    const canvas = document.createElement('canvas');
    canvas.width = sampleSize;
    canvas.height = sampleSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return false;

    ctx.drawImage(img, sx, sy, sampleSize, sampleSize, 0, 0, sampleSize, sampleSize);
    const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

    const fg = parseHexRgb(fgHex) || [6, 33, 31];
    const bg = parseHexRgb(bgHex) || [255, 255, 255];
    const total = sampleSize * sampleSize;
    let nonQrColorCount = 0;

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 200) continue;
      const rgb: [number, number, number] = [data[i], data[i + 1], data[i + 2]];
      const dFg = colorDist(rgb, fg);
      const dBg = colorDist(rgb, bg);
      // Allow anti-aliased blending between fg and bg; flag colors clearly outside that pair
      if (Math.min(dFg, dBg) > 65) {
        const abX = fg[0] - bg[0];
        const abY = fg[1] - bg[1];
        const abZ = fg[2] - bg[2];
        const abLenSq = abX * abX + abY * abY + abZ * abZ || 1;
        const t = Math.max(
          0,
          Math.min(
            1,
            ((rgb[0] - bg[0]) * abX + (rgb[1] - bg[1]) * abY + (rgb[2] - bg[2]) * abZ) / abLenSq
          )
        );
        const proj: [number, number, number] = [
          bg[0] + t * abX,
          bg[1] + t * abY,
          bg[2] + t * abZ,
        ];
        if (colorDist(rgb, proj) > 55) {
          nonQrColorCount += 1;
        }
      }
    }

    return nonQrColorCount / total >= 0.04;
  } catch {
    return false;
  }
}

/**
 * Returns true if the hex color is bright enough to serve as a QR quiet-zone background.
 */
export function isLightQrBackground(hex?: string): boolean {
  const rgb = parseHexRgb(hex);
  if (!rgb) return true;
  const luminance = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  return luminance >= 0.72;
}
