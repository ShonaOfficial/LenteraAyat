import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, Layers, Maximize2, Navigation } from 'lucide-react';

export const KAABA_LAT = 21.422487;
export const KAABA_LNG = 39.826206;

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

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function toDeg(rad: number): number {
  return (rad * 180) / Math.PI;
}

/**
 * Computes great-circle (shortest geodesic) points between two coordinates
 * so the Qibla line is accurate on Mercator map projections.
 */
function buildGeodesicPoints(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
  segments = 72
): Array<[number, number]> {
  const phi1 = toRad(lat1);
  const lam1 = toRad(lng1);
  const phi2 = toRad(lat2);
  const lam2 = toRad(lng2);

  const sinDPhi = Math.sin((phi2 - phi1) / 2);
  const sinDLam = Math.sin((lam2 - lam1) / 2);
  const a =
    sinDPhi * sinDPhi + Math.cos(phi1) * Math.cos(phi2) * sinDLam * sinDLam;
  const delta = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  if (delta < 1e-6) return [[lat1, lng1], [lat2, lng2]];

  const sinDelta = Math.sin(delta);
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= segments; i++) {
    const f = i / segments;
    const A = Math.sin((1 - f) * delta) / sinDelta;
    const B = Math.sin(f * delta) / sinDelta;
    const x =
      A * Math.cos(phi1) * Math.cos(lam1) + B * Math.cos(phi2) * Math.cos(lam2);
    const y =
      A * Math.cos(phi1) * Math.sin(lam1) + B * Math.cos(phi2) * Math.sin(lam2);
    const z = A * Math.sin(phi1) + B * Math.sin(phi2);
    const lat = toDeg(Math.atan2(z, Math.sqrt(x * x + y * y)));
    const lng = toDeg(Math.atan2(y, x));
    pts.push([lat, lng]);
  }
  return pts;
}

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

function createUserIcon(bearingDeg: number): L.DivIcon {
  return L.divIcon({
    className: '',
    iconSize: [44, 44],
    iconAnchor: [22, 22],
    popupAnchor: [0, -20],
    html: `<div style="position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center;">
      <div style="position:absolute;inset:0;transform:rotate(${bearingDeg}deg);display:flex;align-items:flex-start;justify-content:center;pointer-events:none;">
        <div style="width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-bottom:13px solid #f3ca6b;margin-top:-4px;filter:drop-shadow(0 1px 3px rgba(0,0,0,0.55));"></div>
      </div>
      <div style="width:18px;height:18px;border-radius:9999px;background:#14b8a6;border:3px solid #ffffff;box-shadow:0 0 0 4px rgba(20,184,166,0.35),0 4px 10px rgba(0,0,0,0.45);"></div>
    </div>`,
  });
}

interface QiblaMapTabProps {
  lat: number;
  lng: number;
  locationLabel: string;
  bearing: number;
  distanceKm: number;
  gpsLoading: boolean;
  onRequestGps: () => void;
  onPickLocation: (lat: number, lng: number) => void;
}

export function QiblaMapTab({
  lat,
  lng,
  locationLabel,
  bearing,
  distanceKm,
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
    () => buildGeodesicPoints(lat, lng, KAABA_LAT, KAABA_LNG, 72),
    [lat, lng]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [lat, lng],
      zoom: 17,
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
        `<strong>Ka'bah Al-Musyarrafah</strong><br/>Makkah al-Mukarramah<br/>${KAABA_LAT.toFixed(4)}° LU, ${KAABA_LNG.toFixed(4)}° BT`
      );

    // Geodesic Qibla line (glow + crisp dashed gold core)
    const glow = L.polyline(geodesicPoints, {
      color: '#14b8a6',
      weight: 6,
      opacity: 0.45,
    }).addTo(map);
    const core = L.polyline(geodesicPoints, {
      color: '#f3ca6b',
      weight: 3,
      opacity: 0.96,
      dashArray: '8 6',
    }).addTo(map);
    lineGlowRef.current = glow;
    lineCoreRef.current = core;

    // Draggable User Marker with Qibla direction chevron
    const userMarker = L.marker([lat, lng], {
      icon: createUserIcon(bearing),
      draggable: true,
    }).addTo(map);
    userMarker.bindPopup(
      `<strong>${locationLabel}</strong><br/>Arah Kiblat: ${bearing}°<br/>Jarak: ${distanceKm.toLocaleString('id-ID')} km`
    );
    userMarker.on('dragend', () => {
      const pos = userMarker.getLatLng();
      pickCbRef.current(pos.lat, pos.lng);
    });
    userMarkerRef.current = userMarker;

    // Click anywhere on map to move pin
    map.on('click', (e: L.LeafletMouseEvent) => {
      pickCbRef.current(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;

    // Ensure proper tile layout inside animated tab container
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
    // Intentionally initialize map once on mount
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

  // Update user marker & geodesic line when coordinates or bearing change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (userMarkerRef.current) {
      userMarkerRef.current.setLatLng([lat, lng]);
      userMarkerRef.current.setIcon(createUserIcon(bearing));
      userMarkerRef.current.setPopupContent(
        `<strong>${locationLabel}</strong><br/>Arah Kiblat: ${bearing}°<br/>Jarak: ${distanceKm.toLocaleString('id-ID')} km`
      );
    }
    if (lineGlowRef.current) lineGlowRef.current.setLatLngs(geodesicPoints);
    if (lineCoreRef.current) lineCoreRef.current.setLatLngs(geodesicPoints);
  }, [lat, lng, bearing, distanceKm, locationLabel, geodesicPoints]);

  const focusUser = () => {
    mapRef.current?.setView([lat, lng], 18, { animate: true });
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

        {/* Floating bearing summary chip */}
        <div className="pointer-events-none absolute bottom-3 left-3 z-[400] rounded-2xl bg-[#06211f]/90 border border-goldAccent/45 px-3.5 py-2 text-white backdrop-blur-md shadow-lg">
          <div className="flex items-center gap-2.5 text-xs">
            <span className="font-extrabold text-goldLight text-sm tabular-nums">
              {bearing}&deg;
            </span>
            <span className="w-px h-3.5 bg-white/20" />
            <span className="font-semibold text-emerald-100 tabular-nums">
              {distanceKm.toLocaleString('id-ID')} km ke Makkah
            </span>
          </div>
          <p className="text-[10.5px] text-emerald-200/80 mt-0.5 truncate max-w-[230px]">
            {locationLabel} ({lat.toFixed(4)}, {lng.toFixed(4)})
          </p>
        </div>
      </div>

      <p className="text-[11.5px] text-[var(--ink-muted)] leading-relaxed px-1">
        Tip: Gunakan mode <strong>Satelit</strong> dan zoom dekat ke lokasi Anda, lalu{' '}
        <strong>ketuk peta atau geser pin biru</strong> tepat ke atap rumah atau masjid untuk melihat garis lurus arah kiblat (jalur <em>great-circle</em> geodesik menuju Ka&apos;bah) secara sangat akurat.
      </p>
    </div>
  );
}
