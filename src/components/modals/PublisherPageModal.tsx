import {
  BookOpen,
  BookText,
  ExternalLink,
  FileText,
  Globe,
  Mail,
  ShieldCheck,
  X,
} from 'lucide-react';
import { DEFAULT_PUBLISHER_CONFIG } from '../../data/constants';
import type { AppPublisherConfig, PublisherPageId } from '../../types';

interface PublisherPageModalProps {
  open: boolean;
  pageId: PublisherPageId;
  publisher?: AppPublisherConfig;
  onSelectPage: (pageId: PublisherPageId) => void;
  onClose: () => void;
}

const PAGE_TABS: Array<{ id: PublisherPageId; label: string; href: string }> = [
  { id: 'tentang', label: 'Tentang Kami', href: '/tentang.html' },
  { id: 'panduan-tajwid', label: 'Panduan Tajwid', href: '/panduan-tajwid.html' },
  { id: 'panduan-sholat', label: 'Panduan Sholat', href: '/panduan-sholat.html' },
  { id: 'kebijakan-privasi', label: 'Privasi', href: '/kebijakan-privasi.html' },
  { id: 'syarat-ketentuan', label: 'Syarat & Ketentuan', href: '/syarat-ketentuan.html' },
  { id: 'kontak', label: 'Kontak', href: '/kontak.html' },
];

function renderSafeBodyBlocks(rawText: string) {
  const blocks = rawText
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter(Boolean);

  return blocks.map((block, idx) => {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const allBullets = lines.length > 0 && lines.every((l) => /^[•\-*]/.test(l));
    const hasHeadingLine = lines.length > 1 && /^[0-9]+\.\s+|^[A-Z][^•\-*]{2,70}$/.test(lines[0]);

    if (allBullets) {
      return (
        <ul key={idx} className="space-y-1.5 pl-5 list-disc text-sm leading-relaxed text-[var(--ink)]/90">
          {lines.map((line, li) => (
            <li key={li}>{line.replace(/^[•\-*]\s*/, '')}</li>
          ))}
        </ul>
      );
    }

    if (hasHeadingLine) {
      const [heading, ...rest] = lines;
      const restAllBullets = rest.length > 0 && rest.every((l) => /^[•\-*]/.test(l));
      return (
        <div key={idx} className="space-y-2 pt-1">
          <h3 className="text-sm sm:text-base font-bold text-[var(--primary-ink)]">{heading}</h3>
          {restAllBullets ? (
            <ul className="space-y-1.5 pl-5 list-disc text-sm leading-relaxed text-[var(--ink)]/90">
              {rest.map((line, li) => (
                <li key={li}>{line.replace(/^[•\-*]\s*/, '')}</li>
              ))}
            </ul>
          ) : (
            <div className="space-y-1.5 text-sm leading-relaxed text-[var(--ink)]/90">
              {rest.map((line, li) => (
                <p key={li}>{line.replace(/^[•\-*]\s*/, '• ')}</p>
              ))}
            </div>
          )}
        </div>
      );
    }

    return (
      <p key={idx} className="text-sm leading-relaxed text-[var(--ink)]/90 whitespace-pre-line">
        {block}
      </p>
    );
  });
}

