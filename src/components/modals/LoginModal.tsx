import { useEffect, useRef, useState } from 'react';
import { Cloud, Lock, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { GOOGLE_CLIENT_ID } from '../../data/constants';
import type { CloudAuth, ThemeMode } from '../../types';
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

  // Render Google Identity Services button directly inside the popup
  useEffect(() => {
    if (!open || cloudAuth.user || !googleBtnRef.current) return;
    let cancelled = false;
    let attempts = 0;
    let timerId: number | undefined;
    const maxAttempts = 20;

    setGsiStatus('loading');

    const tryInitGoogle = () => {
      if (cancelled || !googleBtnRef.current) return;
      const gsi = window.google?.accounts?.id;
      if (gsi) {
        try {
          gsi.initialize({
            client_id: GOOGLE_CLIENT_ID,
            callback: (response) => {
              if (response.credential) {
                onGoogleCredential(response.credential);
              }
            },
            auto_select: false,
          });
          googleBtnRef.current.innerHTML = '';
          gsi.renderButton(googleBtnRef.current, {
            theme: themeMode === 'theme-sepia' ? 'outline' : 'filled_black',
            size: 'large',
            shape: 'pill',
            text: 'signin_with',
            locale: 'id',
            width: 280,
          });
          setGsiStatus('ready');
        } catch {
          setGsiStatus('unavailable');
        }
        return;
      }

      attempts += 1;
      if (attempts >= maxAttempts) {
        setGsiStatus('unavailable');
        return;
      }
      timerId = window.setTimeout(tryInitGoogle, 400);
    };

    tryInitGoogle();
    return () => {
      cancelled = true;
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, [open, cloudAuth.user, themeMode, onGoogleCredential, retryTick]);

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
              <BrandLogo className="w-11 h-11 rounded-xl" />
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
          <div className="rounded-2xl neu-inset px-4 py-5 flex flex-col items-center justify-center gap-3 min-h-[86px]">
            <div ref={googleBtnRef} className="flex justify-center" />

            {gsiStatus === 'loading' && (
              <p className="text-xs text-[var(--ink-muted)] font-medium animate-pulse">
                Menyiapkan tombol Masuk dengan Google...
              </p>
            )}

            {gsiStatus === 'unavailable' && (
              <div className="text-center space-y-2.5">
                <p className="text-xs text-[var(--ink-muted)] leading-relaxed">
                  Layanan Google Sign-In belum termuat. Periksa koneksi internet atau nonaktifkan pemblokir skrip lalu coba lagi.
                </p>
                <button
                  type="button"
                  onClick={() => setRetryTick((n) => n + 1)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-400/20 hover:bg-teal-400/30 border border-teal-300/35 px-4 py-2 text-xs font-bold text-teal-100 transition cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Muat Ulang
                </button>
              </div>
            )}

            {syncing && (
              <p className="text-xs font-semibold text-[var(--primary-ink)]">
                Menghubungkan &amp; menyinkronkan akun...
              </p>
            )}

            {syncStatus && !syncing && (
              <p className="text-xs font-medium text-amber-300">{syncStatus}</p>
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
