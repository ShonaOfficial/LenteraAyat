import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Compass, Crosshair, Map as MapIcon, MapPin } from 'lucide-react';
import { INDONESIAN_CITIES } from '../data/learningContent';
import {
  calculateExactDistanceToKaabaKm,
  calculateExactQiblaBearing,
  formatCardinalDirection,
  KAABA_LAT,
  KAABA_LNG,
  normalizeDeg,
  signedAngleDelta,
} from '../utils/qibla';
import { ModernQiblaCompass } from './ModernQiblaCompass';
import { QiblaMapTab } from './QiblaMapTab';

type QiblaTab = 'compass' | 'map';
type SensorMode = 'idle' | 'listening' | 'absolute' | 'ios' | 'relative' | 'unavailable';

interface QiblaViewProps {
  selectedCityId: string;
  onChangeCity: (cityId: string) => void;
  onBack: () => void;
  onToast: (msg: string) => void;
}

interface CustomCoords {
  lat: number;
  lng: number;
  label: string;
}

function getScreenOrientationAngle(): number {
  if (typeof screen !== 'undefined' && typeof screen.orientation?.angle === 'number') {
    return screen.orientation.angle;
  }
  const winOri = (window as unknown as { orientation?: number }).orientation;
  return typeof winOri === 'number' ? winOri : 0;
}

