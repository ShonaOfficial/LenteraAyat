import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function OfflineIndicator() {
  const [offline, setOffline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const goOffline = () => setOffline(true);
    const goOnline = () => setOffline(false);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="la-offline-banner animate-notif-slide-in pointer-events-auto w-full max-w-sm lg:w-auto px-4 py-2 rounded-2xl shadow-2xl flex items-center gap-2 text-xs font-semibold"
    >
      <WifiOff className="w-4 h-4 la-amber-text shrink-0" />
      <span className="truncate">Mode offline — menampilkan data yang tersimpan</span>
    </div>
  );
}