export function PublisherPageModal({
  open,
  pageId,
  publisher,
  onSelectPage,
  onClose,
}: PublisherPageModalProps) {
  if (!open) return null;

  const cfg: AppPublisherConfig = {
    ...DEFAULT_PUBLISHER_CONFIG,
    ...(publisher || {}),
  };

  const activeTab = PAGE_TABS.find((t) => t.id === pageId) || PAGE_TABS[0];
  const emailClean = (cfg.contactEmail || '').trim();
  const hasValidEmail = Boolean(emailClean && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailClean));
  const safeSiteUrl = /^https?:\/\//i.test(cfg.siteUrl || '')
    ? cfg.siteUrl
    : 'https://lentera-ayat.vercel.app';

  let title = cfg.aboutTitle;
  let body = cfg.aboutBody;
  let Icon = FileText;

  if (pageId === 'panduan-tajwid') {
    title = cfg.tajwidTitle;
    body = cfg.tajwidBody;
    Icon = BookText;
  } else if (pageId === 'panduan-sholat') {
    title = cfg.sholatTitle;
    body = cfg.sholatBody;
    Icon = BookOpen;
  } else if (pageId === 'kebijakan-privasi') {
    title = cfg.privacyTitle;
    body = cfg.privacyBody;
    Icon = ShieldCheck;
  } else if (pageId === 'syarat-ketentuan') {
    title = cfg.termsTitle;
    body = cfg.termsBody;
    Icon = FileText;
  } else if (pageId === 'kontak') {
    title = `Kontak & Dukungan — ${cfg.siteName}`;
    body = '';
    Icon = Mail;
  }

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-3xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[var(--ink)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-emeraldDeep/15 text-[var(--primary-ink)] flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-extrabold text-[var(--ink)] truncate">
                {title}
              </h2>
              <p className="text-[11px] text-[var(--ink-muted)] truncate">
                {cfg.siteName}
                {cfg.updatedAt ? ` • Diperbarui ${cfg.updatedAt}` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-2 rounded-xl border border-[var(--border-subtle)] hover:bg-[var(--surface)] text-[var(--ink-muted)] cursor-pointer transition shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto px-5 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--surface)]/50">
          {PAGE_TABS.map((tab) => {
            const active = tab.id === pageId;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectPage(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-[11.5px] font-bold whitespace-nowrap shrink-0 cursor-pointer border transition ${
                  active
                    ? 'bg-emeraldDeep text-white border-emeraldDeep'
                    : 'border-[var(--border-subtle)] bg-[var(--surface-strong)] text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {pageId === 'kontak' ? (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-[var(--ink)]/90">
                Kami menghargai setiap masukan, laporan kesalahan konten, saran fitur, maupun
                pertanyaan terkait privasi dan penggunaan <strong>{cfg.siteName}</strong>.
              </p>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Email Pengelola Resmi
                  </p>
                  {hasValidEmail ? (
                    <a
                      href={`mailto:${emailClean}`}
                      className="mt-1 inline-flex items-center gap-2 text-sm sm:text-base font-bold text-[var(--primary-ink)] hover:underline break-all"
                    >
                      <Mail className="w-4 h-4 shrink-0" />
                      {emailClean}
                    </a>
                  ) : (
                    <p className="mt-1 text-sm italic text-[var(--ink-muted)]">
                      Email pengelola resmi belum diatur.
                    </p>
                  )}
                </div>

                <div className="pt-2 border-t border-[var(--border-subtle)]">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
                    Situs Resmi
                  </p>
                  <a
                    href={safeSiteUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1 inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--primary-ink)] hover:underline break-all"
                  >
                    <Globe className="w-3.5 h-3.5 shrink-0" />
                    {safeSiteUrl}
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-bold text-[var(--primary-ink)]">
                  Kapan Anda Perlu Menghubungi Kami?
                </h3>
                <ul className="space-y-1.5 pl-5 list-disc text-sm leading-relaxed text-[var(--ink)]/90">
                  <li>Koreksi ayat, tajwid, doa, atau terjemahan beserta nama surah/judul doa.</li>
                  <li>Permintaan privasi atau penghapusan akun yang terdaftar.</li>
                  <li>Pelaporan konten komunitas yang melanggar pedoman.</li>
                  <li>Kerja sama dan saran pengembangan materi edukasi ibadah.</li>
                </ul>
              </div>

              {cfg.contactNote && (
                <p className="text-sm text-[var(--ink-muted)]">{cfg.contactNote}</p>
              )}
            </div>
          ) : (
            <div className="space-y-3.5">{renderSafeBodyBlocks(body)}</div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 border-t border-[var(--border-subtle)] bg-[var(--surface)]/40 text-[11.5px] text-[var(--ink-muted)]">
          <a
            href={activeTab.href}
            className="inline-flex items-center gap-1 font-semibold text-[var(--primary-ink)] hover:underline"
          >
            Buka versi halaman statis
            <ExternalLink className="w-3 h-3" />
          </a>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-emeraldDeep hover:bg-emeraldDark text-white font-bold text-xs cursor-pointer transition"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