export function QiblaView({
  selectedCityId,
  onChangeCity,
  onBack,
  onToast,
}: QiblaViewProps) {
  const [activeTab, setActiveTab] = useState<QiblaTab>('compass');
  const [customCoords, setCustomCoords] = useState<CustomCoords | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);

  const [sensorActive, setSensorActive] = useState(false);
  const [sensorMode, setSensorMode] = useState<SensorMode>('idle');
  const [heading, setHeading] = useState<number>(0);
  const [hasLiveSensorHeading, setHasLiveSensorHeading] = useState(false);

  const smoothHeadingRef = useRef<number | null>(null);
  const receivedReadingRef = useRef(false);

  const city = useMemo(
    () => INDONESIAN_CITIES.find((c) => c.id === selectedCityId) || INDONESIAN_CITIES[0],
    [selectedCityId]
  );

  const activeLat = customCoords?.lat ?? city.lat;
  const activeLng = customCoords?.lng ?? city.lng;
  const activeLocationLabel = customCoords?.label ?? `${city.name}, ${city.province}`;

  // Single source of truth shared identically with ModernQiblaCompass and QiblaMapTab (Leaflet JS)
  const bearingExact = useMemo(
    () => calculateExactQiblaBearing(activeLat, activeLng),
    [activeLat, activeLng]
  );
  const distanceExactKm = useMemo(
    () => calculateExactDistanceToKaabaKm(activeLat, activeLng),
    [activeLat, activeLng]
  );
  const cardinalLabel = useMemo(
    () => formatCardinalDirection(bearingExact),
    [bearingExact]
  );

  const handleCitySelect = (cityId: string) => {
    setCustomCoords(null);
    onChangeCity(cityId);
  };

  const handleRequestGps = useCallback(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      onToast('Perangkat/browser ini tidak mendukung GPS');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsLoading(false);
        setCustomCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          label: `Lokasi GPS (±${Math.round(pos.coords.accuracy)} m)`,
        });
        onToast('Lokasi GPS akurat berhasil digunakan');
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          onToast('Izin lokasi ditolak. Aktifkan izin lokasi di browser.');
        } else {
          onToast('Gagal mendapatkan GPS. Pastikan sinyal lokasi aktif.');
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 }
    );
  }, [onToast]);

  const handleMapPick = useCallback((lat: number, lng: number) => {
    setCustomCoords({
      lat,
      lng,
      label: 'Titik Peta Pilihan',
    });
  }, []);

  // Cross-platform sensor listener: Android deviceorientationabsolute + iOS webkitCompassHeading
  useEffect(() => {
    if (!sensorActive) return;

    receivedReadingRef.current = false;
    smoothHeadingRef.current = null;
    setSensorMode('listening');
    let usingAbsoluteEvent = false;

    const applySmoothedHeading = (raw: number) => {
      const target = normalizeDeg(raw);
      if (smoothHeadingRef.current === null) {
        smoothHeadingRef.current = target;
      } else {
        const delta = signedAngleDelta(smoothHeadingRef.current, target);
        const factor = Math.abs(delta) > 35 ? 0.35 : 0.2;
        smoothHeadingRef.current = normalizeDeg(smoothHeadingRef.current + delta * factor);
      }
      setHasLiveSensorHeading(true);
      setHeading(Number(smoothHeadingRef.current.toFixed(1)));
    };

    const onAbsolute = (e: DeviceOrientationEvent) => {
      if (typeof e.alpha !== 'number') return;
      usingAbsoluteEvent = true;
      receivedReadingRef.current = true;
      setSensorMode('absolute');
      applySmoothedHeading(360 - e.alpha + getScreenOrientationAngle());
    };

    const onStandard = (e: DeviceOrientationEvent) => {
      if (usingAbsoluteEvent) return;
      const webkitHeading = (e as unknown as { webkitCompassHeading?: number })
        .webkitCompassHeading;
      if (typeof webkitHeading === 'number' && Number.isFinite(webkitHeading)) {
        receivedReadingRef.current = true;
        setSensorMode('ios');
        applySmoothedHeading(webkitHeading + getScreenOrientationAngle());
        return;
      }
      if (typeof e.alpha === 'number') {
        receivedReadingRef.current = true;
        setSensorMode(e.absolute ? 'absolute' : 'relative');
        applySmoothedHeading(360 - e.alpha + getScreenOrientationAngle());
      }
    };

    const supportsAbsolute = 'ondeviceorientationabsolute' in window;
    if (supportsAbsolute) {
      window.addEventListener(
        'deviceorientationabsolute',
        onAbsolute as EventListener,
        true
      );
    }
    window.addEventListener('deviceorientation', onStandard, true);

    const watchdog = window.setTimeout(() => {
      if (!receivedReadingRef.current) {
        setSensorMode('unavailable');
        onToast('Sensor kompas tidak mengirim data di perangkat ini');
      }
    }, 2000);

    return () => {
      window.clearTimeout(watchdog);
      if (supportsAbsolute) {
        window.removeEventListener(
          'deviceorientationabsolute',
          onAbsolute as EventListener,
          true
        );
      }
      window.removeEventListener('deviceorientation', onStandard, true);
    };
  }, [sensorActive, onToast]);

  const handleToggleSensor = async () => {
    if (sensorActive) {
      setSensorActive(false);
      setSensorMode('idle');
      setHasLiveSensorHeading(false);
      setHeading(0);
      smoothHeadingRef.current = null;
      onToast('Sensor kompas dimatikan');
      return;
    }
    const devOri = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (typeof devOri === 'undefined') {
      setSensorMode('unavailable');
      onToast('Perangkat tidak mendukung sensor kompas');
      return;
    }
    if (typeof devOri?.requestPermission === 'function') {
      try {
        const res = await devOri.requestPermission();
        if (res !== 'granted') {
          onToast('Izin sensor kompas ditolak');
          return;
        }
      } catch {
        setSensorMode('unavailable');
        onToast('Sensor kompas tidak tersedia di perangkat ini');
        return;
      }
    }
    setSensorActive(true);
    onToast('Sensor kompas diaktifkan');
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[900px] mx-auto p-4 sm:p-6 lg:p-7 space-y-5 pb-10">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="w-9 h-9 rounded-xl bg-[var(--surface-strong)] border border-[var(--border-subtle)] text-[var(--primary-ink)] flex items-center justify-center hover:border-[var(--primary)] cursor-pointer shrink-0"
              aria-label="Kembali ke Beranda"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--primary-ink)] leading-tight">
                Arah Kiblat
              </h1>
              <p className="text-xs sm:text-sm text-[var(--ink-muted)] truncate">
                Ka&apos;bah ({KAABA_LAT.toFixed(4)}&deg; LU, {KAABA_LNG.toFixed(4)}&deg; BT) &bull;{' '}
                {activeLocationLabel}
              </p>
            </div>
          </div>

          {/* 2-Tab Switcher: Kompas | Peta Kiblat (Leaflet) */}
          <div className="inline-flex items-center gap-1 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-1 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('compass')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer transition ${
                activeTab === 'compass'
                  ? 'bg-[var(--primary)] text-white shadow-sm'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              Kompas
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('map')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer transition ${
                activeTab === 'map'
                  ? 'bg-[var(--primary)] text-white shadow-sm'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              <MapIcon className="w-3.5 h-3.5" />
              Peta Kiblat
            </button>
          </div>
        </div>

        {/* Shared City & GPS Selector Row */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <select
              value={customCoords ? '__custom__' : selectedCityId}
              onChange={(e) => {
                if (e.target.value !== '__custom__') handleCitySelect(e.target.value);
              }}
              aria-label="Pilih kota"
              className="w-full appearance-none bg-[var(--surface-strong)] border border-[var(--border-subtle)] rounded-xl pl-9 pr-4 py-2.5 text-xs font-semibold text-[var(--ink)] focus:outline-none focus:border-[var(--primary)] cursor-pointer"
            >
              {customCoords && (
                <option value="__custom__">
                  {customCoords.label} ({customCoords.lat.toFixed(5)}, {customCoords.lng.toFixed(5)})
                </option>
              )}
              {INDONESIAN_CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.province})
                </option>
              ))}
            </select>
            <MapPin className="w-4 h-4 text-[var(--primary-ink)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>

          <button
            type="button"
            onClick={handleRequestGps}
            disabled={gpsLoading}
            className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 hover:bg-teal-500 text-white px-3.5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 transition shrink-0"
          >
            <Crosshair className={`w-3.5 h-3.5 ${gpsLoading ? 'animate-spin' : ''}`} />
            {gpsLoading ? 'Mencari...' : 'Gunakan GPS'}
          </button>
        </div>

        {activeTab === 'compass' ? (
          <>
            <ModernQiblaCompass
              bearingExact={bearingExact}
              distanceKm={distanceExactKm}
              heading={heading}
              sensorActive={sensorActive}
              sensorMode={sensorMode}
              onToggleSensor={handleToggleSensor}
              onOpenMap={() => setActiveTab('map')}
            />

            <section
              className="bg-[var(--surface-strong)] border border-[var(--border-subtle)] rounded-3xl p-5 text-xs sm:text-sm text-[var(--arti-ink)] leading-relaxed space-y-2"
              style={{ boxShadow: 'var(--shadow-card)' }}
            >
              <p className="font-bold text-[var(--primary-ink)]">
                Tips penggunaan kompas modern:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-[12px] sm:text-[13px]">
                <li>
                  Pilih tampilan <strong>Keduanya</strong>, <strong>Bulat</strong>, atau <strong>Garis Lurus</strong> sesuai kenyamanan Anda. Anda juga dapat memilih mode <strong>Putar Piringan</strong> atau <strong>Hanya Jarum</strong> di bawah kompas bulat.
                </li>
                <li>
                  Penanda <strong>Ka&apos;bah emas</strong> selalu terhitung presisi di sudut{' '}
                  <strong className="tabular-nums">{bearingExact.toFixed(2)}&deg;</strong> ({cardinalLabel}) — sama persis dengan garis geodesik di tab <strong>Peta Kiblat</strong>.
                </li>
                <li>
                  Kompas digerakkan sepenuhnya oleh sensor perangkat. Aktifkan tombol <strong>Sensor HP</strong> di ponsel, letakkan datar, lalu putar badan Anda hingga penanda emas tepat di garis tengah atas.
                </li>
              </ul>
            </section>
          </>
        ) : (
          <QiblaMapTab
            lat={activeLat}
            lng={activeLng}
            locationLabel={activeLocationLabel}
            bearingExact={bearingExact}
            distanceKm={distanceExactKm}
            liveHeading={hasLiveSensorHeading ? heading : null}
            gpsLoading={gpsLoading}
            onRequestGps={handleRequestGps}
            onPickLocation={handleMapPick}
          />
        )}
      </div>
    </div>
  );
}
