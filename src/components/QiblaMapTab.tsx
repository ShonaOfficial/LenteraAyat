import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, Layers, Maximize2, Navigation } from 'lucide-react';
import {
  buildExactQiblaGeodesic,
  formatDms,
  KAABA_LAT,
  KAABA_LNG,
} from '../utils/qibla';

type TileStyle = 'osm' | 'satellite' | 'dark';

const TILE_LAYERS: Record<
  TileStyle,
  { label: string; url: string; attribution: string; maxZoom: number }
> = {
  osm: {
    label: 'Peta',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; OpenStreetMap',
    maxZoom: 19,
  },
  satellite: {
    label: 'Satelit',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '&copy; Esri',
    maxZoom: 19,
  },
  dark: {
    label: 'Gelap',
    url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    attribution: '&copy; OpenStreetMap &copy; CARTO',
    maxZoom: 19,
  },
};

function createKaabaIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    popupAnchor: [0, -18],
    html: `<div style="width:38px;height:38px;border-radius:12px;background:#0b3228;border:2.5px solid #f3ca6b;box-shadow:0 4px 16px rgba(0,0,0,0.45),0 0 12px rgba(243,202,107,0.45);display:flex;align-items:center;justify-content:center;">
      <div style="width:18px;height:18px;border-radius:3px;background:#111827;border:1.5px solid #f3ca6b;position:relative;">
        <div style="position:absolute;top:4px;left:0;right:0;height:2.5px;background:#f3ca6b;"></div>
      </div>
    </div>`,
  });
}

function createUserIcon(bearingDeg: number, liveHeading: number | null): L.DivIcon {
  const coneHtml =
    liveHeading !== null
      ? `<div style="position:absolute;inset:-24px;transform:rotate(${liveHeading}deg);pointer-events:none;display:flex;align-items:flex-start;justify-content:center;">
           <div style="width:0;height:0;border-left:18px solid transparent;border-right:18px solid transparent;border-top:42px solid rgba(56,189,248,0.34);filter:drop-shadow(0 0 6px rgba(56,189,248,0.45));"></div>
         </div>`
      : '';

  return L.divIcon({
    className: '',
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    popupAnchor: [0, -20],
    html: `<div style="position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center;">
      ${coneHtml}
      <div style="position:absolute;inset:0;transform:rotate(${bearingDeg}deg);display:flex;align-items:flex-start;justify-content:center;pointer-events:none;">
        <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:13px solid #f3ca6b;margin-top:-4px;filter:drop-shadow(0 1px 3px rgba(0,0,0,0.55));"></div>
      </div>
      <div style="width:18px;height:18px;border-radius:9999px;background:#14b8a6;border:3px solid #ffffff;box-shadow:0 0 0 4px rgba(20,184,166,0.35),0 4px 10px rgba(0,0,0,0.45);position:relative;z-index:2;"></div>
    </div>`,
  });
}

interface QiblaMapTabProps {
  lat: number;
  lng: number;
  locationLabel: string;
  bearingExact: number;
  distanceKm: number;
  liveHeading: number | null;
  gpsLoading: boolean;
  onRequestGps: () => void;
  onPickLocation: (lat: number, lng: number) => void;
}

