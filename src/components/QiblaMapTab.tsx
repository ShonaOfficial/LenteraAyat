import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Compass,
  Crosshair,
  Layers,
  Maximize2,
  Minus,
  Navigation,
  Plus,
  Smartphone,
} from 'lucide-react';
import {
  buildExactQiblaGeodesic,
  formatCardinalDirection,
  formatDms,
  KAABA_LAT,
  KAABA_LNG,
  normalizeDeg,
  signedAngleDelta,
} from '../utils/qibla';

type TileStyle = 'osm' | 'satellite';

const TILE_LAYERS: Record<
  TileStyle,
  { label: string; url: string; attribution: string; maxZoom: number }
> = {
  osm: {
    label: 'Peta',
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '© OpenStreetMap',
    maxZoom: 19,
  },
  satellite: {
    label: 'Satelit',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: '© Esri',
    maxZoom: 19,
  },
};

function createKaabaIcon(): L.DivIcon {
  return L.divIcon({
    className: '',
    iconSize: [38, 38],
    iconAnchor: [19, 19],
    popupAnchor: [0, -18],
    html: `<div style="width:38px;height:38px;border-radius:12px;background:#0b3228;border:2.5px solid #f3ca6b;box-shadow:0 4px 16px rgba(0,0,0,0.45),0 0 12px rgba(243,202,107,0.45);display:flex;align-items:center;justify-content:center;transform:rotate(var(--la-map-counter-rot, 0deg));will-change:transform;">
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

/**
 * Patches a Leaflet Draggable instance so single-finger/mouse panning stays 1:1 with
 * screen direction even when the parent Leaflet container is rotated by CSS `rotate(-bearing)`.
 */
function patchDraggableForRotation(
  draggable: unknown,
  getBearingDeg: () => number
): void {
  const drg = draggable as {
    _enabled?: boolean;
    _moved?: boolean;
    _moving?: boolean;
    _startPoint?: L.Point;
    _startPos?: L.Point;
    _newPos?: L.Point;
    _lastTarget?: EventTarget | null;
    _lastEvent?: Event;
    options?: { clickTolerance?: number };
    fire?: (type: string, data?: unknown) => void;
    _updatePosition?: () => void;
    _onMove?: (e: MouseEvent | TouchEvent) => void;
  } | null;

  if (!drg || typeof drg._onMove !== 'function') return;

  drg._onMove = function patchedOnMove(e: MouseEvent | TouchEvent) {
    if (!this._enabled) return;
    if ('touches' in e && e.touches && e.touches.length > 1) {
      this._moved = true;
      return;
    }

    const first =
      'touches' in e && e.touches && e.touches.length === 1
        ? e.touches[0]
        : (e as MouseEvent);
    if (!this._startPoint || !this._startPos) return;

    const dx = first.clientX - this._startPoint.x;
    const dy = first.clientY - this._startPoint.y;
    if (!dx && !dy) return;
    const tolerance = this.options?.clickTolerance ?? 3;
    if (Math.abs(dx) + Math.abs(dy) < tolerance) return;

    // Unrotate screen drag delta back into the rotated map's local coordinate axes
    const rad = (getBearingDeg() * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const localDx = dx * cos - dy * sin;
    const localDy = dx * sin + dy * cos;

    L.DomEvent.preventDefault(e);

    if (!this._moved) {
      this.fire?.('dragstart');
      this._moved = true;
      L.DomUtil.addClass(document.body, 'leaflet-dragging');
      this._lastTarget = e.target;
      if (this._lastTarget instanceof HTMLElement) {
        L.DomUtil.addClass(this._lastTarget, 'leaflet-drag-target');
      }
    }

    this._newPos = this._startPos.add(L.point(localDx, localDy));
    this._moving = true;
    this._lastEvent = e;
    this._updatePosition?.();
  };
}

function getTouchMetrics(touches: TouchList, rect: DOMRect) {
  const t0 = touches[0];
  const t1 = touches[1];
  const dx = t1.clientX - t0.clientX;
  const dy = t1.clientY - t0.clientY;
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  return {
    dist: Math.max(12, Math.hypot(dx, dy)),
    angle: (Math.atan2(dy, dx) * 180) / Math.PI,
    midX: (t0.clientX + t1.clientX) / 2 - cx,
    midY: (t0.clientY + t1.clientY) / 2 - cy,
  };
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
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const rotWrapperRef = useRef<HTMLDivElement | null>(null);
  const compassSvgRef = useRef<SVGSVGElement | null>(null);
  const bearingLabelRef = useRef<HTMLSpanElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const lineGlowRef = useRef<L.Polyline | null>(null);
  const lineCoreRef = useRef<L.Polyline | null>(null);
  const pickCbRef = useRef(onPickLocation);
  pickCbRef.current = onPickLocation;

  const [tileStyle, setTileStyle] = useState<TileStyle>('satellite');
  const [mapBearing, setMapBearing] = useState<number>(0);
  const [followHeading, setFollowHeading] = useState<boolean>(false);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({
    w: 720,
    h: 440,
  });

  const bearingRef = useRef<number>(0);
  const followHeadingRef = useRef<boolean>(false);
  bearingRef.current = mapBearing;
  followHeadingRef.current = followHeading;

  const geodesicPoints = useMemo(
    () => buildExactQiblaGeodesic(lat, lng, 72),
    [lat, lng]
  );

  // Diagonal square size ensures zero empty corner gaps at ANY rotation angle (0..360°)
  const rotatedSize = useMemo(
    () => Math.ceil(Math.hypot(viewportSize.w, viewportSize.h)) + 24,
    [viewportSize.w, viewportSize.h]
  );

  // Helper: push live visual transform directly to DOM at 60fps without React re-render
  const applyVisualTransform = useCallback(
    (bearingDeg: number, tx = 0, ty = 0, scale = 1, animate = false) => {
      const wrap = rotWrapperRef.current;
      if (wrap) {
        wrap.style.transition = animate ? 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)' : 'none';
        wrap.style.transform = `translate3d(calc(-50% + ${tx.toFixed(2)}px), calc(-50% + ${ty.toFixed(2)}px), 0) rotate(${(-bearingDeg).toFixed(2)}deg) scale(${scale.toFixed(4)})`;
        wrap.style.setProperty('--la-map-counter-rot', `${bearingDeg.toFixed(2)}deg`);
      }
      if (compassSvgRef.current) {
        compassSvgRef.current.style.transition = animate
          ? 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)'
          : 'none';
        compassSvgRef.current.style.transform = `rotate(${(-bearingDeg).toFixed(1)}deg)`;
      }
      if (bearingLabelRef.current) {
        bearingLabelRef.current.textContent = `${Math.round(normalizeDeg(bearingDeg))}° ${formatCardinalDirection(bearingDeg)}`;
      }
    },
    []
  );

  // Keep viewport diagonal size updated responsively
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const update = () => {
      setViewportSize({
        w: vp.clientWidth || 720,
        h: vp.clientHeight || 440,
      });
    };
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(vp);
    return () => ro.disconnect();
  }, []);

  // Re-invalidate Leaflet whenever the square diagonal size changes
  useEffect(() => {
    const timer = window.setTimeout(() => {
      mapRef.current?.invalidateSize({ animate: false });
    }, 60);
    return () => window.clearTimeout(timer);
  }, [rotatedSize]);

  // Smoothly auto-rotate map when "Ikuti HP" is enabled
  useEffect(() => {
    if (!followHeading || liveHeading === null) return;
    const next = normalizeDeg(
      bearingRef.current + signedAngleDelta(bearingRef.current, liveHeading) * 0.35
    );
    bearingRef.current = next;
    applyVisualTransform(next, 0, 0, 1, false);
    if (Math.abs(signedAngleDelta(mapBearing, next)) > 0.8) {
      setMapBearing(next);
    }
  }, [followHeading, liveHeading, mapBearing, applyVisualTransform]);

  // Keep DOM transform synced when bearing state updates programmatically
  useEffect(() => {
    applyVisualTransform(mapBearing, 0, 0, 1, false);
  }, [mapBearing, applyVisualTransform]);

  // Initialize Leaflet map once
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [lat, lng],
      zoom: 18,
      minZoom: 2,
      maxZoom: 19,
      zoomSnap: 0, // Fractional zoom for seamless pinch-to-zoom commit with zero jump
      zoomDelta: 0.5,
      touchZoom: false, // Handled by our unified 2-finger pinch + twist + pan gesture engine
      zoomControl: false, // Crisp non-rotating zoom buttons rendered on outer viewport
      attributionControl: false, // Crisp non-rotating attribution rendered on outer viewport
    });

    // Fix click/hover coordinate mapping for rotated CSS container
    map.mouseEventToContainerPoint = function patchedMouseToContainerPoint(
      e: MouseEvent
    ): L.Point {
      const vp = viewportRef.current;
      if (!vp) {
        return L.Map.prototype.mouseEventToContainerPoint.call(this, e);
      }
      const rect = vp.getBoundingClientRect();
      const size = this.getSize();
      const vx = e.clientX - (rect.left + rect.width / 2);
      const vy = e.clientY - (rect.top + rect.height / 2);
      const rad = (bearingRef.current * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const ux = vx * cos - vy * sin;
      const uy = vx * sin + vy * cos;
      return L.point(size.x / 2 + ux, size.y / 2 + uy);
    };

    // Patch map panning draggable so single-finger/mouse drag follows screen direction 1:1
    const draggingAny = map.dragging as unknown as { _draggable?: unknown };
    patchDraggableForRotation(draggingAny?._draggable, () => bearingRef.current);

    const initialLayer = TILE_LAYERS[tileStyle];
    tileRef.current = L.tileLayer(initialLayer.url, {
      attribution: initialLayer.attribution,
      maxZoom: initialLayer.maxZoom,
    }).addTo(map);

    // Ka'bah Marker (stays upright via --la-map-counter-rot)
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
    const markerDragAny = userMarker.dragging as unknown as { _draggable?: unknown };
    patchDraggableForRotation(markerDragAny?._draggable, () => bearingRef.current);

    userMarker.bindPopup(
      `<strong>${locationLabel}</strong><br/>Arah Kiblat: ${bearingExact.toFixed(2)}° (${formatDms(bearingExact)})<br/>Jarak: ${distanceKm.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km`
    );
    userMarker.on('dragend', () => {
      const pos = userMarker.getLatLng();
      pickCbRef.current(pos.lat, pos.lng);
    });
    userMarkerRef.current = userMarker;

    // Counter-rotate open popups so popup text stays upright regardless of map rotation
    map.on('popupopen', (evt) => {
      const elPopup = evt.popup.getElement();
      const wrapper = elPopup?.querySelector('.leaflet-popup-content-wrapper') as
        | HTMLElement
        | null;
      if (wrapper) {
        wrapper.style.transform = 'rotate(var(--la-map-counter-rot, 0deg))';
        wrapper.style.transformOrigin = 'center bottom';
      }
    });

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

  // Unified 60fps two-finger pinch-zoom + twist-rotate + pan engine (plus mouse right/Shift/Alt-drag rotate)
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;

    let gestureActive = false;
    let startDist = 1;
    let prevAngle = 0;
    let accumAngle = 0;
    let startMidX = 0;
    let startMidY = 0;
    let startBearing = 0;
    let startZoom = 18;
    let curBearing = 0;
    let curTx = 0;
    let curTy = 0;
    let curScale = 1;

    let mouseRotating = false;
    let prevMouseAngle = 0;

    const commitPinchGesture = () => {
      if (!gestureActive) return;
      gestureActive = false;

      const map = mapRef.current;
      if (map) {
        const minZ = map.getMinZoom();
        const maxZ = map.getMaxZoom();
        const targetZoom = Math.max(minZ, Math.min(maxZ, startZoom + Math.log2(curScale)));

        // Compute exact map lat/lng now lying at the viewport center
        const invScale = 1 / Math.max(0.01, curScale);
        const dRad = (-accumAngle * Math.PI) / 180;
        const p0x = (-curTx * Math.cos(dRad) + curTy * Math.sin(dRad)) * invScale;
        const p0y = (-curTx * Math.sin(dRad) - curTy * Math.cos(dRad)) * invScale;

        const b0Rad = (startBearing * Math.PI) / 180;
        const ux = p0x * Math.cos(b0Rad) - p0y * Math.sin(b0Rad);
        const uy = p0x * Math.sin(b0Rad) + p0y * Math.cos(b0Rad);

        const size = map.getSize();
        const newCenter = map.containerPointToLatLng(L.point(size.x / 2 + ux, size.y / 2 + uy));

        bearingRef.current = curBearing;
        map.setView(newCenter, targetZoom, { animate: false });
        map.dragging.enable();
      }

      applyVisualTransform(curBearing, 0, 0, 1, false);
      setMapBearing(curBearing);
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        e.preventDefault();
        const map = mapRef.current;
        if (!map) return;

        const rect = vp.getBoundingClientRect();
        const m = getTouchMetrics(e.touches, rect);
        gestureActive = true;
        startDist = m.dist;
        prevAngle = m.angle;
        accumAngle = 0;
        startMidX = m.midX;
        startMidY = m.midY;
        startBearing = bearingRef.current;
        curBearing = startBearing;
        startZoom = map.getZoom();
        curTx = 0;
        curTy = 0;
        curScale = 1;

        if (followHeadingRef.current) setFollowHeading(false);
        const dragInternal = (map.dragging as unknown as {
          _draggable?: { finishDrag?: (noInertia?: boolean) => void };
        })?._draggable;
        dragInternal?.finishDrag?.(true);
        map.dragging.disable();
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!gestureActive || e.touches.length !== 2) return;
      e.preventDefault();

      const map = mapRef.current;
      const rect = vp.getBoundingClientRect();
      const m = getTouchMetrics(e.touches, rect);

      const dAngle = signedAngleDelta(prevAngle, m.angle);
      prevAngle = m.angle;
      accumAngle += dAngle;

      let scale = m.dist / startDist;
      if (map) {
        const minScale = Math.pow(2, map.getMinZoom() - startZoom);
        const maxScale = Math.pow(2, map.getMaxZoom() - startZoom);
        scale = Math.max(Math.max(0.45, minScale), Math.min(Math.min(3.5, maxScale), scale));
      }

      // Keep the exact map point that began between both fingers pinned under their live midpoint
      const rad = (accumAngle * Math.PI) / 180;
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const rx = startMidX * cos - startMidY * sin;
      const ry = startMidX * sin + startMidY * cos;

      curTx = m.midX - scale * rx;
      curTy = m.midY - scale * ry;
      curScale = scale;
      curBearing = normalizeDeg(startBearing - accumAngle);
      bearingRef.current = curBearing;

      applyVisualTransform(curBearing, curTx, curTy, curScale, false);
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (gestureActive && e.touches.length < 2) {
        commitPinchGesture();
      }
    };

    // Desktop convenience: right-click or Shift/Alt + drag to rotate directly
    const getPointerAngle = (clientX: number, clientY: number) => {
      const rect = vp.getBoundingClientRect();
      return (
        (Math.atan2(
          clientY - (rect.top + rect.height / 2),
          clientX - (rect.left + rect.width / 2)
        ) *
          180) /
        Math.PI
      );
    };

    const onMouseDown = (e: MouseEvent) => {
      if (e.button === 2 || (e.button === 0 && (e.altKey || e.shiftKey))) {
        e.preventDefault();
        e.stopPropagation();
        mouseRotating = true;
        prevMouseAngle = getPointerAngle(e.clientX, e.clientY);
        if (followHeadingRef.current) setFollowHeading(false);
        mapRef.current?.dragging.disable();
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      if (!mouseRotating) return;
      const angle = getPointerAngle(e.clientX, e.clientY);
      const delta = signedAngleDelta(prevMouseAngle, angle);
      prevMouseAngle = angle;
      const next = normalizeDeg(bearingRef.current - delta);
      bearingRef.current = next;
      applyVisualTransform(next, 0, 0, 1, false);
    };

    const onMouseUp = () => {
      if (!mouseRotating) return;
      mouseRotating = false;
      mapRef.current?.dragging.enable();
      setMapBearing(bearingRef.current);
    };

    const onContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    vp.addEventListener('touchstart', onTouchStart, { passive: false, capture: true });
    vp.addEventListener('touchmove', onTouchMove, { passive: false, capture: true });
    vp.addEventListener('touchend', onTouchEnd, { capture: true });
    vp.addEventListener('touchcancel', onTouchEnd, { capture: true });
    vp.addEventListener('mousedown', onMouseDown, true);
    vp.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    return () => {
      vp.removeEventListener('touchstart', onTouchStart, { capture: true });
      vp.removeEventListener('touchmove', onTouchMove, { capture: true });
      vp.removeEventListener('touchend', onTouchEnd, { capture: true });
      vp.removeEventListener('touchcancel', onTouchEnd, { capture: true });
      vp.removeEventListener('mousedown', onMouseDown, true);
      vp.removeEventListener('contextmenu', onContextMenu);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [applyVisualTransform]);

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

  const animateToBearing = useCallback(
    (nextDeg: number) => {
      setFollowHeading(false);
      const target = normalizeDeg(nextDeg);
      bearingRef.current = target;
      applyVisualTransform(target, 0, 0, 1, true);
      setMapBearing(target);
    },
    [applyVisualTransform]
  );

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
    mapRef.current?.fitBounds(bounds, { padding: [56, 56], animate: true });
  };

  const isRotated = Math.abs(signedAngleDelta(0, mapBearing)) > 0.5;
  const bearingCardinal = formatCardinalDirection(mapBearing);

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

      {/* Interactive Pinch-Zoom & Twist-Rotate Leaflet Map Viewport */}
      <div
        ref={viewportRef}
        className="relative w-full h-[390px] sm:h-[460px] rounded-3xl overflow-hidden border border-[var(--border-strong)] shadow-xl bg-[#07241f] touch-none select-none"
      >
        {/* Oversized square wrapper transformed directly at 60fps during pinch & twist */}
        <div
          ref={rotWrapperRef}
          className="absolute left-1/2 top-1/2 will-change-transform origin-center"
          style={{
            width: `${rotatedSize}px`,
            height: `${rotatedSize}px`,
            transform: `translate3d(-50%, -50%, 0) rotate(${(-mapBearing).toFixed(2)}deg) scale(1)`,
            ['--la-map-counter-rot' as string]: `${mapBearing.toFixed(2)}deg`,
          }}
        >
          <div
            ref={containerRef}
            className="w-full h-full z-0"
            aria-label="Peta interaktif arah kiblat yang dapat dicubit dan diputar"
          />
        </div>

        {/* Non-rotating Zoom Controls (top-left) */}
        <div className="absolute top-3 left-3 z-[400] flex flex-col rounded-2xl overflow-hidden border border-white/15 bg-[#06211f]/88 text-white backdrop-blur-md shadow-lg">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            aria-label="Perbesar peta"
            className="w-9 h-9 flex items-center justify-center hover:bg-teal-500/30 border-b border-white/10 cursor-pointer transition"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            aria-label="Perkecil peta"
            className="w-9 h-9 flex items-center justify-center hover:bg-teal-500/30 cursor-pointer transition"
          >
            <Minus className="w-4 h-4" />
          </button>
        </div>

        {/* Interactive Rotating Compass Rose & Quick Actions (top-right) */}
        <div className="absolute top-3 right-3 z-[400] flex flex-col items-end gap-1.5">
          <button
            type="button"
            onClick={() => animateToBearing(0)}
            title="Ketuk untuk mereset Utara ke atas (0°)"
            aria-label="Reset rotasi peta ke Utara"
            className={`w-11 h-11 rounded-full bg-[#06211f]/90 border backdrop-blur-md shadow-lg flex items-center justify-center cursor-pointer transition ${
              isRotated
                ? 'border-[#f3ca6b] shadow-[0_0_16px_rgba(243,202,107,0.35)]'
                : 'border-white/20 hover:border-[#f3ca6b]/60'
            }`}
          >
            <svg
              ref={compassSvgRef}
              viewBox="0 0 40 40"
              className="w-8 h-8"
              style={{ transform: `rotate(${(-mapBearing).toFixed(1)}deg)` }}
            >
              <circle
                cx="20"
                cy="20"
                r="18"
                fill="none"
                stroke="rgba(243,202,107,0.35)"
                strokeWidth="1.2"
              />
              <polygon points="20,5 15.5,20 24.5,20" fill="#ef4444" />
              <polygon points="20,35 15.5,20 24.5,20" fill="#e2e8f0" />
              <circle cx="20" cy="20" r="2.2" fill="#06211f" stroke="#f3ca6b" strokeWidth="1.2" />
              <text
                x="20"
                y="13"
                textAnchor="middle"
                fontSize="5.5"
                fontWeight="800"
                fill="#fff"
              >
                U
              </text>
            </svg>
          </button>

          <span
            ref={bearingLabelRef}
            className="pointer-events-none rounded-full bg-[#06211f]/85 border border-white/15 px-2 py-0.5 text-[10px] font-bold text-emerald-100 tabular-nums backdrop-blur-md"
          >
            {Math.round(mapBearing)}&deg; {bearingCardinal}
          </span>

          <button
            type="button"
            onClick={() => animateToBearing(bearingExact)}
            title="Putar peta agar garis kiblat menghadap lurus ke atas"
            className="inline-flex items-center gap-1 rounded-full bg-[#06211f]/88 hover:bg-[#0d4638] border border-amber-400/45 px-2.5 py-1 text-[10px] font-bold text-[#f5d76e] backdrop-blur-md shadow-md cursor-pointer transition"
          >
            <Compass className="w-3 h-3" />
            Kiblat
          </button>

          {liveHeading !== null && (
            <button
              type="button"
              onClick={() => setFollowHeading((prev) => !prev)}
              title="Putar peta otomatis mengikuti arah hadap HP"
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold backdrop-blur-md shadow-md cursor-pointer transition ${
                followHeading
                  ? 'bg-teal-600 border-teal-300 text-white'
                  : 'bg-[#06211f]/88 border-white/20 text-emerald-100 hover:border-teal-400/60'
              }`}
            >
              <Smartphone className="w-3 h-3" />
              Ikuti HP
            </button>
          )}
        </div>

        {/* Floating precision bearing summary chip (bottom-left) */}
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
          <p className="text-[10px] text-emerald-200/75 truncate max-w-[230px]">
            {locationLabel} ({lat.toFixed(5)}, {lng.toFixed(5)})
          </p>
        </div>

        {/* Non-rotating Tile Attribution */}
        <div className="pointer-events-none absolute bottom-1.5 right-2.5 z-[400] rounded-full bg-[#06211f]/75 px-2 py-0.5 text-[9px] text-emerald-100/75 backdrop-blur-sm">
          {TILE_LAYERS[tileStyle].attribution}
        </div>
      </div>

      <p className="text-[11.5px] text-[var(--ink-muted)] leading-relaxed px-1">
        <strong>Cubit &amp; putar langsung dengan 2 jari</strong> di peta untuk memperbesar/memperkecil dan memutar sudut secara bebas (di komputer: scroll untuk zoom, <strong>klik kanan / Shift + seret</strong> untuk memutar). Ketuk ikon kompas di pojok kanan atas untuk mereset Utara ke atas.
      </p>
    </div>
  );
}
