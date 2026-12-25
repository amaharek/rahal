"use client";

import {
  type GeoProjection,
  geoArea,
  geoEqualEarth,
  geoGraticule10,
  geoMercator,
  geoPath,
} from "d3-geo";
import type { MultiPolygon, Point, Polygon } from "geojson";
import { useTranslations } from "next-intl";
import { type PointerEvent, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { COLOUR } from "@/lib/marks";
import type { Mark } from "@/lib/types";

export type Land = {
  id: string;
  shape: MultiPolygon;
  /** `plain` and `around` are for maps of cities: the country itself, and its neighbours. */
  look: Mark | "end" | "missed" | "outline" | "plain" | "around";
  /** Part of the unbroken land that begins at the start. */
  joined?: boolean;
  /** The latest guess. Its name always shows. */
  fresh?: boolean;
  name?: string;
};
export type Pin = {
  id: string;
  at: [number, number];
  look: "right" | "wrong";
  name: string;
  /** Points towards the right city: 0 is north, 90 is east. */
  way?: number;
};

const WIDTH = 800;
const HEIGHT = 520;
/** Label size in screen pixels, and about half the width of a letter compared to it. */
const SIZE = 13;
const LETTER = 0.27;
/** Where the stamp may go. The buttons take the fourth corner. */
const CORNERS = [
  { look: "bottom-2 left-2", at: [0, HEIGHT] },
  { look: "right-2 bottom-2", at: [WIDTH, HEIGHT] },
  { look: "top-2 left-2", at: [0, 0] },
] as const;
const FILL: Record<Land["look"], string> = {
  ...COLOUR,
  end: "var(--ends)",
  missed: "url(#missed)",
  outline: "none",
  plain: "var(--land)",
  around: "var(--around)",
};

/** The largest piece. Overseas islands shouldn't decide how far the map zooms out. */
function mainland(shape: MultiPolygon): Polygon {
  const parts = shape.coordinates.map((c): Polygon => ({ type: "Polygon", coordinates: c }));
  return parts.reduce((a, b) => (geoArea(b) > geoArea(a) ? b : a));
}

/** Turns and sizes the globe so that these lands and cities fill the map. */
function project(lands: Land[], pins: Pin[], mercator: boolean, unit: number): GeoProjection {
  const projection = mercator ? geoMercator() : geoEqualEarth();
  const mains = lands.map((l) => mainland(l.shape));
  const points = pins.flatMap(({ at: [lon, lat], way }): Point[] => {
    // A pin with an arrow stays near the middle, so the arrow has something to point at.
    const around =
      way === undefined
        ? [[0, 0]]
        : [-1, 1].flatMap((i) => [
            [i * 14, 0],
            [0, i * 9],
          ]);
    return around.map(([x = 0, y = 0]) => ({ type: "Point", coordinates: [lon + x, lat + y] }));
  });
  if (!mains.length && !points.length) {
    return projection.fitSize([WIDTH, HEIGHT], { type: "Sphere" });
  }
  // Turn the globe so the route sits in the middle. This also stops the Pacific splitting it.
  let [x, y] = [0, 0];
  for (const ring of [
    ...mains.map((m) => m.coordinates[0] ?? []),
    points.map((p) => p.coordinates),
  ]) {
    for (const [lon = 0] of ring) {
      const angle = (lon * Math.PI) / 180;
      x += Math.cos(angle) / ring.length;
      y += Math.sin(angle) / ring.length;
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
      { type: "GeometryCollection", geometries: [...mains, ...points] },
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

type Label = {
  id: string;
  name: string;
  /** Places the name may go, best first. */
  spots: [number, number][];
  first: number;
};

/**
 * Finds a free place for each name. A name that would cover its own country goes above or below it.
 * Names that fit nowhere wait until the player zooms in, except the latest guess.
 */
function readable(labels: Label[], size: number): { id: string; name: string; at: number[] }[] {
  const placed: { id: string; name: string; at: [number, number] }[] = [];
  for (const { id, name, spots, first } of [...labels].sort((a, b) => a.first - b.first)) {
    const free = spots.find((at) =>
      placed.every(
        (other) =>
          Math.abs(at[0] - other.at[0]) >= (name.length + other.name.length) * size * LETTER ||
          Math.abs(at[1] - other.at[1]) >= size,
      ),
    );
    const at = free ?? (first === 0 ? spots[0] : undefined);
    if (at) placed.push({ id, name, at });
  }
  return placed;
}

type View = { k: number; x: number; y: number };
const HOME: View = { k: 1, x: 0, y: 0 };

type Props = {
  lands: Land[];
  pins?: Pin[];
  mercator?: boolean;
  /** The finished route, as places from start to end. Drawn once the game is won. */
  route?: string[];
  /** Stamped onto the corner of the map when the game is won. */
  stamp?: ReactNode;
  label?: string;
};
const NO_PINS: Pin[] = [];

/** Draws only what the player may know: the two ends, the guesses, and any hints (R-09). */
export function GameMap({ lands, pins = NO_PINS, mercator = false, route, stamp, label }: Props) {
  const t = useTranslations("map");
  const [view, setView] = useState(HOME);
  /** Map units per screen pixel, so labels are the same size on a phone and on a desktop. */
  const [unit, setUnit] = useState(1);
  const box = useRef<SVGSVGElement>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());

  const key = route?.join() ?? "";
  const { drawn, points, grid } = useMemo(() => {
    // Once it is won, the route fills the map. Until then, everything on it does.
    const way = key ? key.split(",") : null;
    const framed = lands.filter((l) => (way ? way.includes(l.id) : l.look !== "around"));
    // With an arrow to follow, the city matters and not the whole of its country.
    const arrow = pins.some((p) => p.way !== undefined);
    const projection = project(arrow ? [] : framed, pins, mercator, unit);
    const path = geoPath(projection);
    const drawn = lands.map((land) => {
      const main = mainland(land.shape);
      return {
        ...land,
        d: path(land.shape) ?? "",
        at: path.centroid(main),
        bounds: path.bounds(main),
      };
    });
    // Neighbours underneath, and the joined ones on top, so their borders stay whole.
    const depth = (l: Land) => (l.look === "around" ? 0 : l.joined ? 2 : 1);
    drawn.sort((a, b) => depth(a) - depth(b));
    return {
      drawn,
      points: pins.map((pin) => ({ ...pin, xy: projection(pin.at) ?? [0, 0] })),
      grid: path(geoGraticule10()) ?? "",
    };
  }, [lands, pins, mercator, unit, key]);

  // A new guess always shows, wherever it is: the map moves back to fit everything on it.
  const shown = [...lands, ...pins].map((l) => l.id).join() + key;
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the places change
  useEffect(() => setView(HOME), [shown]);

  const size = (SIZE * unit) / view.k;
  const labels = drawn.flatMap(({ id, name, at, bounds, look, fresh }): Label[] => {
    if (!name || !Number.isFinite(at[0])) return [];
    const [[left, top], [right, bottom]] = bounds;
    const above: [number, number] = [at[0], top - size * 0.7];
    const below: [number, number] = [at[0], bottom + size * 0.8];
    const covers = name.length * size * LETTER * 2 > (right - left) * 1.5 || bottom - top < size;
    return [
      {
        id,
        name,
        spots: covers ? [above, below, at] : [at, above, below],
        first: fresh ? 0 : look === "end" ? 1 : 2,
      },
    ];
  });
  for (const { id, name, xy } of points) {
    labels.push({
      id: `pin-${id}`,
      name,
      spots: [
        [xy[0], xy[1] - size * 1.4],
        [xy[0], xy[1] + size * 1.5],
      ],
      first: 0,
    });
  }
  const stops = route?.flatMap((id) => {
    const at = drawn.find((l) => l.id === id)?.at;
    return at && Number.isFinite(at[0]) ? [at.join(" ")] : [];
  });
  // Wait until every shape has arrived, so the line is drawn once and in one go.
  const line = stops && stops.length === route?.length ? `M${stops.join("L")}` : "";
  // The stamp goes into the corner that is farthest from the route.
  const middles = drawn.filter((l) => route?.includes(l.id)).map((l) => l.at);
  const room = ([x, y]: readonly [number, number]) =>
    Math.min(...middles.map((at) => Math.hypot(at[0] - x, at[1] - y)));
  const corner = CORNERS.reduce((a, b) => (room(b.at) > room(a.at) ? b : a));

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
        aria-label={label ?? t("label")}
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
          <path
            d={grid}
            fill="none"
            stroke="var(--line)"
            strokeOpacity={0.55}
            strokeWidth={0.6}
            vectorEffect="non-scaling-stroke"
          />
          {drawn.map(({ id, d, look, joined, fresh }) => (
            <path
              key={id}
              d={d}
              data-look={look}
              data-joined={joined || undefined}
              className={fresh ? "land land-new" : "land"}
              fill={FILL[look]}
              stroke={look === "outline" || joined ? "var(--ink)" : "var(--card)"}
              strokeWidth={look === "outline" ? 1.8 : joined ? 1.5 : 0.8}
              strokeDasharray={look === "outline" ? "5 3" : undefined}
              vectorEffect="non-scaling-stroke"
              strokeLinejoin="round"
            />
          ))}
          {line && (
            <>
              <mask
                id="travelled"
                maskUnits="userSpaceOnUse"
                x="-9999"
                y="-9999"
                width="19998"
                height="19998"
              >
                <path
                  className="travel"
                  d={line}
                  pathLength={1}
                  stroke="#fff"
                  strokeWidth={14 * unit}
                  fill="none"
                />
              </mask>
              <path
                d={line}
                data-testid="travelled"
                mask="url(#travelled)"
                fill="none"
                stroke="var(--card)"
                strokeWidth={4.5}
                strokeDasharray="0.1 9"
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </>
          )}
          {points.map(({ id, xy, look, way }) => (
            <g
              key={id}
              data-pin={look}
              className="land-new"
              transform={`translate(${xy[0]} ${xy[1]}) scale(${unit / view.k})`}
              fill={look === "right" ? "var(--on-track)" : "var(--detour)"}
              stroke="var(--card)"
              strokeWidth={2}
            >
              {way !== undefined && (
                <path
                  d="M-2-10h4V-44h7L0-58-9-44h7z"
                  transform={`rotate(${way})`}
                  fill="var(--ink)"
                  strokeWidth={1.5}
                />
              )}
              <circle r={7} />
            </g>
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
      {stamp && line && <div className={`absolute ${corner.look}`}>{stamp}</div>}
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
