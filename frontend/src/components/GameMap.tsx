"use client";

import { type GeoProjection, geoArea, geoEqualEarth, geoMercator, geoPath } from "d3-geo";
import type { MultiPolygon, Polygon } from "geojson";
import { useTranslations } from "next-intl";
import { type PointerEvent, useEffect, useMemo, useRef, useState } from "react";

export type Land = {
  id: string;
  shape: MultiPolygon;
  look: "end" | "joined" | "loose" | "missed" | "outline";
  name?: string;
  /** Far-off guesses stay on the map but don't zoom it out. */
  far?: boolean;
};

const WIDTH = 800;
const HEIGHT = 520;
/** Label size in screen pixels, and about half the width of a letter compared to it. */
const SIZE = 13;
const LETTER = 0.27;
const FILL: Record<Land["look"], string> = {
  end: "var(--ends)",
  joined: "var(--on-track)",
  loose: "var(--loose)",
  missed: "url(#missed)",
  outline: "none",
};

/** The largest piece. Overseas islands shouldn't decide how far the map zooms out. */
function mainland(shape: MultiPolygon): Polygon {
  const parts = shape.coordinates.map((c): Polygon => ({ type: "Polygon", coordinates: c }));
  return parts.reduce((a, b) => (geoArea(b) > geoArea(a) ? b : a));
}

function project(lands: Land[], mercator: boolean, unit: number): GeoProjection {
  const projection = mercator ? geoMercator() : geoEqualEarth();
  const mains = lands.map((l) => mainland(l.shape));
  if (!mains.length) return projection.fitSize([WIDTH, HEIGHT], { type: "Sphere" });
  // Turn the globe so the route sits in the middle. This also stops the Pacific splitting it.
  let [x, y] = [0, 0];
  for (const m of mains) {
    for (const [lon = 0] of m.coordinates[0] ?? []) {
      const angle = (lon * Math.PI) / 180;
      const weight = 1 / (m.coordinates[0]?.length ?? 1);
      x += Math.cos(angle) * weight;
      y += Math.sin(angle) * weight;
    }
  }
  projection.rotate([(-Math.atan2(y, x) * 180) / Math.PI, 0]);
  const buttons = WIDTH - 62 * unit;
  const frame = (left: number, right: number) =>
    projection.fitExtent(
      [
        [36 + left, 30],
        [buttons - right, HEIGHT - 30],
      ],
      { type: "GeometryCollection", geometries: mains },
    );
  frame(0, 0);
  // A small country at the edge can have a long name. Move in until the names fit as well.
  const path = geoPath(projection);
  let [left, right] = [0, 0];
  lands.forEach(({ name }, i) => {
    const half = (name?.length ?? 0) * SIZE * unit * LETTER;
    const at = path.centroid(mains[i] as Polygon)[0];
    left = Math.min(200, Math.max(left, half - at));
    right = Math.min(200, Math.max(right, at + half - buttons));
  });
  return left || right ? frame(left, right) : projection;
}

type Label = { id: string; name: string; at: [number, number]; look: Land["look"] };

/** Labels that would sit on top of each other wait until the player zooms in. Ends go first. */
function readable(labels: Label[], size: number): Label[] {
  const first = (l: Label) => (l.look === "end" ? 0 : 1);
  const placed: Label[] = [];
  for (const label of [...labels].sort((a, b) => first(a) - first(b))) {
    const covers = (other: Label) =>
      Math.abs(label.at[0] - other.at[0]) <
        (label.name.length + other.name.length) * size * LETTER &&
      Math.abs(label.at[1] - other.at[1]) < size;
    if (!placed.some(covers)) placed.push(label);
  }
  return placed;
}

type View = { k: number; x: number; y: number };
const HOME: View = { k: 1, x: 0, y: 0 };

