import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Compass,
  CornerUpLeft,
  CornerUpRight,
  Crosshair,
  Map as MapIcon,
  MapPin,
  RotateCw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  calculateDistanceToKaabaKm,
  calculateQiblaBearing,
  INDONESIAN_CITIES,
} from '../data/learningContent';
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

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function signedAngleDelta(fromDeg: number, toDeg: number): number {
  return ((toDeg - fromDeg + 540) % 360) - 180;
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
  const [deviceHeading, setDeviceHeading] = useState<number | null>(null);
  const [manualHeading, setManualHeading] = useState<number | null>(null);

  const smoothHeadingRef = useRef<number | null>(null);
  const receivedReadingRef = useRef(false);
  const alignedHapticRef = useRef(false);

  const city = useMemo(
    () => INDONESIAN_CITIES.find((c) => c.id === selectedCityId) || INDONESIAN_CITIES[0],
    [selectedCityId]
  );

  const activeLat = customCoords?.lat ?? city.lat;
  const activeLng = customCoords?.lng ?? city.lng;
  const activeLocationLabel = customCoords?.label ?? `${city.name}, ${city.province}`;

  const bearing = useMemo(
    () => calculateQiblaBearing(activeLat, activeLng),
    [activeLat, activeLng]
  );
  const distanceKm = useMemo(
    () => calculateDistanceToKaabaKm(activeLat, activeLng),
    [activeLat, activeLng]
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

  const handleMapPick = useCallback(
    (lat: number, lng: number) => {
      setCustomCoords({
        lat,
        lng,
        label: 'Titik Peta Pilihan',
      });
    },
    []
  );

  // Robust cross-platform compass sensor listener:
  // 1. Android Chrome: prefer `deviceorientationabsolute` for true/magnetic North
  // 2. iOS Safari: `webkitCompassHeading`
  // 3. Compensate screen orientation angle + circular low-pass smoothing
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
        // Smooth out micro-jitter while keeping fast response on deliberate turns
        const factor = Math.abs(delta) > 35 ? 0.35 : 0.18;
        smoothHeadingRef.current = normalizeDeg(smoothHeadingRef.current + delta * factor);
      }
      setDeviceHeading(Math.round(smoothHeadingRef.current));
    };

    const onAbsolute = (e: DeviceOrientationEvent) => {
      if (typeof e.alpha !== 'number') return;
      usingAbsoluteEvent = true;
      receivedReadingRef.current = true;
      setSensorMode('absolute');
      const screenAngle = getScreenOrientationAngle();
      applySmoothedHeading(360 - e.alpha + screenAngle);
    };

    const onStandard = (e: DeviceOrientationEvent) => {
      if (usingAbsoluteEvent) return;
      const webkitHeading = (e as unknown as { webkitCompassHeading?: number })
        .webkitCompassHeading;
      if (typeof webkitHeading === 'number' && Number.isFinite(webkitHeading)) {
        receivedReadingRef.current = true;
        setSensorMode('ios');
        const screenAngle = getScreenOrientationAngle();
        applySmoothedHeading(webkitHeading + screenAngle);
        return;
      }
      if (typeof e.alpha === 'number') {
        receivedReadingRef.current = true;
        setSensorMode(e.absolute ? 'absolute' : 'relative');
        const screenAngle = getScreenOrientationAngle();
        applySmoothedHeading(360 - e.alpha + screenAngle);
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
      }
    }, 1800);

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
  }, [sensorActive]);

  const handleToggleSensor = async () => {
    if (sensorActive) {
      setSensorActive(false);
      setSensorMode('idle');
      setDeviceHeading(null);
      smoothHeadingRef.current = null;
      return;
    }
    setManualHeading(null);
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
        setSensorMode('unavailable');
        onToast('Sensor kompas tidak tersedia di perangkat ini');
        return;
      }
    }
    setSensorActive(true);
  };

  // Effective heading: live sensor OR manual preview slider
  const effectiveHeading = sensorActive && deviceHeading !== null ? deviceHeading : manualHeading;
  const dialRotation = effectiveHeading !== null ? -effectiveHeading : 0;
  const needleRotation = bearing + dialRotation;
  const turnDelta = effectiveHeading !== null ? Math.round(signedAngleDelta(effectiveHeading, bearing)) : null;
  const isAligned = turnDelta !== null && Math.abs(turnDelta) <= 5;

  // Single subtle haptic feedback when newly aligned to Ka'bah
  useEffect(() => {
    if (sensorActive && isAligned && !alignedHapticRef.current) {
      alignedHapticRef.current = true;
      try {
        navigator.vibrate?.(40);
      } catch {
        // Ignore unsupported vibration API
      }
    } else if (!isAligned) {
      alignedHapticRef.current = false;
    }
  }, [isAligned, sensorActive]);

  // 72 crisp compass dial ticks (every 5°)
  const ticks = useMemo(
    () =>
      Array.from({ length: 72 }, (_, i) => {
        const deg = i * 5;
        const isMajor = deg % 30 === 0;
        const isMedium = deg % 15 === 0 && !isMajor;
        return { deg, isMajor, isMedium };
      }),
    []
  );

  const cardinals = [
    { deg: 0, label: 'U', color: '#f3ca6b', size: 15, weight: 800 },
    { deg: 45, label: 'TL', color: '#99cbbd', size: 9.5, weight: 700 },
    { deg: 90, label: 'T', color: '#e2f1ec', size: 13, weight: 700 },
    { deg: 135, label: 'TG', color: '#99cbbd', size: 9.5, weight: 700 },
    { deg: 180, label: 'S', color: '#e2f1ec', size: 13, weight: 700 },
    { deg: 225, label: 'BD', color: '#99cbbd', size: 9.5, weight: 700 },
    { deg: 270, label: 'B', color: '#e2f1ec', size: 13, weight: 700 },
    { deg: 315, label: 'BL', color: '#99cbbd', size: 9.5, weight: 700 },
  ];

  const sensorBadge = (() => {
    switch (sensorMode) {
      case 'absolute':
      case 'ios':
        return { label: 'Kompas Live Aktif', tone: 'emerald' };
      case 'relative':
        return { label: 'Sensor Relatif — Gerakkan Angka 8', tone: 'amber' };
      case 'listening':
        return { label: 'Membaca sensor perangkat...', tone: 'teal' };
      case 'unavailable':
        return { label: 'Sensor tidak terdeteksi — pakai Peta/Manual', tone: 'rose' };
      default:
        return null;
    }
  })();

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-[880px] mx-auto p-4 sm:p-6 lg:p-7 space-y-5 pb-10">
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
                Sudut akurat Ka&apos;bah (21.4225&deg; LU, 39.8262&deg; BT) &bull; {activeLocationLabel}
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
                  {customCoords.label} ({customCoords.lat.toFixed(4)}, {customCoords.lng.toFixed(4)})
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
            <section
              className={`hero-pattern rounded-3xl p-5 sm:p-7 text-white border transition-colors flex flex-col items-center text-center space-y-5 ${
                isAligned
                  ? 'border-emerald-300 shadow-[0_0_40px_rgba(52,211,153,0.28)]'
                  : 'border-[#1d5e4c]'
              }`}
              style={{ boxShadow: 'var(--shadow-soft)' }}
            >
              {/* Status Guidance Pill */}
              <div className="min-h-[30px] flex items-center justify-center">
                {turnDelta !== null ? (
                  isAligned ? (
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/20 border border-emerald-300/70 px-4 py-1.5 text-xs font-extrabold text-emerald-200 animate-pulse">
                      <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                      Sudah Menghadap Kiblat! ({effectiveHeading}&deg;)
                    </div>
                  ) : turnDelta > 0 ? (
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 border border-amber-300/45 px-4 py-1.5 text-xs font-bold text-amber-200 tabular-nums">
                      <CornerUpRight className="w-4 h-4" />
                      Putar ke kanan {Math.abs(turnDelta)}&deg;
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/15 border border-amber-300/45 px-4 py-1.5 text-xs font-bold text-amber-200 tabular-nums">
                      <CornerUpLeft className="w-4 h-4" />
                      Putar ke kiri {Math.abs(turnDelta)}&deg;
                    </div>
                  )
                ) : (
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/15 px-3.5 py-1 text-[11.5px] font-semibold text-emerald-100">
                    Ketuk <strong className="text-goldLight">Aktifkan Sensor HP</strong> atau buka <strong className="text-goldLight">Peta Kiblat</strong>
                  </div>
                )}
              </div>

              {/* Precision Compass Dial */}
              <div className="relative w-[270px] h-[270px] sm:w-[300px] sm:h-[300px] flex items-center justify-center">
                {/* Fixed top indicator representing top edge of the user's phone */}
                <div
                  className="pointer-events-none absolute -top-2.5 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center"
                  title="Arah atas perangkat Anda"
                >
                  <div
                    className={`w-0 h-0 border-l-[8px] border-r-[8px] border-b-[13px] border-l-transparent border-r-transparent rotate-180 transition-colors ${
                      isAligned ? 'border-b-emerald-300 drop-shadow-[0_0_8px_rgba(110,231,183,0.9)]' : 'border-b-rose-400'
                    }`}
                  />
                </div>

                <svg viewBox="0 0 280 280" className="w-full h-full select-none">
                  {/* Outer static bezel ring */}
                  <circle
                    cx="140"
                    cy="140"
                    r="132"
                    fill="rgba(6,33,31,0.88)"
                    stroke={isAligned ? '#6ee7b7' : 'rgba(243,202,107,0.6)'}
                    strokeWidth={isAligned ? '4' : '3'}
                  />

                  {/* Rotating Compass Rose */}
                  <g
                    transform={`rotate(${dialRotation} 140 140)`}
                    style={{ transition: sensorActive ? 'transform 60ms linear' : 'transform 220ms ease-out' }}
                  >
                    {/* Fine degree tick marks */}
                    {ticks.map((t) => {
                      const rOuter = 126;
                      const rInner = t.isMajor ? 114 : t.isMedium ? 119 : 122;
                      return (
                        <line
                          key={t.deg}
                          x1="140"
                          y1={140 - rOuter}
                          x2="140"
                          y2={140 - rInner}
                          stroke={
                            t.deg === 0
                              ? '#f3ca6b'
                              : t.isMajor
                                ? 'rgba(255,255,255,0.72)'
                                : 'rgba(255,255,255,0.22)'
                          }
                          strokeWidth={t.deg === 0 ? 3 : t.isMajor ? 1.8 : 1}
                          transform={`rotate(${t.deg} 140 140)`}
                        />
                      );
                    })}

                    {/* Subtle inner dashed ring */}
                    <circle
                      cx="140"
                      cy="140"
                      r="86"
                      fill="rgba(11,50,40,0.45)"
                      stroke="rgba(255,255,255,0.12)"
                      strokeWidth="1"
                      strokeDasharray="4 6"
                    />

                    {/* Cardinal & Intercardinal labels */}
                    {cardinals.map((c) => {
                      const rad = ((c.deg - 90) * Math.PI) / 180;
                      const tx = 140 + Math.cos(rad) * 100;
                      const ty = 140 + Math.sin(rad) * 100;
                      return (
                        <text
                          key={c.deg}
                          x={tx}
                          y={ty + 4}
                          textAnchor="middle"
                          fill={c.color}
                          fontSize={c.size}
                          fontWeight={c.weight}
                        >
                          {c.label}
                        </text>
                      );
                    })}

                    {/* North mini indicator dot */}
                    <circle cx="140" cy="24" r="3" fill="#f3ca6b" />
                  </g>

                  {/* Rotating Qibla Pointer Needle with Ka'bah Emblem */}
                  <g
                    transform={`rotate(${needleRotation} 140 140)`}
                    style={{ transition: sensorActive ? 'transform 60ms linear' : 'transform 220ms ease-out' }}
                  >
                    <polygon
                      points="140,36 131,140 149,140"
                      fill={isAligned ? '#6ee7b7' : '#f3ca6b'}
                    />
                    <polygon
                      points="140,236 133,140 147,140"
                      fill="rgba(255,255,255,0.22)"
                    />
                    {/* Ka'bah emblem at needle tip */}
                    <circle
                      cx="140"
                      cy="42"
                      r="14"
                      fill="#0b3228"
                      stroke={isAligned ? '#6ee7b7' : '#f3ca6b'}
                      strokeWidth="2.5"
                    />
                    <rect
                      x="133"
                      y="35"
                      width="14"
                      height="14"
                      rx="2"
                      fill="#111827"
                      stroke="#f3ca6b"
                      strokeWidth="1.2"
                    />
                    <line
                      x1="133.5"
                      y1="39.5"
                      x2="146.5"
                      y2="39.5"
                      stroke="#f3ca6b"
                      strokeWidth="1.8"
                    />
                  </g>

                  {/* Center cap */}
                  <circle cx="140" cy="140" r="10" fill={isAligned ? '#6ee7b7' : '#f3d082'} />
                  <circle cx="140" cy="140" r="4" fill="#0b3228" />
                </svg>
              </div>

              {/* Numeric Readouts */}
              <div className="grid grid-cols-3 gap-2.5 w-full max-w-md">
                <div className="rounded-2xl bg-black/20 border border-white/10 px-2.5 py-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/75">
                    Sudut Kiblat
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-goldLight tabular-nums mt-0.5">
                    {bearing}&deg;
                  </div>
                </div>
                <div className="rounded-2xl bg-black/20 border border-white/10 px-2.5 py-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/75">
                    Arah HP Anda
                  </div>
                  <div className="text-xl sm:text-2xl font-extrabold text-white tabular-nums mt-0.5">
                    {effectiveHeading !== null ? `${effectiveHeading}°` : '—'}
                  </div>
                </div>
                <div className="rounded-2xl bg-black/20 border border-white/10 px-2.5 py-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200/75">
                    Jarak
                  </div>
                  <div className="text-base sm:text-lg font-extrabold text-teal-200 tabular-nums mt-1">
                    {distanceKm.toLocaleString('id-ID')} <span className="text-[10px] font-semibold">km</span>
                  </div>
                </div>
              </div>

              {/* Primary Sensor Control */}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleToggleSensor}
                  className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-extrabold border transition cursor-pointer ${
                    sensorActive
                      ? 'bg-goldAccent text-emeraldDark border-goldAccent'
                      : 'bg-white/10 hover:bg-white/20 text-white border-white/25'
                  }`}
                >
                  <Compass className="w-4 h-4" />
                  {sensorActive ? 'Matikan Sensor Kompas' : 'Aktifkan Sensor HP'}
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('map')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-teal-500/20 hover:bg-teal-500/35 text-teal-100 border border-teal-300/35 px-4 py-2.5 text-xs font-bold cursor-pointer transition"
                >
                  <MapIcon className="w-4 h-4" />
                  Lihat di Peta Leaflet
                </button>
              </div>

              {sensorBadge && (
                <div
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold border ${
                    sensorBadge.tone === 'emerald'
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                      : sensorBadge.tone === 'amber'
                        ? 'bg-amber-400/15 border-amber-300/45 text-amber-200'
                        : sensorBadge.tone === 'rose'
                          ? 'bg-rose-500/15 border-rose-400/40 text-rose-200'
                          : 'bg-white/10 border-white/20 text-emerald-100'
                  }`}
                >
                  <RotateCw className={`w-3 h-3 ${sensorMode === 'listening' ? 'animate-spin' : ''}`} />
                  {sensorBadge.label}
                </div>
              )}

              {/* Manual Heading Simulator / Desktop Fallback */}
              {(!sensorActive || sensorMode === 'unavailable') && (
                <div className="w-full max-w-md pt-3 border-t border-white/10 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-emerald-100/85">
                    <span className="inline-flex items-center gap-1.5">
                      <SlidersHorizontal className="w-3.5 h-3.5 text-goldLight" />
                      Uji Putar Manual (Desktop / Tanpa Sensor)
                    </span>
                    <button
                      type="button"
                      onClick={() => setManualHeading(null)}
                      className="text-goldLight hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={359}
                    value={manualHeading ?? 0}
                    onChange={(e) => setManualHeading(Number(e.target.value))}
                    aria-label="Putar arah perangkat secara manual"
                    className="w-full accent-amber-300 cursor-pointer"
                  />
                </div>
              )}
            </section>

            {/* Clear Calibration & Usage Tips */}
            <section
              className="bg-[var(--surface-strong)] border border-[var(--border-subtle)] rounded-3xl p-5 text-xs sm:text-sm text-[var(--arti-ink)] leading-relaxed space-y-2"
              style={{ boxShadow: 'var(--shadow-card)' }}
            >
              <p className="font-bold text-[var(--primary-ink)]">
                Tips agar arah kompas akurat:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-[12px] sm:text-[13px]">
                <li>Pegang HP mendatar sejajar lantai, lalu aktifkan sensor kompas.</li>
                <li>Jika arah terasa meleset, kalibrasi sensor dengan menggerakkan HP membentuk <strong>angka 8</strong> beberapa kali.</li>
                <li>Jauhkan HP dari casing bermagnet, benda logam besar, atau laptop.</li>
                <li>Untuk akurasi terbaik tanpa bergantung sensor HP, buka tab <strong>Peta Kiblat</strong> mode <strong>Satelit</strong> dan cocokkan garis emas langsung dengan bangunan sekitar Anda.</li>
              </ul>
            </section>
          </>
        ) : (
          <QiblaMapTab
            lat={activeLat}
            lng={activeLng}
            locationLabel={activeLocationLabel}
            bearing={bearing}
            distanceKm={distanceKm}
            gpsLoading={gpsLoading}
            onRequestGps={handleRequestGps}
            onPickLocation={handleMapPick}
          />
        )}
      </div>
    </div>
  );
}
