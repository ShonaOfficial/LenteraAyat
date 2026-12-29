export const PERMANENT_BAN_TS = 4102444800000;

export function extractApiErrorMessage(err: unknown, fallback: string): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (!raw || raw === 'TOKEN_EXPIRED') return 'Silakan masuk kembali ke akun Anda.';
  if (raw === 'FORBIDDEN') return 'Akses ditolak.';
  const cleaned = raw.replace(/^HTTP_\d{3}:\s*/i, '').trim();
  if (!cleaned || /^HTTP_\d{3}$/i.test(cleaned)) return fallback;
  return cleaned.length > 180 ? `${cleaned.slice(0, 177)}...` : cleaned;
}

export function isSafeAvatarUrl(raw?: string | null): boolean {
  const s = String(raw || '').trim();
  if (!s) return false;
  if (/^https:\/\//i.test(s) && s.length <= 500) return true;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[a-z0-9+/=]+$/i.test(s) && s.length <= 240000) {
    return true;
  }
  return false;
}

export function formatRelativeTimeId(ts: number): string {
  const diff = Date.now() - Number(ts || 0);
  if (diff < 60_000) return 'Baru saja';
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `${mins} mnt lalu`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} hari lalu`;
  return new Date(ts).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatBanExpiryId(until?: number): string {
  const n = Number(until || 0);
  if (!n || n <= Date.now()) return '';
  if (n >= 4000000000000) return 'Permanen';
  return new Date(n).toLocaleString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Resize and compress a user-selected image file to a square JPEG data URL (256x256).
 */
export async function compressAvatarFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Pilih file gambar (JPG, PNG, atau WebP).');
  }
  if (file.type === 'image/svg+xml') {
    throw new Error('Format SVG tidak didukung untuk foto profil.');
  }
  if (file.size > 8 * 1024 * 1024) {
    throw new Error('Ukuran gambar maksimal 8 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('File gambar tidak valid.'));
    el.src = dataUrl;
  });

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung pengolahan gambar.');

  const minSide = Math.min(img.naturalWidth || img.width, img.naturalHeight || img.height);
  const sx = Math.max(0, ((img.naturalWidth || img.width) - minSide) / 2);
  const sy = Math.max(0, ((img.naturalHeight || img.height) - minSide) / 2);

  ctx.fillStyle = '#06211f';
  ctx.fillRect(0, 0, size, size);
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

  let out = canvas.toDataURL('image/jpeg', 0.8);
  if (out.length > 180000) {
    out = canvas.toDataURL('image/jpeg', 0.62);
  }
  if (out.length > 235000) {
    throw new Error('Hasil kompresi gambar masih terlalu besar.');
  }
  return out;
}

export function isSafeCoverUrl(raw?: string | null): boolean {
  const s = String(raw || '').trim();
  if (!s) return false;
  if (/^https:\/\//i.test(s) && s.length <= 500) return true;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[a-z0-9+/=]+$/i.test(s) && s.length <= 380000) {
    return true;
  }
  return false;
}

/**
 * Resize and compress a user-selected cover banner image to a wide JPEG data URL (1200x400).
 */
export async function compressCoverFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Pilih file gambar (JPG, PNG, atau WebP).');
  }
  if (file.type === 'image/svg+xml') {
    throw new Error('Format SVG tidak didukung untuk foto sampul.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Ukuran gambar maksimal 10 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('File gambar tidak valid.'));
    el.src = dataUrl;
  });

  const targetW = 1200;
  const targetH = 400;
  const targetRatio = targetW / targetH;
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const imgRatio = iw / Math.max(1, ih);

  let sx = 0;
  let sy = 0;
  let sw = iw;
  let sh = ih;
  if (imgRatio > targetRatio) {
    sw = ih * targetRatio;
    sx = (iw - sw) / 2;
  } else {
    sh = iw / targetRatio;
    sy = (ih - sh) / 2;
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Browser tidak mendukung pengolahan gambar.');

  ctx.fillStyle = '#06211f';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);

  let out = canvas.toDataURL('image/jpeg', 0.8);
  if (out.length > 320000) {
    out = canvas.toDataURL('image/jpeg', 0.65);
  }
  if (out.length > 365000) {
    out = canvas.toDataURL('image/jpeg', 0.52);
  }
  if (out.length > 375000) {
    throw new Error('Hasil kompresi foto sampul masih terlalu besar.');
  }
  return out;
}

