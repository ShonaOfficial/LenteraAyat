import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Compass, MapPin } from 'lucide-react';
import {
  calculateDistanceToKaabaKm,
  calculateQiblaBearing,
  INDONESIAN_CITIES,
} from '../data/learningContent';

interface QiblaViewProps {
  selectedCityId: string;
  onChangeCity: (cityId: string) => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}

export function QiblaView({
  selectedCityId,
  onChangeCity,
  onBack,
  onToast,
}: QiblaViewProps) {
  const [deviceHeading, setDeviceHeading] = useState<number | null>(null);
  const [sensorActive, setSensorActive] = useState(false);

  const city = useMemo(
    () => INDONESIAN_CITIES.find((c) => c.id === selectedCityId) || INDONESIAN_CITIES[0],
    [selectedCityId]
  );

  const bearing = useMemo(
    () => calculateQiblaBearing(city.lat, city.lng),
    [city.lat, city.lng]
  );
  const distanceKm = useMemo(
    () => calculateDistanceToKaabaKm(city.lat, city.lng),
    [city.lat, city.lng]
  );

  useEffect(() => {
    if (!sensorActive) return;
    const handleOrientation = (e: DeviceOrientationEvent) => {
      const webkitHeading = (e as unknown as { webkitCompassHeading?: number })
        .webkitCompassHeading;
      if (typeof webkitHeading === 'number') {
        setDeviceHeading(webkitHeading);
      } else if (typeof e.alpha === 'number') {
        setDeviceHeading((360 - e.alpha) % 360);
      }
    };
    window.addEventListener('deviceorientation', handleOrientation, true);
    return () => window.removeEventListener('deviceorientation', handleOrientation, true);
  }, [sensorActive]);

  const handleToggleSensor = async () => {
    if (sensorActive) {
      setSensorActive(false);
      setDeviceHeading(null);
      return;
    }
    const devOri = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devOri?.requestPermission === 'function') {
      try {
        const res = await devOri.requestPermission();
        if (res !== 'granted') {
          onToast('Izin sensor kompas ditolak');
          return;
        }
      } catch {
        onToast('Sensor kompas tidak tersedia di perangkat ini');
        return;
      }
    }
    setSensorActive(true);
    onToast('Sensor kompas diaktifkan (jika didukung perangkat)');
  };

  const dialRotation = deviceHeading !== null ? -deviceHeading : 0;
  const needleRotation = bearing + dialRotation;

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[780px] mx-auto p-4 sm:p-6 lg:p-7 space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="w-9 h-9 rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--primary-ink)] flex items-center justify-center hover:border-[var(--primary)] cursor-pointer shrink-0"
            aria-label="Kembali ke Beranda"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--primary-ink)]">
              Arah Kiblat
            </h1>
            <p className="text-xs sm:text-sm text-[var(--ink-muted)]">
              Perhitungan sudut arah Ka&apos;bah (21.4225° LU, 39.8262° BT) dari kota Anda.
            </p>
          </div>
        </div>

        <section
          className="hero-pattern rounded-3xl p-6 sm:p-8 text-white border border-[#1d5e4c] flex flex-col items-center text-center space-y-6"
          style={{ boxShadow: 'var(--shadow-soft)' }}
        >
          {/* Compass Dial SVG */}
          <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
            <svg viewBox="0 0 260 260" className="w-full h-full">
              <g transform={`rotate(${dialRotation} 130 130)`}>
                <circle
                  cx="130"
                  cy="130"
                  r="120"
                  fill="rgba(11,50,40,0.75)"
                  stroke="rgba(217,158,50,0.65)"
                  strokeWidth="3"
                />
                <circle
                  cx="130"
                  cy="130"
                  r="102"
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="1"
                  strokeDasharray="4 6"
                />
                <text x="130" y="34" textAnchor="middle" fill="#f3d082" fontSize="14" fontWeight="800">
                  U
                </text>
                <text x="228" y="135" textAnchor="middle" fill="#d1fae5" fontSize="13" fontWeight="700">
                  T
                </text>
                <text x="130" y="236" textAnchor="middle" fill="#d1fae5" fontSize="13" fontWeight="700">
                  S
                </text>
                <text x="32" y="135" textAnchor="middle" fill="#d1fae5" fontSize="13" fontWeight="700">
                  B
                </text>
              </g>

              {/* Qibla Pointer Needle */}
              <g transform={`rotate(${needleRotation} 130 130)`}>
                <polygon points="130,36 121,130 139,130" fill="#f3ca6b" />
                <polygon points="130,224 123,130 137,130" fill="rgba(255,255,255,0.28)" />
                <circle cx="130" cy="36" r="10" fill="#124638" stroke="#f3ca6b" strokeWidth="2.5" />
                <rect x="125" y="31" width="10" height="10" rx="1" fill="#0b3228" stroke="#f3ca6b" strokeWidth="1" />
              </g>

              <circle cx="130" cy="130" r="8" fill="#f3d082" />
            </svg>
          </div>

          <div className="space-y-1">
            <div className="text-4xl font-extrabold text-goldLight tabular-nums">
              {bearing}&deg;
            </div>
            <p className="text-sm font-semibold text-emerald-100">
              dari Utara (Barat Laut) &bull; {distanceKm.toLocaleString('id-ID')} km ke Makkah
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 w-full max-w-md">
            <div className="relative flex-1 min-w-[180px]">
              <select
                value={selectedCityId}
                onChange={(e) => onChangeCity(e.target.value)}
                aria-label="Pilih kota"
                className="w-full appearance-none bg-emeraldDark/80 border border-goldAccent/45 rounded-xl pl-9 pr-4 py-2.5 text-xs font-semibold text-white focus:outline-none focus:border-goldLight cursor-pointer"
              >
                {INDONESIAN_CITIES.map((c) => (
                  <option key={c.id} value={c.id} className="bg-emeraldDark text-white">
                    {c.name} ({c.province})
                  </option>
                ))}
              </select>
              <MapPin className="w-4 h-4 text-goldLight absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            <button
              type="button"
              onClick={handleToggleSensor}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold border transition cursor-pointer whitespace-nowrap ${
                sensorActive
                  ? 'bg-goldAccent text-emeraldDark border-goldAccent'
                  : 'bg-white/10 hover:bg-white/20 text-white border-white/25'
              }`}
            >
              <Compass className="w-4 h-4" />
              {sensorActive ? 'Matikan Sensor' : 'Aktifkan Sensor HP'}
            </button>
          </div>
        </section>

        <section
          className="bg-[var(--surface-strong)] border border-[var(--border-subtle)] rounded-3xl p-5 text-xs sm:text-sm text-[var(--arti-ink)] leading-relaxed"
          style={{ boxShadow: 'var(--shadow-card)' }}
        >
          <p className="font-bold text-[var(--primary-ink)] mb-1">
            Cara menggunakan di desktop atau HP:
          </p>
          <p>
            Arahkan bagian atas perangkat ke Utara sejati (0&deg;), lalu putar mengikuti jarum emas ke sudut{' '}
            <strong className="tabular-nums text-[var(--primary-ink)]">{bearing}&deg;</strong> untuk menghadap Ka&apos;bah dari{' '}
            <strong>{city.name}</strong>.
          </p>
        </section>
      </div>
    </div>
  );
}
