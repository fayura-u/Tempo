import { z } from "zod";
import { type Course, lengthOf, type Plan, type Point } from "./routes";

export const coordinate = z.tuple([
  z.number().min(-180).max(180),
  z.number().min(-85).max(85),
]);
export const planSchema = z
  .object({
    start: coordinate,
    end: coordinate.optional(),
    kind: z.enum(["loop", "return", "direct"]),
    km: z.number().min(1).max(42.2),
    seed: z.number().int().min(1).max(1000000),
    preference: z.enum(["balanced", "flat", "hills", "paths", "quiet"]),
  })
  .refine((p) =>
    p.kind !== "direct"
      ? p.end === undefined
      : p.end &&
        lengthOf(p.start, p.end) > 30 &&
        lengthOf(p.start, p.end) < 80000,
  );

const feature = z.object({
  geometry: z.object({
    type: z.literal("LineString"),
    coordinates: z.array(z.array(z.number()).min(2)).min(2),
  }),
  properties: z.object({
    summary: z.object({ distance: z.number().positive() }),
    ascent: z.number().optional(),
    segments: z
      .array(
        z.object({
          steps: z.array(
            z.object({ distance: z.number(), name: z.string().optional() }),
          ),
        }),
      )
      .optional(),
    extras: z
      .object({
        waytype: z
          .object({
            values: z.array(z.tuple([z.number(), z.number(), z.number()])),
          })
          .optional(),
      })
      .optional(),
  }),
});
export const directions = z.object({ features: z.array(feature) });
export type Feature = z.infer<typeof feature>;

export function queries(plan: Plan) {
  const base = {
    elevation: true,
    extra_info: ["waytype"],
    instructions: true,
    radiuses: [180],
  };
  if (plan.kind === "direct")
    return [
      {
        ...base,
        coordinates: [plan.start, plan.end],
        radiuses: [180, 180],
        alternative_routes: {
          target_count: 3,
          share_factor: 0.7,
          weight_factor: 1.5,
        },
      },
    ];
  // Different headings and target lengths compensate for detours on the road network.
  return [0.68, 0.79, 0.88, 0.96].map((ratio, i) => ({
    ...base,
    coordinates: [plan.start],
    options: {
      round_trip: {
        length: Math.round(plan.km * 1000 * ratio),
        points: [2, 3, 3, 2][i],
        seed: plan.seed + i,
      },
    },
  }));
}

function candidate(f: Feature, plan: Plan) {
  const { properties: props, geometry } = f;
  let points: Point[] = geometry.coordinates.map(([x = 0, y = 0]) => [x, y]);
  const start = points[0],
    end = points.at(-1);
  if (
    !start ||
    !end ||
    lengthOf(plan.start, start) > 200 ||
    lengthOf(plan.end ?? start, end) > 200
  )
    return null;
  let meters = props.summary.distance;
  let heights = geometry.coordinates.every((p) => p.length > 2)
    ? geometry.coordinates.map((p) => p[2] ?? 0)
    : null;
  let gain = props.ascent ?? null;
  const wayTypes = new Map<number, number>();
  for (const [a, b, type] of props.extras?.waytype?.values ?? []) {
    for (let i = a; i < b && i < points.length; i++) wayTypes.set(i, type);
  }
  const edges = new Map<string, number>();
  let total = 0,
    paths = 0,
    roads = 0,
    retraced = 0;
  const outbound = plan.kind === "return";
  const target = plan.km * 1000;
  // Walk along the returned geometry, interpolating the exact turnaround point.
  for (const [i, point] of points.entries()) {
    const next = points[i + 1];
    if (!next) break;
    const len = lengthOf(point, next);
    if (!len) continue;
    const travel = outbound ? Math.min(len, target / 2 - total) : len;
    const type = wayTypes.get(i);
    // ORS WayType codes. Exclude ferry crossings and construction segments.
    if (type === 9 || type === 10) return null;
    if (type === 7 || type === 4) paths += travel;
    if (type === 1 || type === 2) roads += travel;
    const edge = [String(point), String(next)].sort().join("/");
    if (edges.has(edge)) retraced += travel;
    edges.set(edge, (edges.get(edge) ?? 0) + travel);
    total += travel;
    if (outbound && total >= target / 2) {
      const t = travel / len;
      const turn: Point = [
        point[0] + (next[0] - point[0]) * t,
        point[1] + (next[1] - point[1]) * t,
      ];
      const first = points.slice(0, i + 1);
      points = [...first, turn, ...first.reverse()];
      if (heights) {
        const h = heights.slice(0, i + 1),
          last = h.at(-1) ?? 0;
        const top = last + ((heights[i + 1] ?? last) - last) * t;
        heights = [...h, top, ...h.reverse()];
        gain = heights.reduce(
          (sum, v, k) => sum + Math.max(0, v - (heights?.[k - 1] ?? v)),
          0,
        );
      } else gain = null;
      meters = target;
      break;
    }
  }
  if (!total || (outbound && total < target / 2)) return null;
  const extra = plan.kind === "direct" ? 0 : Math.abs(meters - target) / target;
  const slope = gain === null ? 0.5 : Math.min(1, gain / (meters * 0.035));
  const preference = {
    flat: 1 - slope,
    hills: slope,
    paths: paths / total,
    quiet: 1 - roads / total,
    balanced: 0,
  }[plan.preference];
  const score =
    1 -
    extra * 1.8 +
    (paths / total) * 0.18 -
    (roads / total) * 0.12 -
    (retraced / total) * 0.25 +
    preference * 0.5;
  const names = new Map<string, number>();
  let remaining = outbound ? target / 2 : Infinity;
  for (const step of props.segments?.flatMap((s) => s.steps) ?? []) {
    if (remaining <= 0) break;
    const name = step.name?.trim();
    if (name && name !== "-")
      names.set(
        name,
        (names.get(name) ?? 0) + Math.min(step.distance, remaining),
      );
    remaining -= step.distance;
  }
  const streets = Array.from(names)
    .sort((a, b) => b[1] - a[1])
    .map(([name]) => name);
  const route: Course = {
    name: streets[0] ?? "Running route",
    points,
    heights,
    meters,
    gain,
    kind: plan.kind,
  };
  return { route, score, edges, total, streets };
}

export function recommend(features: Feature[], plan: Plan) {
  const options = features
    .map((f) => candidate(f, plan))
    .filter((x) => x !== null);
  const selected: Course[] = [];
  if (plan.kind === "direct") {
    const shortest = Math.min(...options.map((item) => item.route.meters));
    for (const item of options)
      item.score -= (item.route.meters - shortest) / shortest;
  }
  const seen = new Set<string>();
  while (options.length && selected.length < 3) {
    options.sort((a, b) => b.score - a.score);
    const best = options.shift();
    if (!best) break;
    const label = best.streets.find(
      (name) => !selected.some((c) => c.name === name),
    );
    selected.push({ ...best.route, name: label ?? best.route.name });
    for (const item of options) {
      let overlap = 0;
      for (const [edge, length] of item.edges)
        if (!seen.has(edge) && best.edges.has(edge)) overlap += length;
      item.score -= (0.32 * overlap) / item.total;
      let covered = 0;
      for (const [edge, length] of item.edges)
        if (seen.has(edge) || best.edges.has(edge)) covered += length;
      if (covered / item.total > 0.9) item.score = -Infinity;
    }
    for (const edge of best.edges.keys()) seen.add(edge);
    if (options.every((x) => !Number.isFinite(x.score))) break;
  }
  return selected;
}
