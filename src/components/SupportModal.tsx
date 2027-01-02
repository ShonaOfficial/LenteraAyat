import { useMemo } from 'react';
import {
  BookOpen,
  Copy,
  Download,
  ExternalLink,
  Heart,
  Lightbulb,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { DEFAULT_SUPPORT_CONFIG, MEMORIAL_INFO } from '../data/constants';
import type { AppChangelog, AppMemorialConfig, AppSupportConfig } from '../types';
import { getMemorialStats } from '../utils/helpers';

export type InfoModalMode = 'support' | 'changelog' | 'coming_soon';

interface SupportModalProps {
  open: boolean;
  mode: InfoModalMode;
  comingSoonTitle?: string;
  changelog?: AppChangelog;
  support?: AppSupportConfig;
  memorialConfig?: AppMemorialConfig;
  onClose: () => void;
  onReopenCover: () => void;
  onToast?: (msg: string) => void;
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

const SAFE_QRIS_DATA_URL_RE = /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/i;

function isSafeQrisImageUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('data:')) return SAFE_QRIS_DATA_URL_RE.test(url);
  return isSafeHttpUrl(url);
}

function getDataUrlExtension(url: string): string {
  const m = url.match(/^data:image\/(png|jpe?g|webp);base64,/i);
  if (!m) return 'png';
  const sub = m[1].toLowerCase();
  return sub === 'jpeg' ? 'jpg' : sub;
}

