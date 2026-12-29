import { useEffect, useRef, useState } from 'react';
import { Cloud, Lock, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { GOOGLE_CLIENT_ID } from '../../data/constants';
import type { CloudAuth, ThemeMode } from '../../types';
import {
  ensureGsiInitialized,
  ensureGsiScriptLoaded,
  renderGoogleSignInButton,
  setGoogleCredentialHandler,
  triggerGooglePrompt,
} from '../../utils/googleAuth';
import { BrandLogo } from '../BrandLogo';

interface LoginModalProps {
  open: boolean;
  themeMode: ThemeMode;
  cloudAuth: CloudAuth;
  syncing: boolean;
  syncStatus: string;
  onGoogleCredential: (credential: string) => void;
  onClose: () => void;
}

export function LoginModal({
  open,
  themeMode,
  cloudAuth,
  syncing,
  syncStatus,
  onGoogleCredential,
  onClose,
}: LoginModalProps) {
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const [gsiStatus, setGsiStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [retryTick, setRetryTick] = useState(0);
  const [gsiNotice, setGsiNotice] = useState('');
  const onGoogleCredRef = useRef(onGoogleCredential);
  onGoogleCredRef.current = onGoogleCredential;

  // Close on Escape key
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Auto-close modal once login succeeds
  useEffect(() => {
    if (open && cloudAuth.user) {
      onClose();
    }
  }, [open, cloudAuth.user, onClose]);

  useEffect(() => {
    setGoogleCredentialHandler((credential) => onGoogleCredRef.current(credential));
  }, [onGoogleCredential]);

  // Render Google Identity Services button directly inside the popup using singleton init
  useEffect(() => {
    if (!open || cloudAuth.user || !googleBtnRef.current) return;
    let cancelled = false;
    setGsiStatus('loading');
    setGsiNotice('');

    ensureGsiScriptLoaded(retryTick > 0).then((loaded) => {
      if (cancelled || !googleBtnRef.current) return;
      if (!loaded) {
        setGsiStatus('unavailable');
        return;
      }
      try {
        const initOk = ensureGsiInitialized(GOOGLE_CLIENT_ID, (credential) =>
          onGoogleCredRef.current(credential)
        );
        if (!initOk) {
          setGsiStatus('unavailable');
          return;
        }
        const rendered = renderGoogleSignInButton(googleBtnRef.current, {
          theme:
            themeMode === 'default' || themeMode === 'theme-night'
              ? 'filled_black'
              : 'outline',
          size: 'large',
          width: 280,
          onClick: () => setGsiNotice('Membuka jendela login Google...'),
        });
        setGsiStatus(rendered ? 'ready' : 'unavailable');
      } catch {
        setGsiStatus('unavailable');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [open, cloudAuth.user, themeMode, retryTick]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/65 backdrop-blur-md"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
    >
      <div
        className="w-full max-w-[420px] glass-panel rounded-[28px] p-6 sm:p-7 relative overflow-hidden animate-modal-rise"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Soft inner glow accents */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full bg-teal-400/18 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-10 -left-10 h-32 w-32 rounded-full bg-amber-300/12 blur-3xl"
        />

        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup dialog login"
          className="absolute top-4 right-4 z-10 w-8 h-8 rounded-xl neu-inset flex items-center justify-center text-[var(--ink-muted)] hover:text-[var(--ink)] transition cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="relative z-10 text-center space-y-5">
          {/* Exact BrandLogo preserved */}
          <div className="flex flex-col items-center gap-3">
            <div className="w-16 h-16 rounded-2xl icon-neu-box flex items-center justify-center">
              <BrandLogo className="w-11 h-11 rounded-[25%]" />
            </div>
            <div>
              <h2
                id="login-modal-title"
                className="text-xl font-extrabold text-[var(--ink)] tracking-tight"
              >
                Masuk ke Lentera<span className="text-[var(--primary-ink)]">Ayat</span>
              </h2>
              <p className="text-xs sm:text-[13px] text-[var(--ink-muted)] mt-1 leading-relaxed">
                Masuk dengan akun Google untuk menyimpan &amp; menyinkronkan progres ibadah Anda di semua perangkat.
              </p>
            </div>
          </div>

          {/* Benefits */}
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              { icon: Cloud, label: 'Sinkronisasi Cloud' },
              { icon: ShieldCheck, label: 'Bookmark & Dzikir' },
              { icon: Lock, label: 'Aman & Privat' },
            ].map(({ icon: Icon, label }) => (
              <div
                key={label}
                className="neu-inset rounded-2xl px-2 py-2.5 flex flex-col items-center gap-1.5"
              >
                <Icon className="w-4 h-4 text-[var(--primary-ink)]" />
                <span className="text-[10.5px] font-semibold text-[var(--arti-ink)] leading-tight">
                  {label}
                </span>
              </div>
            ))}
          </div>

          {/* Google Sign-In Container */}
          <div className="rounded-2xl neu-inset px-4 py-5 flex flex-col items-center justify-center gap-3 min-h-[88px]">
            <div
              ref={googleBtnRef}
              className="relative z-10 isolate [transform:translateZ(0)] flex justify-center min-h-[44px]"
            />

            {gsiStatus === 'loading' && (
              <p className="text-xs text-[var(--ink-muted)] font-medium animate-pulse">
                Menyiapkan tombol Masuk dengan Google...
              </p>
            )}

            {gsiStatus === 'ready' && !syncing && (
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setGsiNotice('');
                    triggerGooglePrompt((msg) => setGsiNotice(msg));
                  }}
                  className="font-bold text-[var(--primary-ink)] hover:underline cursor-pointer"
                >
                  Tombol tidak merespon? Login alternatif
                </button>
                <button
                  type="button"
                  onClick={() => setRetryTick((n) => n + 1)}
                  className="inline-flex items-center gap-1 font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  Muat ulang
                </button>
              </div>
            )}

            {gsiStatus === 'unavailable' && (
              <div className="text-center space-y-2.5">
                <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                  Layanan Google Sign-In belum termuat. Periksa koneksi internet atau nonaktifkan pemblokir skrip lalu coba lagi.
                </p>
                <button
                  type="button"
                  onClick={() => setRetryTick((n) => n + 1)}
                  className="la-accent-btn inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Muat Ulang
                </button>
              </div>
            )}

            {gsiNotice && !syncing && (
              <p className="text-[11px] font-medium la-amber-text leading-relaxed">
                {gsiNotice}
              </p>
            )}

            {syncing && (
              <p className="text-xs font-semibold text-[var(--primary-ink)]">
                Menghubungkan &amp; menyinkronkan akun...
              </p>
            )}

            {syncStatus && !syncing && (
              <p className="text-xs font-semibold la-amber-text">{syncStatus}</p>
            )}
          </div>

          <p className="text-[11px] text-[var(--ink-muted)] leading-relaxed">
            Dengan masuk, progres bacaan, penanda ayat, dan dzikir pribadi Anda dapat dipulihkan kapan saja.
          </p>
        </div>
      </div>
    </div>
  );
}