/** Draws only what the player may know: the two ends, the guesses, and any hints (R-09). */
export function GameMap({ lands, mercator = false }: { lands: Land[]; mercator?: boolean }) {
  const t = useTranslations("map");
  const [view, setView] = useState(HOME);
  /** Map units per screen pixel, so labels are the same size on a phone and on a desktop. */
  const [unit, setUnit] = useState(1);
  const box = useRef<SVGSVGElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());

  const drawn = useMemo(() => {
    const projection = project(
      lands.filter((l) => l.look !== "outline" && !l.far),
      mercator,
      unit,
    );
    const path = geoPath(projection);
    return lands.map((land) => ({
      ...land,
      d: path(land.shape) ?? "",
      at: path.centroid(mainland(land.shape)),
    }));
  }, [lands, mercator, unit]);

  const size = (SIZE * unit) / view.k;
  const labels = drawn.flatMap(({ id, name, at, look }) =>
    name && Number.isFinite(at[0]) ? [{ id, name, at, look }] : [],
  );

  const zoom = (by: number, cx = WIDTH / 2, cy = HEIGHT / 2) =>
    setView((v) => {
      const k = Math.min(40, Math.max(0.4, v.k * by));
      const r = k / v.k;
      return { k, x: cx - (cx - v.x) * r, y: cy - (cy - v.y) * r };
    });

  // A plain wheel scrolls the page. Pinching a trackpad, or holding Ctrl or ⌘, zooms the map.
  useEffect(() => {
    const svg = box.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = svg.getBoundingClientRect();
      const cx = ((e.clientX - r.left) / r.width) * WIDTH;
      const cy = ((e.clientY - r.top) / r.height) * HEIGHT;
      setView((v) => {
        const k = Math.min(40, Math.max(0.4, v.k * Math.exp(-e.deltaY / 100)));
        const by = k / v.k;
        return { k, x: cx - (cx - v.x) * by, y: cy - (cy - v.y) * by };
      });
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    const size = new ResizeObserver(() => setUnit(WIDTH / (svg.clientWidth || WIDTH)));
    size.observe(svg);
    return () => {
      svg.removeEventListener("wheel", onWheel);
      size.disconnect();
    };
  }, []);

  const move = (e: PointerEvent<SVGSVGElement>) => {
    const held = fingers.current;
    const before = held.get(e.pointerId);
    if (!before) return;
    const scale = WIDTH / e.currentTarget.getBoundingClientRect().width;
    const other = [...held].find(([id]) => id !== e.pointerId)?.[1];
    const now = { x: e.clientX, y: e.clientY };
    if (other) {
      const r = e.currentTarget.getBoundingClientRect();
      const gap = (p: { x: number; y: number }) => Math.hypot(p.x - other.x, p.y - other.y) || 1;
      const middle = [(now.x + other.x) / 2 - r.left, (now.y + other.y) / 2 - r.top] as const;
      zoom(gap(now) / gap(before), middle[0] * scale, middle[1] * scale);
    } else {
      const [dx, dy] = [(now.x - before.x) * scale, (now.y - before.y) * scale];
      setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
    }
    held.set(e.pointerId, now);
  };
  const release = (e: PointerEvent) => void fingers.current.delete(e.pointerId);

  return (
    // The map never flips, whatever the reading direction.
    <div dir="ltr" className="relative overflow-hidden rounded-xl border border-line bg-sea">
      <svg
        ref={box}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={t("label")}
        className="block w-full touch-none select-none"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        }}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
      >
        <defs>
          <pattern id="missed" width="6" height="6" patternUnits="userSpaceOnUse">
            <rect width="6" height="6" fill="var(--card)" />
            <path d="M0 6 6 0" stroke="var(--detour)" strokeWidth="1.5" />
          </pattern>
        </defs>
        <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
          {drawn.map(({ id, d, look }) => (
            <path
              key={id}
              d={d}
              data-look={look}
              className="land"
              fill={FILL[look]}
              stroke={look === "outline" ? "var(--ink)" : "var(--card)"}
              strokeWidth={look === "outline" ? 1.8 : 0.8}
              strokeDasharray={look === "outline" ? "5 3" : undefined}
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
            />
          ))}
          {readable(labels, size).map(({ id, at, name }) => (
            <text
              key={id}
              x={at[0]}
              y={at[1]}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={size}
              fontWeight={700}
              fill="var(--ink)"
              stroke="var(--card)"
              strokeWidth={size * 0.27}
              strokeLinejoin="round"
              paintOrder="stroke"
            >
              {name}
            </text>
          ))}
        </g>
      </svg>
      <div className="absolute end-2 top-2 flex flex-col gap-1">
        <MapButton label={t("zoomIn")} onClick={() => zoom(1.5)} sign="+" />
        <MapButton label={t("zoomOut")} onClick={() => zoom(1 / 1.5)} sign="−" />
        <MapButton label={t("reset")} onClick={() => setView(HOME)} sign="⤢" />
      </div>
    </div>
  );
}

function MapButton({ label, onClick, sign }: { label: string; onClick: () => void; sign: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="grid size-11 place-items-center rounded-lg border border-line bg-card font-bold text-lg"
    >
      {sign}
    </button>
  );
}