export function QiblaMapTab({
  lat,
  lng,
  locationLabel,
  bearingExact,
  distanceKm,
  liveHeading,
  gpsLoading,
  onRequestGps,
  onPickLocation,
}: QiblaMapTabProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const lineGlowRef = useRef<L.Polyline | null>(null);
  const lineCoreRef = useRef<L.Polyline | null>(null);
  const pickCbRef = useRef(onPickLocation);
  pickCbRef.current = onPickLocation;

  const [tileStyle, setTileStyle] = useState<TileStyle>('satellite');

  const geodesicPoints = useMemo(
    () => buildExactQiblaGeodesic(lat, lng, 72),
    [lat, lng]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [lat, lng],
      zoom: 18,
      zoomControl: true,
      attributionControl: true,
    });

    const initialLayer = TILE_LAYERS[tileStyle];
    tileRef.current = L.tileLayer(initialLayer.url, {
      attribution: initialLayer.attribution,
      maxZoom: initialLayer.maxZoom,
    }).addTo(map);

    // Ka'bah Marker
    L.marker([KAABA_LAT, KAABA_LNG], { icon: createKaabaIcon() })
      .addTo(map)
      .bindPopup(
        `<strong>Ka'bah Al-Musyarrafah</strong><br/>Makkah al-Mukarramah<br/>${KAABA_LAT.toFixed(6)}° LU, ${KAABA_LNG.toFixed(6)}° BT`
      );

    // Geodesic Qibla line (soft teal glow + exact gold core)
    const glow = L.polyline(geodesicPoints, {
      color: '#14b8a6',
      weight: 6,
      opacity: 0.42,
    }).addTo(map);
    const core = L.polyline(geodesicPoints, {
      color: '#f3ca6b',
      weight: 3,
      opacity: 0.98,
      dashArray: '8 5',
    }).addTo(map);
    lineGlowRef.current = glow;
    lineCoreRef.current = core;

    // Draggable User Marker with exact Qibla chevron & optional live heading cone
    const userMarker = L.marker([lat, lng], {
      icon: createUserIcon(bearingExact, liveHeading),
      draggable: true,
    }).addTo(map);
    userMarker.bindPopup(
      `<strong>${locationLabel}</strong><br/>Arah Kiblat: ${bearingExact.toFixed(2)}° (${formatDms(bearingExact)})<br/>Jarak: ${distanceKm.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`
    );
    userMarker.on('dragend', () => {
      const pos = userMarker.getLatLng();
      pickCbRef.current(pos.lat, pos.lng);
    });
    userMarkerRef.current = userMarker;

    map.on('click', (e: L.LeafletMouseEvent) => {
      pickCbRef.current(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      tileRef.current = null;
      userMarkerRef.current = null;
      lineGlowRef.current = null;
      lineCoreRef.current = null;
    };
    // Initialize map once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch tile layer
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) {
      map.removeLayer(tileRef.current);
    }
    const cfg = TILE_LAYERS[tileStyle];
    tileRef.current = L.tileLayer(cfg.url, {
      attribution: cfg.attribution,
      maxZoom: cfg.maxZoom,
    }).addTo(map);
    tileRef.current.bringToBack();
  }, [tileStyle]);

  // Keep user marker, live heading cone, and exact geodesic line synchronized
  useEffect(() => {
    if (!mapRef.current) return;
    if (userMarkerRef.current) {
      userMarkerRef.current.setLatLng([lat, lng]);
      userMarkerRef.current.setIcon(createUserIcon(bearingExact, liveHeading));
      userMarkerRef.current.setPopupContent(
        `<strong>${locationLabel}</strong><br/>Arah Kiblat: ${bearingExact.toFixed(2)}° (${formatDms(bearingExact)})<br/>Jarak: ${distanceKm.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`
      );
    }
    if (lineGlowRef.current) lineGlowRef.current.setLatLngs(geodesicPoints);
    if (lineCoreRef.current) lineCoreRef.current.setLatLngs(geodesicPoints);
  }, [lat, lng, bearingExact, distanceKm, liveHeading, locationLabel, geodesicPoints]);

  const focusUser = () => {
    mapRef.current?.setView([lat, lng], 19, { animate: true });
  };

  const focusKaaba = () => {
    mapRef.current?.setView([KAABA_LAT, KAABA_LNG], 17, { animate: true });
  };

  const fitFullLine = () => {
    const bounds = L.latLngBounds([
      [lat, lng],
      [KAABA_LAT, KAABA_LNG],
    ]);
    mapRef.current?.fitBounds(bounds, { padding: [44, 44], animate: true });
  };

  return (
    <div className="space-y-3">
      {/* Map Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] p-1">
          <Layers className="w-3.5 h-3.5 text-[var(--ink-muted)] ml-1.5 mr-0.5 shrink-0" />
          {(Object.keys(TILE_LAYERS) as TileStyle[]).map((key) => {
            const active = tileStyle === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTileStyle(key)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition ${
                  active
                    ? 'bg-[var(--primary)] text-white shadow-sm'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                {TILE_LAYERS[key].label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onRequestGps}
            disabled={gpsLoading}
            className="inline-flex items-center gap-1 rounded-xl bg-teal-600 hover:bg-teal-500 text-white px-3 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-60 transition"
          >
            <Crosshair className={`w-3.5 h-3.5 ${gpsLoading ? 'animate-spin' : ''}`} />
            {gpsLoading ? 'Mencari GPS...' : 'GPS Akurat'}
          </button>
          <button
            type="button"
            onClick={focusUser}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] hover:border-[var(--primary)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--ink)] cursor-pointer transition"
          >
            <Navigation className="w-3 h-3 text-[var(--primary-ink)]" />
            Lokasi Saya
          </button>
          <button
            type="button"
            onClick={fitFullLine}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] hover:border-[var(--primary)] px-2.5 py-1.5 text-[11px] font-bold text-[var(--ink)] cursor-pointer transition"
          >
            <Maximize2 className="w-3 h-3 text-amber-400 [html.theme-sepia_&]:text-amber-700" />
            Seluruh Jalur
          </button>
          <button
            type="button"
            onClick={focusKaaba}
            className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-strong)] hover:border-amber-400/60 px-2.5 py-1.5 text-[11px] font-bold text-[var(--ink)] cursor-pointer transition"
          >
            Ka&apos;bah
          </button>
        </div>
      </div>

      {/* Interactive Leaflet Map Container */}
      <div className="relative rounded-3xl overflow-hidden border border-[var(--border-strong)] shadow-xl bg-[#07241f]">
        <div
          ref={containerRef}
          className="w-full h-[380px] sm:h-[440px] z-0"
          aria-label="Peta interaktif arah kiblat"
        />

        {/* Floating precision bearing summary chip */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-[400] rounded-2xl bg-[#06211f]/92 border border-goldAccent/45 px-3.5 py-2 text-white backdrop-blur-md shadow-lg">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-extrabold text-goldLight text-sm tabular-nums">
              {bearingExact.toFixed(2)}&deg;
            </span>
            <span className="text-[10px] font-semibold text-emerald-200/80 tabular-nums">
              ({formatDms(bearingExact)})
            </span>
          </div>
          <p className="text-[10.5px] font-semibold text-emerald-100 tabular-nums mt-0.5">
            {distanceKm.toLocaleString('id-ID', {
              minimumFractionDigits: 1,
              maximumFractionDigits: 1,
            })}{' '}
            km ke Makkah
            {liveHeading !== null ? ` • Hadap ${liveHeading.toFixed(0)}°` : ''}
          </p>
          <p className="text-[10px] text-emerald-200/75 truncate max-w-[250px]">
            {locationLabel} ({lat.toFixed(5)}, {lng.toFixed(5)})
          </p>
        </div>
      </div>

      <p className="text-[11.5px] text-[var(--ink-muted)] leading-relaxed px-1">
        Garis emas di peta menggunakan titik awal presisi <strong>{bearingExact.toFixed(2)}&deg;</strong> (identik dengan penanda kiblat di kompas) dan jalur <em>great-circle</em> geodesik menuju Ka&apos;bah. Saat sensor kompas aktif, sorot biru muda pada pin menunjukkan arah hadap HP Anda secara langsung.
      </p>
    </div>
  );
}
