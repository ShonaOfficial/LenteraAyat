declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (res: { credential?: string }) => void;
            auto_select?: boolean;
            cancel_on_tap_outside?: boolean;
            ux_mode?: 'popup' | 'redirect';
            itp_support?: boolean;
            use_fedcm_for_prompt?: boolean;
          }) => void;
          renderButton: (
            el: HTMLElement,
            options: {
              type?: 'standard' | 'icon';
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              logo_alignment?: 'left' | 'center';
              width?: number;
              locale?: string;
              click_listener?: () => void;
            }
          ) => void;
          prompt?: (
            momentListener?: (notification: {
              isNotDisplayed?: () => boolean;
              isSkippedMoment?: () => boolean;
              isDismissedMoment?: () => boolean;
              getNotDisplayedReason?: () => string;
              getSkippedReason?: () => string;
              getDismissedReason?: () => string;
            }) => void
          ) => void;
          cancel?: () => void;
          disableAutoSelect?: () => void;
        };
      };
    };
  }
}

const GSI_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

let gsiInitializedForClient = '';
let latestCredentialHandler: ((credential: string) => void) | null = null;
let loadPromise: Promise<boolean> | null = null;

export function setGoogleCredentialHandler(handler: (credential: string) => void) {
  latestCredentialHandler = handler;
}

export function ensureGsiScriptLoaded(forceReload = false): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(false);
  }
  if (window.google?.accounts?.id && !forceReload) {
    return Promise.resolve(true);
  }
  if (loadPromise && !forceReload) {
    return loadPromise;
  }

  loadPromise = new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      window.clearInterval(pollId);
      if (!ok) loadPromise = null;
      resolve(ok);
    };

    const existing = document.querySelector<HTMLScriptElement>(
      `script[src^="${GSI_SCRIPT_SRC}"]`
    );

    if (forceReload && existing && !window.google?.accounts?.id) {
      existing.remove();
    }

    const activeScript = document.querySelector<HTMLScriptElement>(
      `script[src^="${GSI_SCRIPT_SRC}"]`
    );

    if (!activeScript) {
      const script = document.createElement('script');
      script.src = GSI_SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => {
        if (window.google?.accounts?.id) finish(true);
      };
      script.onerror = () => finish(false);
      document.head.appendChild(script);
    } else if (forceReload && window.google?.accounts?.id) {
      finish(true);
      return;
    }

    const pollId = window.setInterval(() => {
      if (window.google?.accounts?.id) {
        finish(true);
      }
    }, 150);

    const timeoutId = window.setTimeout(() => {
      finish(Boolean(window.google?.accounts?.id));
    }, 8000);
  });

  return loadPromise;
}

/**
 * Initializes Google Identity Services exactly once per client ID per page load.
 * Subsequent calls safely update the credential callback ref without tearing down
 * the active cross-origin message listener.
 */
export function ensureGsiInitialized(
  clientId: string,
  onCredential: (credential: string) => void
): boolean {
  latestCredentialHandler = onCredential;
  const gsi = window.google?.accounts?.id;
  if (!gsi || !clientId) return false;

  if (gsiInitializedForClient === clientId) {
    return true;
  }

  gsi.initialize({
    client_id: clientId,
    callback: (response) => {
      if (response?.credential && latestCredentialHandler) {
        latestCredentialHandler(response.credential);
      }
    },
    auto_select: false,
    cancel_on_tap_outside: true,
    ux_mode: 'popup',
    itp_support: true,
    use_fedcm_for_prompt: false,
  });
  gsiInitializedForClient = clientId;
  return true;
}

export function renderGoogleSignInButton(
  container: HTMLElement,
  options: {
    theme: 'outline' | 'filled_blue' | 'filled_black';
    width: number;
    size?: 'large' | 'medium' | 'small';
    onClick?: () => void;
  }
): boolean {
  const gsi = window.google?.accounts?.id;
  if (!gsi) return false;
  container.innerHTML = '';
  const clampedWidth = Math.max(200, Math.min(400, Math.round(options.width)));
  gsi.renderButton(container, {
    type: 'standard',
    theme: options.theme,
    size: options.size || 'large',
    shape: 'pill',
    text: 'signin_with',
    logo_alignment: 'left',
    locale: 'id',
    width: clampedWidth,
    click_listener: options.onClick,
  });
  return true;
}

/**
 * Triggers Google's One Tap / popup chooser directly on a user gesture as a fallback
 * when an embedded cross-origin button iframe ignores taps in certain mobile browsers.
 */
export function triggerGooglePrompt(onNotice?: (message: string) => void): boolean {
  const gsi = window.google?.accounts?.id;
  if (!gsi?.prompt) {
    onNotice?.('Layanan Google Sign-In belum siap. Coba muat ulang halaman.');
    return false;
  }
  try {
    gsi.cancel?.();
    gsi.prompt((notification) => {
      if (notification.isNotDisplayed?.()) {
        const reason = notification.getNotDisplayedReason?.() || '';
        if (reason === 'suppressed_by_user' || reason === 'opt_out_or_no_session') {
          onNotice?.('Browser memblokir popup otomatis Google. Silakan gunakan tombol resmi di atas atau buka di Chrome.');
        } else {
          onNotice?.('Login alternatif diblokir browser. Coba ketuk tombol Google sekali lagi atau matikan ad-blocker sementara.');
        }
      } else if (notification.isSkippedMoment?.()) {
        onNotice?.('Permintaan login Google dilewati oleh browser. Coba buka situs di browser Chrome atau periksa izin popup.');
      }
    });
    return true;
  } catch {
    onNotice?.('Tidak dapat membuka popup login Google di browser ini.');
    return false;
  }
}
