"use client";

import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type WheelEvent } from "react";
import { COUNTIES } from "@/features/marketing/counties";
import {
  computeSetbackRing,
  hasSelfIntersection,
  metresPerPixel,
  polygonAreaM2,
  projectToWorld,
  unprojectFromWorld,
  wouldSelfIntersect,
  type LngLat,
  type SiteSurface,
} from "../geo";

/**
 * Dependency-free slippy map for outlining a roof or ground area. Tiles are
 * plain images in Web Mercator; the outline is an SVG overlay in screen
 * space. Click to add vertices, drag a vertex to move it, drag the map to
 * pan, scroll or use the buttons to zoom. Keyboard: arrows pan, + and -
 * zoom, Enter drops a vertex at the crosshair.
 */

const TILE = 256;
const MIN_ZOOM = 3;
const MAX_ZOOM = 19;

export const BASEMAPS = {
  satellite: {
    label: "Satellite",
    url: (z: number, x: number, y: number) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`,
    attribution: "Imagery: Esri, Maxar, Earthstar Geographics",
  },
  streets: {
    label: "Streets",
    url: (z: number, x: number, y: number) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
    attribution: "© OpenStreetMap contributors",
  },
} as const;

export const KENYA_PLACES: ReadonlyArray<{ label: string; center: LngLat }> = [
  ...COUNTIES.map(c => ({
    label: c.town === c.name ? `${c.name} town` : `${c.town} (${c.name})`,
    center: [c.lng, c.lat] as LngLat,
  })),
  { label: "Naivasha (Nakuru)", center: [36.43, -0.72] },
  { label: "Thika (Kiambu)", center: [37.07, -1.04] },
  { label: "Nanyuki (Laikipia)", center: [37.07, 0.01] },
  { label: "Malindi (Kilifi)", center: [40.12, -3.22] },
];

export const TOP_HUBS = [
  { label: "Nairobi", center: [36.8219, -1.2921] as LngLat },
  { label: "Mombasa", center: [39.6682, -4.0435] as LngLat },
  { label: "Kisumu", center: [34.7617, -0.0917] as LngLat },
  { label: "Nakuru", center: [36.08, -0.3031] as LngLat },
  { label: "Eldoret", center: [35.2698, 0.5143] as LngLat },
];

interface Props {
  ring: LngLat[];
  onRingChange: (ring: LngLat[]) => void;
  center: LngLat;
  zoom: number;
  onViewChange: (center: LngLat, zoom: number) => void;
  surface?: SiteSurface;
}

type Drag =
  | { kind: "pan"; startX: number; startY: number; originX: number; originY: number; moved: boolean; pointerId: number }
  | { kind: "vertex"; index: number; pointerId: number };

export function SiteMap({ ring, onRingChange, center, zoom, onViewChange, surface = "rooftop" }: Props) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 800, height: 480 });
  const [basemap, setBasemap] = useState<keyof typeof BASEMAPS>("satellite");
  const [drawing, setDrawing] = useState(true);
  const [warning, setWarning] = useState<string | null>(null);
  const drag = useRef<Drag | null>(null);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const centerWorld = projectToWorld(center, zoom);
  const originX = centerWorld.x - size.width / 2;
  const originY = centerWorld.y - size.height / 2;
  const toScreen = useCallback((point: LngLat) => {
    const world = projectToWorld(point, zoom);
    return { x: world.x - originX, y: world.y - originY };
  }, [zoom, originX, originY]);
  const toLngLat = useCallback((x: number, y: number) => unprojectFromWorld(originX + x, originY + y, zoom), [originX, originY, zoom]);

  const setZoom = (next: number, anchor?: { x: number; y: number }) => {
    const target = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
    if (target === zoom) return;
    if (!anchor) return onViewChange(center, target);
    // Keep the point under the cursor fixed while zooming.
    const anchorLngLat = toLngLat(anchor.x, anchor.y);
    const anchorWorld = projectToWorld(anchorLngLat, target);
    onViewChange(unprojectFromWorld(anchorWorld.x - anchor.x + size.width / 2, anchorWorld.y - anchor.y + size.height / 2, target), target);
  };

  const localPoint = (event: { clientX: number; clientY: number }) => {
    const rect = frameRef.current!.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const target = event.target as Element;
    const vertex = target.closest("[data-vertex]");
    frameRef.current?.setPointerCapture(event.pointerId);
    if (vertex) {
      drag.current = { kind: "vertex", index: Number(vertex.getAttribute("data-vertex")), pointerId: event.pointerId };
      return;
    }
    drag.current = { kind: "pan", startX: event.clientX, startY: event.clientY, originX: centerWorld.x, originY: centerWorld.y, moved: false, pointerId: event.pointerId };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (current.kind === "vertex") {
      const point = localPoint(event);
      const updated = ring.map((vertex, index) => index === current.index ? toLngLat(point.x, point.y) : vertex);
      if (hasSelfIntersection(updated)) {
        setWarning("Boundary lines cross each other. Adjust the corner.");
      } else {
        setWarning(null);
      }
      onRingChange(updated);
      return;
    }
    const dx = event.clientX - current.startX;
    const dy = event.clientY - current.startY;
    if (!current.moved && Math.hypot(dx, dy) < 4) return;
    current.moved = true;
    onViewChange(unprojectFromWorld(current.originX - dx, current.originY - dy, zoom), zoom);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    drag.current = null;
    if (!current || current.pointerId !== event.pointerId) return;
    if (current.kind === "pan" && !current.moved && drawing) {
      const point = localPoint(event);
      const nextPoint = toLngLat(point.x, point.y);
      if (wouldSelfIntersect(ring, nextPoint)) {
        setWarning("Edges cannot cross each other. Click to place a non-crossing corner.");
        return;
      }
      setWarning(null);
      onRingChange([...ring, nextPoint]);
    }
  };

  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (Math.abs(event.deltaY) < 4) return;
    setZoom(zoom + (event.deltaY < 0 ? 1 : -1), localPoint(event));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = 80;
    const pan = (dx: number, dy: number) => onViewChange(unprojectFromWorld(centerWorld.x + dx, centerWorld.y + dy, zoom), zoom);
    const actions: Record<string, () => void> = {
      ArrowLeft: () => pan(-step, 0),
      ArrowRight: () => pan(step, 0),
      ArrowUp: () => pan(0, -step),
      ArrowDown: () => pan(0, step),
      "+": () => setZoom(zoom + 1),
      "=": () => setZoom(zoom + 1),
      "-": () => setZoom(zoom - 1),
      Enter: () => {
        if (!drawing) return;
        if (wouldSelfIntersect(ring, center)) {
          setWarning("Edges cannot cross each other at the crosshair.");
          return;
        }
        setWarning(null);
        onRingChange([...ring, center]);
      },
      Backspace: () => onRingChange(ring.slice(0, -1)),
    };
    const action = actions[event.key];
    if (action) { event.preventDefault(); action(); }
  };

  // Tiles covering the viewport.
  const tiles: Array<{ key: string; src: string; left: number; top: number }> = [];
  const count = 2 ** zoom;
  const firstX = Math.floor(originX / TILE), lastX = Math.floor((originX + size.width) / TILE);
  const firstY = Math.max(0, Math.floor(originY / TILE)), lastY = Math.min(count - 1, Math.floor((originY + size.height) / TILE));
  for (let tx = firstX; tx <= lastX; tx++) {
    for (let ty = firstY; ty <= lastY; ty++) {
      const wrapped = ((tx % count) + count) % count;
      tiles.push({ key: `${zoom}/${tx}/${ty}`, src: BASEMAPS[basemap].url(zoom, wrapped, ty), left: tx * TILE - originX, top: ty * TILE - originY });
    }
  }

  const screen = ring.map(toScreen);
  const path = screen.map(point => `${point.x},${point.y}`).join(" ");
  const area = polygonAreaM2(ring);
  const isIntersecting = hasSelfIntersection(ring);
  const setbackRing = computeSetbackRing(ring, surface);
  const setbackScreen = setbackRing.map(toScreen);
  const setbackPath = setbackScreen.map(point => `${point.x},${point.y}`).join(" ");
  // Scale bar: the largest round distance that fits in 120 px.
  const mpp = metresPerPixel(center[1], zoom);
  const scaleM = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000].reverse().find(m => m / mpp <= 120) ?? 1;

  return (
    <div className="studio-map">
      <div className="studio-map-toolbar" role="toolbar" aria-label="Map tools">
        <PlaceSearch onJump={(point, targetZoom) => onViewChange(point, targetZoom)} />
        <div className="studio-segmented studio-map-quickhubs" role="group" aria-label="Quick jump hubs">
          {TOP_HUBS.map(hub => (
            <button key={hub.label} type="button" onClick={() => onViewChange(hub.center, 16)}>{hub.label}</button>
          ))}
        </div>
        <div className="studio-segmented" role="group" aria-label="Basemap">
          {(Object.keys(BASEMAPS) as Array<keyof typeof BASEMAPS>).map(key => (
            <button key={key} type="button" aria-pressed={basemap === key} onClick={() => setBasemap(key)}>{BASEMAPS[key].label}</button>
          ))}
        </div>
        <div className="studio-segmented" role="group" aria-label="Outline">
          <button type="button" aria-pressed={drawing} onClick={() => setDrawing(value => !value)}>{drawing ? "Drawing on" : "Drawing off"}</button>
          <button type="button" onClick={() => onRingChange(ring.slice(0, -1))} disabled={ring.length === 0}>Undo point</button>
          <button type="button" onClick={() => onRingChange([])} disabled={ring.length === 0}>Clear</button>
        </div>
      </div>
      <div
        ref={frameRef}
        className="studio-map-frame"
        tabIndex={0}
        role="application"
        aria-label={`Site map at zoom ${zoom}. ${ring.length} outline points. Arrow keys pan, plus and minus zoom, Enter adds a point at the crosshair, Backspace removes the last point.`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { drag.current = null; }}
        onWheel={onWheel}
        onKeyDown={onKeyDown}
        data-drawing={drawing || undefined}
      >
        <svg className="studio-map-tiles" width={size.width} height={size.height} aria-hidden="true">
          {tiles.map(tile => <image key={tile.key} href={tile.src} x={tile.left} y={tile.top} width={TILE} height={TILE} preserveAspectRatio="none" />)}
        </svg>
        <svg className="studio-map-overlay" width={size.width} height={size.height} aria-hidden="true">
          {screen.length >= 3 && (
            <>
              <polygon points={path} className={`studio-map-polygon${isIntersecting ? " is-invalid" : ""}`} />
              {!isIntersecting && setbackScreen.length >= 3 && (
                <polygon points={setbackPath} className="studio-map-setback-polygon" />
              )}
            </>
          )}
          {screen.length === 2 && <polyline points={path} className="studio-map-polyline" />}
          {screen.map((point, index) => (
            <circle key={index} data-vertex={index} cx={point.x} cy={point.y} r={index === 0 ? 8 : 6} className="studio-map-vertex" />
          ))}
          <g className="studio-map-crosshair">
            <line x1={size.width / 2 - 10} y1={size.height / 2} x2={size.width / 2 + 10} y2={size.height / 2} />
            <line x1={size.width / 2} y1={size.height / 2 - 10} x2={size.width / 2} y2={size.height / 2 + 10} />
          </g>
        </svg>
        <div className="studio-map-zoom">
          <button type="button" aria-label="Zoom in" onClick={() => setZoom(zoom + 1)} onPointerDown={event => event.stopPropagation()}>+</button>
          <button type="button" aria-label="Zoom out" onClick={() => setZoom(zoom - 1)} onPointerDown={event => event.stopPropagation()}>-</button>
        </div>
        <div className="studio-map-scale" aria-hidden="true">
          <svg width={Math.round(scaleM / mpp) + 4} height={8}><path d={`M2 1 V6 H${Math.round(scaleM / mpp) + 2} V1`} /></svg>
          {scaleM >= 1000 ? `${scaleM / 1000} km` : `${scaleM} m`}
        </div>
        {ring.length >= 3 && (
          <div className="studio-map-area" aria-live="polite">
            <span>{Math.round(area).toLocaleString("en-KE")} m² {surface === "ground" ? "ground" : "roof"}</span>
            <small> ({Math.round(area * (surface === "ground" ? 0.5 : 0.7)).toLocaleString("en-KE")} m² usable)</small>
            {isIntersecting && <span className="studio-map-warning">Crossing lines</span>}
          </div>
        )}
        {warning && <div className="studio-map-toast" role="alert">{warning}</div>}
        <div className="studio-map-attribution">{BASEMAPS[basemap].attribution}</div>
      </div>
    </div>
  );
}

function PlaceSearch({ onJump }: { onJump: (point: LngLat, zoom: number) => void }) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const jumpTo = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const place = KENYA_PLACES.find(
      p => p.label.toLowerCase() === trimmed.toLowerCase() ||
           p.label.toLowerCase().includes(trimmed.toLowerCase())
    );
    if (place) {
      setError(null);
      onJump(place.center, 16);
      return;
    }
    const parts = trimmed.split(/[,\s]+/).filter(Boolean).map(Number);
    if (parts.length === 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
      const [lat, lng] = Math.abs(parts[0]) <= 10 && Math.abs(parts[1]) > 20 ? [parts[0], parts[1]] : [parts[1], parts[0]];
      if (Math.abs(lat) <= 85 && Math.abs(lng) <= 180) {
        setError(null);
        onJump([lng, lat], 18);
        return;
      }
    }
    setError("Choose a place or enter latitude, longitude");
  };

  return (
    <form
      className="studio-inline-field studio-place-field"
      onSubmit={event => {
        event.preventDefault();
        jumpTo(value);
      }}
    >
      <span>Find location</span>
      <input
        list="studio-kenya-places"
        value={value}
        onChange={event => {
          setValue(event.target.value);
          setError(null);
        }}
        placeholder="Eldoret, Nakuru, -1.29, 36.82"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "studio-coordinate-error" : undefined}
      />
      <datalist id="studio-kenya-places">
        {KENYA_PLACES.map(place => (
          <option key={place.label} value={place.label} />
        ))}
      </datalist>
      <button type="submit">Jump</button>
      {error && <small id="studio-coordinate-error" role="alert">{error}</small>}
    </form>
  );
}
