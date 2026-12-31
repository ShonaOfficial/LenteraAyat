import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Share2, X } from 'lucide-react';
import { CLOUDFLARE_API_BASE } from '../../data/constants';
import {
  appendShareAttribution,
  getActiveShareAttribution,
  getCachedQrConfig,
} from '../../utils/cloudSync';
import { hasEmbeddedCenterLogo, isLightQrBackground } from '../../utils/qrVisual';
import { emitQuestActivity } from '../../utils/quests';

export interface QuoteCardData {
  source: string;
  arabic: string;
  latin?: string;
  translation: string;
  kind?: 'ayat' | 'doa' | 'dzikir';
  surahNo?: number;
  ayatNo?: number;
  itemId?: string;
  url?: string;
}

interface QuoteShareModalProps {
  open: boolean;
  quote: QuoteCardData | null;
  onClose: () => void;
  onToast?: (msg: string) => void;
}

type CardTheme = 'emerald' | 'sepia';

function loadImageSafe(
  src: string,
  crossOrigin?: 'anonymous' | 'use-credentials'
): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = crossOrigin;
    let settled = false;
    const done = (val: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(val);
    };
    const timer = window.setTimeout(() => done(null), 5000);
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
  });
}

function getHomeDisplayUrl(fullUrl: string): string {
  if (fullUrl) {
    try {
      const parsed = new URL(fullUrl);
      if (parsed.host) return parsed.host;
    } catch {
      // Fallback below
    }
  }
  if (typeof window !== 'undefined' && window.location.host) {
    return window.location.host;
  }
  return 'lentera-ayat.vercel.app';
}