export function SupportModal({
  open,
  mode,
  comingSoonTitle,
  changelog,
  support,
  memorialConfig,
  onClose,
  onReopenCover,
  onToast,
}: SupportModalProps) {
  const memorialStats = useMemo(() => getMemorialStats(new Date()), []);
  const activeVersion = changelog?.version || '0.0.1';
  const logItems = changelog?.items || [];
  const cfg: AppSupportConfig = { ...DEFAULT_SUPPORT_CONFIG, ...support };
  const mem: AppMemorialConfig = {
    badge: memorialConfig?.badge || MEMORIAL_INFO.badge,
    arabicFull: memorialConfig?.arabicFull || MEMORIAL_INFO.arabicFull,
    heading: memorialConfig?.heading || MEMORIAL_INFO.heading,
    name: memorialConfig?.name || MEMORIAL_INFO.name,
    birth: memorialConfig?.birth || MEMORIAL_INFO.birth,
    death: memorialConfig?.death || MEMORIAL_INFO.death,
    prayer: memorialConfig?.prayer || MEMORIAL_INFO.prayer,
    fatihah: memorialConfig?.fatihah || MEMORIAL_INFO.fatihah,
  };

  if (!open) return null;

  const hasBank = Boolean(cfg.bankName || cfg.accountNumber);
  const hasEwallet = Boolean(cfg.ewalletName || cfg.ewalletNumber);
  const hasValidLink = Boolean(cfg.donationLinkUrl && isSafeHttpUrl(cfg.donationLinkUrl));
  const hasValidQris = Boolean(cfg.qrisImageUrl && isSafeQrisImageUrl(cfg.qrisImageUrl));
  const isUploadedQris = hasValidQris && cfg.qrisImageUrl.startsWith('data:');
  const showDonationBox =
    cfg.donationEnabled && (hasBank || hasEwallet || hasValidLink || hasValidQris || cfg.donationNote);

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast?.(`${label} berhasil disalin`);
    } catch {
      onToast?.(`Gagal menyalin ${label}`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[500px] max-h-[90dvh] flex flex-col rounded-3xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] overflow-hidden shadow-2xl animate-modal-rise"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {mode === 'support' && (
              <span className="w-8 h-8 rounded-xl bg-[#fdecf1] text-rose-500 flex items-center justify-center shrink-0">
                <Heart className="w-4 h-4 fill-current" />
              </span>
            )}
            {mode === 'changelog' && (
              <span className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Lightbulb className="w-4 h-4" />
              </span>
            )}
            {mode === 'coming_soon' && (
              <span className="w-8 h-8 rounded-xl bg-[var(--surface)] text-[var(--primary-ink)] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </span>
            )}
            <h2 className="text-base font-extrabold text-[var(--primary-ink)] truncate">
              {mode === 'support'
                ? cfg.title
                : mode === 'changelog'
                  ? `Apa yang Baru · Versi ${activeVersion}`
                  : comingSoonTitle || 'Segera Hadir'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full border border-[var(--border-subtle)] flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer shrink-0"
            aria-label="Tutup"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {mode === 'support' && (
            <>
              <p className="text-xs sm:text-sm text-[var(--arti-ink)] leading-relaxed">
                {cfg.description}
              </p>

              {/* Donation Box (Configurable via Admin Panel) */}
              {showDonationBox && (
                <div className="rounded-2xl border border-goldAccent/45 bg-[var(--surface)] p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-amber-400/20 la-amber-text flex items-center justify-center shrink-0">
                      <Wallet className="w-4 h-4" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="text-xs sm:text-sm font-extrabold text-[var(--primary-ink)]">
                        {cfg.donationTitle}
                      </h3>
                    </div>
                  </div>

                  {cfg.donationNote && (
                    <p className="text-[11.5px] text-[var(--ink-muted)] leading-relaxed">
                      {cfg.donationNote}
                    </p>
                  )}

                  {hasValidQris && (
                    <div className="rounded-xl bg-white p-3 border border-[var(--border-subtle)] flex flex-col items-center gap-2.5 shadow-sm">
                      <img
                        src={cfg.qrisImageUrl}
                        alt="QRIS Donasi LenteraAyat"
                        className="max-h-64 w-auto max-w-full rounded-lg object-contain"
                      />
                      {isUploadedQris && (
                        <a
                          href={cfg.qrisImageUrl}
                          download={`qris-lenteraayat.${getDataUrlExtension(cfg.qrisImageUrl)}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-[11px] font-bold text-emerald-900 transition"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Simpan Gambar QRIS
                        </a>
                      )}
                    </div>
                  )}

                  {hasBank && (
                    <div className="rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                          {cfg.bankName || 'Transfer Bank'}
                        </p>
                        {cfg.accountNumber && (
                          <p className="text-sm font-extrabold text-[var(--primary-ink)] tabular-nums truncate">
                            {cfg.accountNumber}
                          </p>
                        )}
                        {cfg.accountName && (
                          <p className="text-[11px] font-semibold text-[var(--arti-ink)] truncate">
                            a.n. {cfg.accountName}
                          </p>
                        )}
                      </div>
                      {cfg.accountNumber && (
                        <button
                          type="button"
                          onClick={() => handleCopy(cfg.accountNumber, 'Nomor rekening')}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--primary-soft)] hover:bg-emeraldDeep text-[var(--primary-ink)] hover:text-white px-2.5 py-1.5 text-[11px] font-bold cursor-pointer shrink-0 transition"
                        >
                          <Copy className="w-3 h-3" />
                          Salin
                        </button>
                      )}
                    </div>
                  )}

                  {hasEwallet && (
                    <div className="rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] px-3.5 py-2.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                          {cfg.ewalletName || 'E-Wallet'}
                        </p>
                        {cfg.ewalletNumber && (
                          <p className="text-sm font-extrabold text-[var(--primary-ink)] tabular-nums truncate">
                            {cfg.ewalletNumber}
                          </p>
                        )}
                      </div>
                      {cfg.ewalletNumber && (
                        <button
                          type="button"
                          onClick={() => handleCopy(cfg.ewalletNumber, 'Nomor e-wallet')}
                          className="inline-flex items-center gap-1 rounded-lg bg-[var(--primary-soft)] hover:bg-emeraldDeep text-[var(--primary-ink)] hover:text-white px-2.5 py-1.5 text-[11px] font-bold cursor-pointer shrink-0 transition"
                        >
                          <Copy className="w-3 h-3" />
                          Salin
                        </button>
                      )}
                    </div>
                  )}

                  {hasValidLink && (
                    <a
                      href={cfg.donationLinkUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white px-4 py-2.5 text-xs font-bold transition"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      {cfg.donationLinkLabel || 'Buka Halaman Donasi'}
                    </a>
                  )}
                </div>
              )}

              {/* Memorial Dedication Card */}
              <div className="rounded-2xl p-4 text-center space-y-2 border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink)]">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[var(--gold)]">
                  {mem.badge}
                </p>
                <p className="text-xs font-semibold text-[var(--primary-ink)]">{mem.heading}</p>
                <p className="font-bold text-base text-[var(--ink)]">{mem.name}</p>
                <p className="text-xs text-[var(--ink-muted)] tabular-nums">
                  {!memorialStats.isUpcoming
                    ? memorialStats.milestone
                      ? `${memorialStats.milestone} · Hari ke-${memorialStats.dayCount}`
                      : `Mengenang Hari ke-${memorialStats.dayCount}`
                    : `${mem.birth} — ${mem.death}`}
                </p>
                <p className="text-[11.5px] italic text-[var(--arti-ink)] leading-relaxed pt-1">
                  &ldquo;{mem.prayer}&rdquo;
                </p>
                <p className="text-[11px] font-bold text-[var(--primary-ink)]">{mem.fatihah}</p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onReopenCover();
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--primary-soft)] hover:bg-[var(--primary)] hover:text-white px-4 py-1.5 text-[11.5px] font-bold text-[var(--primary-ink)] cursor-pointer transition-colors"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  Lihat Sampul Mushaf
                </button>
              </div>
              <p className="text-[11.5px] text-[var(--ink-muted)] text-center">
                {cfg.closingNote}
              </p>
            </>
          )}

          {mode === 'changelog' &&
            (logItems.length > 0 ? (
              <ul className="space-y-2.5 text-xs sm:text-[13px] text-[var(--arti-ink)]">
                {logItems.map((item, idx) => (
                  <li
                    key={`${item.title}-${idx}`}
                    className="rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-3.5 space-y-1"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <strong className="text-[var(--primary-ink)] leading-snug">
                        {item.title}
                      </strong>
                      {item.date && (
                        <span className="text-[10.5px] font-semibold text-[var(--ink-muted)] tabular-nums shrink-0">
                          {item.date}
                        </span>
                      )}
                    </div>
                    {item.desc && <p className="leading-relaxed">{item.desc}</p>}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-2xl bg-[var(--surface)] border border-[var(--border-subtle)] p-5 text-center space-y-1.5">
                <p className="text-sm font-bold text-[var(--primary-ink)]">
                  Versi {activeVersion}
                </p>
                <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                  Belum ada catatan pembaruan. Catatan perubahan berikutnya akan tampil otomatis di sini.
                </p>
              </div>
            ))}

          {mode === 'coming_soon' && (
            <div className="text-center py-4 space-y-2.5">
              <p className="text-sm font-bold text-[var(--primary-ink)]">
                Fitur {comingSoonTitle} sedang disiapkan.
              </p>
              <p className="text-xs text-[var(--ink-muted)] max-w-sm mx-auto leading-relaxed">
                InsyaAllah akan segera hadir dengan bacaan ringkas, sumber terpercaya, dan tampilan nyaman dibaca bersama keluarga.
              </p>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            className="w-full bg-[#0d7c49] hover:bg-[#0a663b] text-white font-bold text-xs py-2.5 rounded-xl cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
