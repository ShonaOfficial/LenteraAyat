import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Download, Link2, Loader2, RefreshCw, Share2, X } from 'lucide-react';
import { CLOUDFLARE_API_BASE } from '../../data/constants';
import { getCachedQrConfig } from '../../utils/cloudSync';
import { hasEmbeddedCenterLogo, isLightQrBackground } from '../../utils/qrVisual';
import { isSafeAvatarUrl } from '../../utils/avatar';
import type { PublicUserProfile } from '../../types';

interface ProfileQrModalProps {
  open: boolean;
  profile: PublicUserProfile | null;
  profileUrl: string;
  showAvatar: boolean;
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
    const timer = window.setTimeout(() => done(null), 6000);
    img.onload = () => done(img);
    img.onerror = () => done(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawOfficialLogoBadge(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  x: number,
  y: number,
  size: number,
  radius: number,
  strokeColor?: string,
  zoom = 1.18
) {
  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, radius);
  ctx.fillStyle = '#0a362b';
  ctx.fill();
  ctx.save();
  drawRoundedRect(ctx, x, y, size, size, radius);
  ctx.clip();
  const iw = img.naturalWidth || size;
  const ih = img.naturalHeight || size;
  const scale = Math.max(size / iw, size / ih) * zoom;
  const dw = iw * scale;
  const dh = ih * scale;
  ctx.drawImage(img, x + (size - dw) / 2, y + (size - dh) / 2, dw, dh);
  ctx.restore();
  if (strokeColor) {
    drawRoundedRect(ctx, x, y, size, size, radius);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.restore();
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
    lines.push(current);
  }
  return lines;
}

function getHostLabel(urlStr: string): string {
  try {
    const parsed = new URL(urlStr);
    if (parsed.host) return parsed.host;
  } catch {
    // Fallback below
  }
  if (typeof window !== 'undefined' && window.location.host) {
    return window.location.host;
  }
  return 'lentera-ayat.vercel.app';
}

function slugifyFileName(name: string): string {
  return (name || 'pengguna')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'pengguna';
}

function getInitials(name: string): string {
  const parts = (name || 'P').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ProfileQrModal({
  open,
  profile,
  profileUrl,
  showAvatar,
  onClose,
  onToast,
}: ProfileQrModalProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderSeqRef = useRef(0);
  const [theme, setTheme] = useState<CardTheme>('emerald');
  const [rendering, setRendering] = useState(false);
  const [qrFailed, setQrFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busyAction, setBusyAction] = useState<'download' | 'share' | null>(null);
  const [retryToken, setRetryToken] = useState(0);

  const renderCard = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas || !open || !profile || !profileUrl) return;
    const seq = ++renderSeqRef.current;
    setRendering(true);
    setQrFailed(false);

    try {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
    } catch {
      // Ignore font API errors
    }

    const qrCfg = getCachedQrConfig();
    let qrImg: HTMLImageElement | null = null;
    let qrObjectUrl = '';
    let logoAppliedByServer = false;

    const qrEndpoint = `${CLOUDFLARE_API_BASE}/api/qr?data=${encodeURIComponent(profileUrl)}`;
    try {
      const resp = await fetch(qrEndpoint, { cache: 'no-cache' });
      if (resp.ok && (resp.headers.get('content-type') || '').startsWith('image/')) {
        logoAppliedByServer = resp.headers.get('X-QR-Logo-Applied') === '1';
        const blob = await resp.blob();
        qrObjectUrl = URL.createObjectURL(blob);
        qrImg = await loadImageSafe(qrObjectUrl);
      }
    } catch {
      qrImg = await loadImageSafe(qrEndpoint, 'anonymous');
    }

    if (qrImg && !logoAppliedByServer && hasEmbeddedCenterLogo(qrImg, qrCfg.fg, qrCfg.bg)) {
      logoAppliedByServer = true;
    }

    const safeAvatarSrc = showAvatar && isSafeAvatarUrl(profile.picture) ? profile.picture : '';
    const [headerLogoImg, avatarImg] = await Promise.all([
      loadImageSafe('/pwa-192x192.png'),
      safeAvatarSrc
        ? loadImageSafe(
            safeAvatarSrc,
            /^https?:\/\//i.test(safeAvatarSrc) ? 'anonymous' : undefined
          )
        : Promise.resolve(null),
    ]);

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
      if (qrObjectUrl) URL.revokeObjectURL(qrObjectUrl);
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
    const glow = ctx.createRadialGradient(W / 2, 340, 40, W / 2, 340, 560);
    if (isEmerald) {
      glow.addColorStop(0, 'rgba(45, 212, 191, 0.16)');
      glow.addColorStop(1, 'rgba(45, 212, 191, 0)');
    } else {
      glow.addColorStop(0, 'rgba(180, 120, 40, 0.15)');
      glow.addColorStop(1, 'rgba(180, 120, 40, 0)');
    }
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    const gold = isEmerald ? '#f0c869' : '#9f6b18';
    const inkPrimary = isEmerald ? '#f8fafc' : '#1f2937';
    const inkMuted = isEmerald ? '#99cbbd' : '#786148';

    // Double gilded frame
    drawRoundedRect(ctx, 42, 42, W - 84, H - 84, 38);
    ctx.strokeStyle = isEmerald ? 'rgba(240, 200, 105, 0.48)' : 'rgba(159, 107, 24, 0.42)';
    ctx.lineWidth = 3;
    ctx.stroke();

    drawRoundedRect(ctx, 58, 58, W - 116, H - 116, 28);
    ctx.strokeStyle = isEmerald ? 'rgba(94, 234, 212, 0.22)' : 'rgba(159, 107, 24, 0.2)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Top brand header (exact official Header logo + LenteraAyat wordmark)
    const brandLogoSize = 60;
    ctx.font = '800 32px "Plus Jakarta Sans", system-ui, sans-serif';
    const w1 = ctx.measureText('Lentera').width;
    const w2 = ctx.measureText('Ayat').width;
    const totalBrandW = brandLogoSize + 16 + w1 + w2;
    const brandStartX = (W - totalBrandW) / 2;
    const brandY = 104;

    if (headerLogoImg) {
      drawOfficialLogoBadge(
        ctx,
        headerLogoImg,
        brandStartX,
        brandY,
        brandLogoSize,
        15,
        isEmerald ? 'rgba(240, 200, 105, 0.5)' : 'rgba(159, 107, 24, 0.4)'
      );
    }
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = inkPrimary;
    ctx.fillText('Lentera', brandStartX + brandLogoSize + 16, brandY + brandLogoSize / 2 + 1);
    ctx.fillStyle = isEmerald ? '#5eead4' : '#0f766e';
    ctx.fillText('Ayat', brandStartX + brandLogoSize + 16 + w1, brandY + brandLogoSize / 2 + 1);
    ctx.textBaseline = 'alphabetic';

    // Label
    ctx.textAlign = 'center';
    ctx.font = '700 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = gold;
    ctx.fillText('KARTU QR PROFIL PENGGUNA', W / 2, 220);

    // User Avatar circle
    const avatarSize = 148;
    const avX = (W - avatarSize) / 2;
    const avY = 256;
    ctx.save();
    ctx.beginPath();
    ctx.arc(W / 2, avY + avatarSize / 2, avatarSize / 2 + 6, 0, Math.PI * 2);
    ctx.fillStyle = isEmerald ? 'rgba(240, 200, 105, 0.35)' : 'rgba(159, 107, 24, 0.28)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(W / 2, avY + avatarSize / 2, avatarSize / 2, 0, Math.PI * 2);
    ctx.clip();
    if (avatarImg) {
      const iw = avatarImg.naturalWidth || avatarSize;
      const ih = avatarImg.naturalHeight || avatarSize;
      const scale = Math.max(avatarSize / iw, avatarSize / ih);
      const dw = iw * scale;
      const dh = ih * scale;
      ctx.drawImage(
        avatarImg,
        avX + (avatarSize - dw) / 2,
        avY + (avatarSize - dh) / 2,
        dw,
        dh
      );
    } else {
      const avGrad = ctx.createLinearGradient(avX, avY, avX + avatarSize, avY + avatarSize);
      avGrad.addColorStop(0, '#0f766e');
      avGrad.addColorStop(1, '#0b3228');
      ctx.fillStyle = avGrad;
      ctx.fillRect(avX, avY, avatarSize, avatarSize);
      ctx.fillStyle = '#fef3c7';
      ctx.font = '800 52px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(getInitials(profile.name), W / 2, avY + avatarSize / 2 + 2);
      ctx.textBaseline = 'alphabetic';
    }
    ctx.restore();

    // Name (wrapped if long)
    ctx.font = '800 44px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = inkPrimary;
    const nameLines = wrapText(ctx, profile.name || 'Pengguna LenteraAyat', W - 180, 2);
    let nameY = 466;
    for (const line of nameLines) {
      ctx.fillText(line, W / 2, nameY);
      nameY += 54;
    }

    if (profile.isAdmin) {
      ctx.font = '700 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillStyle = gold;
      ctx.fillText('ADMIN LENTERAAYAT', W / 2, nameY - 4);
      nameY += 28;
    }

    // Crisp QR Container
    const qrCardSize = 512;
    const qrCardX = (W - qrCardSize) / 2;
    const qrCardY = Math.max(524, nameY + 18);
    const qrCardBg = isLightQrBackground(qrCfg.bg)
      ? `#${String(qrCfg.bg || 'FFFFFF').replace(/^#/, '')}`
      : '#FFFFFF';

    if (qrImg) {
      ctx.save();
      ctx.shadowColor = isEmerald ? 'rgba(0,0,0,0.38)' : 'rgba(120, 82, 24, 0.18)';
      ctx.shadowBlur = 32;
      ctx.shadowOffsetY = 12;
      drawRoundedRect(ctx, qrCardX, qrCardY, qrCardSize, qrCardSize, 36);
      ctx.fillStyle = qrCardBg;
      ctx.fill();
      ctx.restore();

      drawRoundedRect(ctx, qrCardX, qrCardY, qrCardSize, qrCardSize, 36);
      ctx.strokeStyle = isEmerald ? 'rgba(240, 200, 105, 0.5)' : 'rgba(159, 107, 24, 0.35)';
      ctx.lineWidth = 3;
      ctx.stroke();

      const pad = 28;
      const qrInner = qrCardSize - pad * 2;
      const qx = qrCardX + pad;
      const qy = qrCardY + pad;
      ctx.drawImage(qrImg, qx, qy, qrInner, qrInner);

      // Center official Header logo badge if server didn't embed one natively
      if (!logoAppliedByServer && headerLogoImg) {
        const badgeSize = Math.round(qrInner * 0.2);
        const halo = 10;
        const bx = qx + (qrInner - badgeSize) / 2;
        const by = qy + (qrInner - badgeSize) / 2;
        drawRoundedRect(ctx, bx - halo, by - halo, badgeSize + halo * 2, badgeSize + halo * 2, 20);
        ctx.fillStyle = qrCardBg;
        ctx.fill();
        drawOfficialLogoBadge(ctx, headerLogoImg, bx, by, badgeSize, 14);
      }
    } else {
      setQrFailed(true);
      drawRoundedRect(ctx, qrCardX, qrCardY, qrCardSize, qrCardSize, 36);
      ctx.fillStyle = isEmerald ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
      ctx.fill();
      ctx.fillStyle = inkMuted;
      ctx.font = '700 24px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('QR Code belum dapat dimuat', W / 2, qrCardY + qrCardSize / 2 - 12);
      ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('Tekan tombol Muat Ulang di bawah', W / 2, qrCardY + qrCardSize / 2 + 24);
    }

    // Bottom instructions
    const footY = qrCardY + qrCardSize + 68;
    ctx.textAlign = 'center';
    ctx.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = inkPrimary;
    ctx.fillText('Pindai untuk mengunjungi profil', W / 2, footY);

    ctx.font = '600 22px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = gold;
    ctx.fillText(getHostLabel(profileUrl), W / 2, footY + 42);

    ctx.font = '500 18px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = inkMuted;
    ctx.fillText("Mushaf Al-Qur'an Digital & Pendamping Ibadah", W / 2, footY + 78);

    if (qrObjectUrl) URL.revokeObjectURL(qrObjectUrl);
    setRendering(false);
  }, [open, profile, profileUrl, showAvatar, theme, retryToken]);

  useEffect(() => {
    if (!open) return;
    renderCard();
  }, [open, renderCard]);

  if (!open || !profile) return null;

  const fileName = `qr-profil-${slugifyFileName(profile.name)}.png`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(profileUrl);
      setCopied(true);
      onToast?.('Tautan profil disalin.');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      onToast?.('Gagal menyalin tautan profil.');
    }
  };

  const handleDownload = async () => {
    const canvas = canvasRef.current;
    if (!canvas || qrFailed) return;
    setBusyAction('download');
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/png')
      );
      if (!blob) throw new Error('Gagal membuat gambar PNG');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      onToast?.('Kartu QR profil berhasil diunduh.');
    } catch {
      onToast?.('Gagal mengunduh kartu QR.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleShare = async () => {
    const canvas = canvasRef.current;
    setBusyAction('share');
    try {
      if (canvas && !qrFailed && navigator.share) {
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, 'image/png')
        );
        if (blob) {
          const file = new File([blob], fileName, { type: 'image/png' });
          if (navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: `Profil ${profile.name} — LenteraAyat`,
              text: `Kunjungi profil ${profile.name} di LenteraAyat.`,
              url: profileUrl,
              files: [file],
            });
            setBusyAction(null);
            return;
          }
        }
        await navigator.share({
          title: `Profil ${profile.name} — LenteraAyat`,
          text: `Kunjungi profil ${profile.name} di LenteraAyat.`,
          url: profileUrl,
        });
        setBusyAction(null);
        return;
      }
      await handleCopy();
    } catch {
      // Ignore user cancel
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-[var(--border-strong)] bg-[var(--surface-strong)] shadow-2xl overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-[var(--border-subtle)]">
          <div>
            <h3 className="text-sm sm:text-base font-extrabold text-[var(--ink)]">
              QR Code Profil
            </h3>
            <p className="text-[11px] text-[var(--ink-muted)] truncate max-w-[260px]">
              {profile.name}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup QR Code"
            className="w-8 h-8 rounded-xl border border-[var(--border-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Theme toggle */}
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setTheme('emerald')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                theme === 'emerald'
                  ? 'bg-emerald-700 text-white border-emerald-500/60'
                  : 'border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              Hijau Zamrud
            </button>
            <button
              type="button"
              onClick={() => setTheme('sepia')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                theme === 'sepia'
                  ? 'bg-amber-600 text-white border-amber-500/60'
                  : 'border-[var(--border-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              Krem Klasik
            </button>
          </div>

          {/* Canvas Preview */}
          <div className="relative mx-auto w-full max-w-[290px] rounded-2xl overflow-hidden shadow-lg border border-[var(--border-subtle)] bg-[#06211f]">
            <canvas
              ref={canvasRef}
              className="block w-full h-auto aspect-[4/5]"
              aria-label={`QR Code profil ${profile.name}`}
            />
            {rendering && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/50 backdrop-blur-[2px] text-white text-xs font-bold">
                <Loader2 className="w-6 h-6 animate-spin text-teal-300" />
                Membuat kartu QR...
              </div>
            )}
          </div>

          {qrFailed && !rendering && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-amber-400/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-[var(--ink)]">
              <span>Gagal memuat QR Code dari server.</span>
              <button
                type="button"
                onClick={() => setRetryToken((t) => t + 1)}
                className="inline-flex items-center gap-1 font-bold text-[var(--primary-ink)] hover:underline cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Muat Ulang
              </button>
            </div>
          )}

          {/* Profile link box */}
          <div className="flex items-center gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] px-3 py-2">
            <p className="text-[11px] font-mono text-[var(--ink-muted)] truncate flex-1">
              {profileUrl}
            </p>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-[var(--primary-ink)] hover:bg-[var(--surface-strong)] cursor-pointer transition shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Link2 className="w-3.5 h-3.5" />}
              {copied ? 'Disalin' : 'Salin'}
            </button>
          </div>

          {/* Primary actions */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={rendering || qrFailed || busyAction !== null}
              onClick={handleDownload}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[var(--primary)] hover:opacity-95 text-white px-4 py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-55 transition"
            >
              {busyAction === 'download' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              Unduh PNG
            </button>
            <button
              type="button"
              disabled={rendering || busyAction !== null}
              onClick={handleShare}
              className="btn-gold-neu inline-flex items-center justify-center gap-1.5 rounded-2xl px-4 py-2.5 text-xs font-extrabold cursor-pointer disabled:opacity-55 transition"
            >
              {busyAction === 'share' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Share2 className="w-4 h-4" />
              )}
              Bagikan
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