function resolveFullShareUrl(quoteUrl?: string): string {
  const trimmed = (quoteUrl || '').trim();
  if (trimmed) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return appendShareAttribution(parsed.toString());
      }
    } catch {
      // Ignore malformed URL
    }
  }
  if (typeof window !== 'undefined' && window.location.origin) {
    return appendShareAttribution(window.location.origin);
  }
  return appendShareAttribution('https://lentera-ayat.vercel.app');
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    const usedCount = lines.join(' ').split(/\s+/).filter(Boolean).length;
    const rest = words.slice(usedCount).join(' ');
    if (rest.length > current.length && ctx.measureText(rest).width > maxWidth) {
      let truncated = current;
      while (truncated.length > 0 && ctx.measureText(`${truncated}…`).width > maxWidth) {
        truncated = truncated.slice(0, -1).trimEnd();
      }
      lines.push(`${truncated}…`);
    } else {
      lines.push(current);
    }
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawLanternEmblem(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  gold: string,
  scale = 1
) {
  ctx.save();
  ctx.translate(cx, cy);
  if (scale !== 1) ctx.scale(scale, scale);
  // Subtle halo
  const halo = ctx.createRadialGradient(0, -6, 2, 0, -6, 42);
  halo.addColorStop(0, 'rgba(253, 230, 138, 0.35)');
  halo.addColorStop(1, 'rgba(253, 230, 138, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, -6, 42, 0, Math.PI * 2);
  ctx.fill();

  // Ring + dome
  ctx.strokeStyle = gold;
  ctx.fillStyle = gold;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, -26, 4, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, -16, 8, Math.PI, 0, false);
  ctx.fill();

  // Lantern body
  drawRoundedRect(ctx, -11, -15, 22, 22, 5);
  ctx.fillStyle = '#0f3d31';
  ctx.fill();
  ctx.strokeStyle = gold;
  ctx.lineWidth = 2.2;
  ctx.stroke();

  // Flame
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.quadraticCurveTo(5, -3, 0, 2);
  ctx.quadraticCurveTo(-5, -3, 0, -10);
  ctx.fill();

  // Open book below
  ctx.fillStyle = '#fdfbf6';
  ctx.strokeStyle = gold;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, 18);
  ctx.quadraticCurveTo(-14, 12, -26, 15);
  ctx.lineTo(-26, 28);
  ctx.quadraticCurveTo(-14, 25, 0, 31);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(0, 18);
  ctx.quadraticCurveTo(14, 12, 26, 15);
  ctx.lineTo(26, 28);
  ctx.quadraticCurveTo(14, 25, 0, 31);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function QuoteShareModal({ open, quote, onClose, onToast }: QuoteShareModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderSeqRef = useRef(0);
  const [theme, setTheme] = useState<CardTheme>('emerald');
  const [rendering, setRendering] = useState(false);

  const renderCard = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || !quote) return;
    const seq = ++renderSeqRef.current;
    setRendering(true);

    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
    } catch {
      // Ignore font API errors
    }

    const qrCfg = getCachedQrConfig();
    const fullShareUrl = resolveFullShareUrl(quote.url);
    const homeDisplayUrl = getHomeDisplayUrl(fullShareUrl);

    // Preload QR image (via server proxy so API key stays private & CORS is clean)
    let qrImg: HTMLImageElement | null = null;
    let qrObjectUrl = '';
    let logoAppliedByServer = false;
    let logoImg: HTMLImageElement | null = null;
    let usingDefaultLogo = false;
    if (qrCfg.enabled) {
      const qrEndpoint = `${CLOUDFLARE_API_BASE}/api/qr?data=${encodeURIComponent(fullShareUrl)}`;
      const loadQrFromProxy = async (): Promise<HTMLImageElement | null> => {
        try {
          const resp = await fetch(qrEndpoint, { cache: 'no-cache' });
          if (!resp.ok) return null;
          const ct = resp.headers.get('content-type') || '';
          if (!ct.startsWith('image/')) return null;
          logoAppliedByServer = resp.headers.get('X-QR-Logo-Applied') === '1';
          const blob = await resp.blob();
          qrObjectUrl = URL.createObjectURL(blob);
          return await loadImageSafe(qrObjectUrl);
        } catch {
          return await loadImageSafe(qrEndpoint, 'anonymous');
        }
      };
      qrImg = await loadQrFromProxy();
      if (qrImg && !logoAppliedByServer && hasEmbeddedCenterLogo(qrImg, qrCfg.fg, qrCfg.bg)) {
        logoAppliedByServer = true;
      }

      // Only load fallback overlay logo if server did not embed one natively
      if (qrImg && qrCfg.showLogo && !logoAppliedByServer) {
        const customLogoUrl = (qrCfg.logoUrl || '').trim();
        if (customLogoUrl) {
          const isExternalHttp = /^https?:\/\//i.test(customLogoUrl);
          const customImg = await loadImageSafe(
            customLogoUrl,
            isExternalHttp ? 'anonymous' : undefined
          );
          if (customImg) {
            logoImg = customImg;
            usingDefaultLogo = false;
          }
        }
        if (!logoImg) {
          const defImg = await loadImageSafe('/pwa-192x192.png');
          if (defImg) {
            logoImg = defImg;
            usingDefaultLogo = true;
          }
        }
      }
    }

    const headerLogoImg = await loadImageSafe('/pwa-192x192.png');

    if (seq !== renderSeqRef.current) {
      if (qrObjectUrl) URL.revokeObjectURL(qrObjectUrl);
      return;
    }

    const W = 1080;
    const H = 1350;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setRendering(false);
      return;
    }

    const isEmerald = theme === 'emerald';
    const bgGrad = ctx.createLinearGradient(0, 0, W, H);
    if (isEmerald) {
      bgGrad.addColorStop(0, '#072a25');
      bgGrad.addColorStop(0.52, '#0c3f34');
      bgGrad.addColorStop(1, '#041a18');
    } else {
      bgGrad.addColorStop(0, '#fbf5e6');
      bgGrad.addColorStop(0.55, '#f2e6cf');
      bgGrad.addColorStop(1, '#e8d7b9');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, H);

    // Ambient glow
    const glow = ctx.createRadialGradient(W / 2, 280, 40, W / 2, 280, 520);
    if (isEmerald) {
      glow.addColorStop(0, 'rgba(45, 212, 191, 0.16)');
      glow.addColorStop(1, 'rgba(45, 212, 191, 0)');
    } else {
      glow.addColorStop(0, 'rgba(180, 120, 40, 0.14)');
      glow.addColorStop(1, 'rgba(180, 120, 40, 0)');
    }
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Double gilded frame
    const gold = isEmerald ? '#f0c869' : '#9f6b18';
    const inkPrimary = isEmerald ? '#f8fafc' : '#1f2937';
    const inkSecondary = isEmerald ? '#d1fae5' : '#4b5563';
    const inkMuted = isEmerald ? '#99cbbd' : '#786148';

    drawRoundedRect(ctx, 42, 42, W - 84, H - 84, 38);
    ctx.strokeStyle = isEmerald ? 'rgba(240, 200, 105, 0.42)' : 'rgba(159, 107, 24, 0.45)';
    ctx.lineWidth = 3;
    ctx.stroke();

    drawRoundedRect(ctx, 60, 60, W - 120, H - 120, 28);
    ctx.strokeStyle = isEmerald ? 'rgba(94, 234, 212, 0.22)' : 'rgba(159, 107, 24, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Emblem top (exact official LenteraAyat Header logo)
    if (headerLogoImg) {
      const emblemSize = 96;
      const ex = (W - emblemSize) / 2;
      const ey = 96;
      ctx.save();
      drawRoundedRect(ctx, ex, ey, emblemSize, emblemSize, 24);
      ctx.fillStyle = '#0a362b';
      ctx.fill();
      ctx.save();
      drawRoundedRect(ctx, ex, ey, emblemSize, emblemSize, 24);
      ctx.clip();
      const zoom = 1.18;
      const dSize = emblemSize * zoom;
      const dOff = (emblemSize - dSize) / 2;
      ctx.drawImage(headerLogoImg, ex + dOff, ey + dOff, dSize, dSize);
      ctx.restore();
      drawRoundedRect(ctx, ex, ey, emblemSize, emblemSize, 24);
      ctx.strokeStyle = isEmerald ? 'rgba(240, 200, 105, 0.55)' : 'rgba(159, 107, 24, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    } else {
      drawLanternEmblem(ctx, W / 2, 150, gold);
    }

    // Kind badge
    const kindLabel =
      quote.kind === 'doa'
        ? 'KUTIPAN DOA'
        : quote.kind === 'dzikir'
          ? 'DZIKIR & WIRID'
          : "KUTIPAN AL-QUR'AN";
    ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = gold;
    ctx.textAlign = 'center';
    ctx.fillText(kindLabel, W / 2, 224);

    // Source (auto-scale & wrap cleanly inside the gilded border)
    const titleMaxWidth = W - 200;
    let titleFontSize = 32;
    let titleLines: string[] = [quote.source];
    for (const candidate of [32, 28, 25, 23]) {
      ctx.font = `800 ${candidate}px "Plus Jakarta Sans", system-ui, sans-serif`;
      const wrapped = wrapText(ctx, quote.source, titleMaxWidth, 3);
      titleFontSize = candidate;
      titleLines = wrapped;
      const fitsSingle = wrapped.length === 1 && ctx.measureText(wrapped[0]).width <= titleMaxWidth;
      const fitsMulti = wrapped.length <= 2;
      if (fitsSingle || fitsMulti) break;
    }
    const titleLineH = Math.round(titleFontSize * 1.28);
    ctx.font = `800 ${titleFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.fillStyle = inkPrimary;
    let titleY = 272;
    for (const line of titleLines) {
      ctx.fillText(line, W / 2, titleY);
      titleY += titleLineH;
    }
    const titleBottomY = titleY - titleLineH;

    // Divider line
    const dividerY = titleBottomY + 28;
    ctx.strokeStyle = isEmerald ? 'rgba(240, 200, 105, 0.35)' : 'rgba(159, 107, 24, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 140, dividerY);
    ctx.lineTo(W / 2 + 140, dividerY);
    ctx.stroke();

    // Arabic verse
    const contentWidth = W - 180;
    const availableTop = dividerY + 34;
    const availableBottom = qrImg ? H - 324 : H - 196;
    const availableHeight = availableBottom - availableTop;

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    const arabLen = (quote.arabic || '').length;
    let arabFontSize = arabLen > 240 ? 44 : arabLen > 140 ? 52 : 60;
    let arabLines: string[] = [];
    let arabLineH = 0;

    let latinFontSize = 27;
    let latinLines: string[] = [];
    let latinLineH = 40;

    let transFontSize = arabLen > 220 ? 28 : 32;
    let transLines: string[] = [];
    let transLineH = 0;

    let blockHeight = 0;
    for (const scale of [1, 0.9, 0.82]) {
      arabFontSize = Math.round((arabLen > 240 ? 44 : arabLen > 140 ? 52 : 60) * scale);
      ctx.direction = 'rtl';
      ctx.font = `400 ${arabFontSize}px "Amiri", "Amiri Quran", serif`;
      arabLines = wrapText(ctx, quote.arabic, contentWidth, 6);
      arabLineH = Math.round(arabFontSize * 1.92);

      ctx.direction = 'ltr';
      latinFontSize = Math.round(27 * scale);
      ctx.font = `italic 500 ${latinFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
      latinLines = quote.latin ? wrapText(ctx, quote.latin, contentWidth, 3) : [];
      latinLineH = Math.round(latinFontSize * 1.48);

      transFontSize = Math.round((arabLen > 220 ? 28 : 32) * scale);
      ctx.font = `500 ${transFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
      transLines = wrapText(ctx, `“${quote.translation}”`, contentWidth, 7);
      transLineH = Math.round(transFontSize * 1.5);

      blockHeight =
        arabLines.length * arabLineH +
        (latinLines.length ? 26 + latinLines.length * latinLineH : 0) +
        36 +
        transLines.length * transLineH;

      if (blockHeight <= availableHeight) break;
    }

    let y = Math.max(
      availableTop + arabLineH * 0.72,
      availableTop + (availableHeight - blockHeight) / 2 + arabLineH * 0.65
    );

    ctx.fillStyle = inkPrimary;
    ctx.direction = 'rtl';
    ctx.font = `400 ${arabFontSize}px "Amiri", "Amiri Quran", serif`;
    for (const line of arabLines) {
      ctx.fillText(line, W / 2, y);
      y += arabLineH;
    }

    ctx.direction = 'ltr';
    if (latinLines.length > 0) {
      y += 14;
      ctx.fillStyle = gold;
      ctx.font = `italic 500 ${latinFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
      for (const line of latinLines) {
        ctx.fillText(line, W / 2, y);
        y += latinLineH;
      }
    }

    y += 28;
    ctx.fillStyle = inkSecondary;
    ctx.font = `500 ${transFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
    for (const line of transLines) {
      ctx.fillText(line, W / 2, y);
      y += transLineH;
    }

    // Footer divider
    const footerLineY = qrImg ? H - 304 : H - 172;
    ctx.strokeStyle = isEmerald ? 'rgba(94, 234, 212, 0.2)' : 'rgba(159, 107, 24, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(116, footerLineY);
    ctx.lineTo(W - 116, footerLineY);
    ctx.stroke();

    if (qrImg) {
      // Split editorial footer: clean Home URL on left, large crisp scannable QR (full deep-link) on right
      const qrBoxSize = 208;
      const qrX = W - 104 - qrBoxSize;
      const qrY = H - 284;
      const maxLeftTextW = Math.max(260, qrX - 116 - 28);

      ctx.textAlign = 'left';
      ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = isEmerald ? '#5eead4' : '#0f766e';
      ctx.fillText('LenteraAyat', 116, H - 222, maxLeftTextW);

      ctx.font = '500 18.5px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = inkMuted;
      ctx.fillText("Mushaf Al-Qur'an Digital & Pendamping Ibadah", 116, H - 188, maxLeftTextW);

      // Display clean HOME URL only (full deep-link is encoded inside the QR code)
      ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = isEmerald ? 'rgba(240, 200, 105, 0.94)' : 'rgba(146, 64, 14, 0.92)';
      ctx.fillText(homeDisplayUrl, 116, H - 150, maxLeftTextW);

      const scanHint =
        quote.kind === 'doa'
          ? 'Pindai QR untuk membuka doa ini langsung'
          : quote.kind === 'dzikir'
            ? 'Pindai QR untuk membuka dzikir ini langsung'
            : 'Pindai QR untuk membuka ayat ini langsung';
      ctx.font = '500 15.5px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = inkMuted;
      ctx.fillText(scanHint, 116, H - 120, maxLeftTextW);

      // QR outer quiet-zone card (clean high-contrast frame, no clipping over the QR matrix)
      const qrCardBg = isLightQrBackground(qrCfg.bg) ? `#${qrCfg.bg.replace(/^#/, '')}` : '#FFFFFF';
      drawRoundedRect(ctx, qrX, qrY, qrBoxSize, qrBoxSize, 16);
      ctx.fillStyle = qrCardBg;
      ctx.fill();
      ctx.strokeStyle = isEmerald ? 'rgba(240, 200, 105, 0.55)' : 'rgba(159, 107, 24, 0.45)';
      ctx.lineWidth = 2;
      ctx.stroke();

      const pad = 8;
      const innerSize = qrBoxSize - pad * 2;
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(qrImg, qrX + pad, qrY + pad, innerSize, innerSize);
      ctx.restore();

      // Optional centered logo badge fallback (skipped if server already embedded logo natively)
      if (qrCfg.showLogo && !logoAppliedByServer) {
        const badgeSize = Math.round(innerSize * 0.16);
        const halo = 2;
        const bx = qrX + (qrBoxSize - badgeSize) / 2;
        const by = qrY + (qrBoxSize - badgeSize) / 2;
        const shape = qrCfg.logoShape || 'rounded';
        const outerRadius = shape === 'circle' ? (badgeSize + halo * 2) / 2 : shape === 'square' ? 3 : 8;
        const innerRadius = shape === 'circle' ? badgeSize / 2 : shape === 'square' ? 2 : 6;
        drawRoundedRect(ctx, bx - halo, by - halo, badgeSize + halo * 2, badgeSize + halo * 2, outerRadius);
        ctx.fillStyle = qrCardBg;
        ctx.fill();

        if (logoImg) {
          ctx.save();
          drawRoundedRect(ctx, bx, by, badgeSize, badgeSize, innerRadius);
          ctx.clip();
          const iw = logoImg.naturalWidth || badgeSize;
          const ih = logoImg.naturalHeight || badgeSize;
          const zoom = usingDefaultLogo ? 1.18 : 1;
          const scale = Math.max(badgeSize / iw, badgeSize / ih) * zoom;
          const dw = iw * scale;
          const dh = ih * scale;
          ctx.drawImage(logoImg, bx + (badgeSize - dw) / 2, by + (badgeSize - dh) / 2, dw, dh);
          ctx.restore();
        } else {
          drawRoundedRect(ctx, bx, by, badgeSize, badgeSize, innerRadius);
          ctx.fillStyle = '#06211f';
          ctx.fill();
          drawLanternEmblem(ctx, bx + badgeSize / 2, by + badgeSize / 2 + 1, '#f0c869', 0.36);
        }
      }
      if (qrObjectUrl) URL.revokeObjectURL(qrObjectUrl);
    } else {
      ctx.textAlign = 'center';
      ctx.font = '800 28px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = isEmerald ? '#5eead4' : '#0f766e';
      ctx.fillText('LenteraAyat', W / 2, H - 128);
      ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = inkMuted;
      ctx.fillText("Mushaf Al-Qur'an Digital & Pendamping Ibadah", W / 2, H - 99);
      ctx.font = '600 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = isEmerald ? 'rgba(240, 200, 105, 0.9)' : 'rgba(146, 64, 14, 0.88)';
      ctx.fillText(homeDisplayUrl, W / 2, H - 72);
    }

    setRendering(false);
  }, [quote, theme]);

  useEffect(() => {
    if (!open || !quote) return;
    renderCard();
  }, [open, quote, theme, renderCard]);

  if (!open || !quote) return null;

  const slug = quote.source
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  const fileName = `lenteraayat-${slug || 'kutipan'}.png`;

  const getBlob = (): Promise<Blob | null> =>
    new Promise((resolve) => {
      if (!canvasRef.current) {
        resolve(null);
        return;
      }
      canvasRef.current.toBlob((blob) => resolve(blob), 'image/png', 0.95);
    });

  const handleDownload = async () => {
    const blob = await getBlob();
    if (!blob) {
      onToast?.('Gagal menyiapkan gambar kutipan');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    onToast?.('Gambar kutipan berhasil disimpan');
  };

  const handleShare = async () => {
    const blob = await getBlob();
    if (!blob) {
      onToast?.('Gagal menyiapkan gambar kutipan');
      return;
    }
    const file = new File([blob], fileName, { type: 'image/png' });
    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
    };
    if (typeof nav.share === 'function' && nav.canShare?.({ files: [file] })) {
      try {
        const sharer = getActiveShareAttribution();
        const creditLine = sharer ? `Dibagikan oleh ${sharer.name} — LenteraAyat` : '— LenteraAyat';
        await nav.share({
          title: quote.source,
          text: `${quote.source}\n\n${quote.translation}\n\n${creditLine}`,
          files: [file],
        });
        emitQuestActivity('share', 1, {
          kind: quote.kind,
          surahNo: quote.surahNo,
          ayatNo: quote.ayatNo,
          itemId: quote.itemId,
        });
        return;
      } catch (err) {
        if ((err as DOMException)?.name === 'AbortError') return;
      }
    }
    // Fallback to PNG download
    await handleDownload();
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-[var(--border-strong)] bg-[var(--surface-strong)] p-4 sm:p-5 space-y-3.5 shadow-2xl max-h-[92dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 shrink-0">
          <div>
            <h2 className="text-base font-extrabold text-[var(--ink)]">
              Simpan &amp; Bagikan Kutipan
            </h2>
            <p className="text-[11px] text-[var(--ink-muted)] truncate">
              {quote.source}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1.5 rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)] hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Theme switch */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTheme('emerald')}
            className={`flex-1 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
              theme === 'emerald'
                ? 'bg-[#0c3f34] text-[#f0c869] border-[#f0c869]/50'
                : 'bg-[var(--surface)] text-[var(--ink-muted)] border-[var(--border-subtle)]'
            }`}
          >
            Emerald Malam
          </button>
          <button
            type="button"
            onClick={() => setTheme('sepia')}
            className={`flex-1 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
              theme === 'sepia'
                ? 'bg-[#f2e6cf] text-[#7c5110] border-[#b47828]/50'
                : 'bg-[var(--surface)] text-[var(--ink-muted)] border-[var(--border-subtle)]'
            }`}
          >
            Sepia Hangat
          </button>
        </div>

        {/* Live Canvas Preview */}
        <div className="relative flex-1 min-h-0 flex items-center justify-center rounded-2xl overflow-hidden bg-black/30 p-2">
          <canvas
            ref={canvasRef}
            className="max-h-[52dvh] w-auto max-w-full rounded-xl shadow-xl"
          />
          {rendering && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/35 text-xs font-bold text-white">
              Merender gambar...
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface)] hover:border-[var(--primary)] text-xs font-bold text-[var(--ink)] cursor-pointer transition"
          >
            <Download className="w-4 h-4 text-[var(--primary-ink)]" />
            Unduh PNG
          </button>
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[var(--primary)] hover:opacity-95 text-xs font-bold text-white cursor-pointer transition"
          >
            <Share2 className="w-4 h-4" />
            Bagikan
          </button>
        </div>
      </div>
    </div>
  );
}
