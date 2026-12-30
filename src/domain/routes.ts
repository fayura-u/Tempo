import { distance } from "@turf/distance";
export type Point = [number, number];
export type Place = { name: string; point: Point };
export type Kind = "loop" | "return" | "direct";
export type Preference = "balanced" | "flat" | "hills" | "paths" | "quiet";
export type Plan = {
  start: Point;
  end?: Point;
  kind: Kind;
  km: number;
  preference: Preference;
  seed: number;
};
export type Course = {
  name: string;
  kind: Kind;
  points: Point[];
  meters: number;
  gain: number | null;
  heights: number[] | null;
};
export const senayan: Place = {
  name: "Gelora Bung Karno, Jakarta",
  point: [106.803138, -6.219975],
};
export const defaultPlan: Plan = {
  start: senayan.point,
  km: 5,
  kind: "loop",
  preference: "balanced",
  seed: 1,
};
export const lengthOf = (a: Point, b: Point) =>
  distance(a, b, { units: "meters" });

// Build the distance index once. GPS samples are rarely evenly spaced.
export function routeSampler(points: Point[]) {
  let length = 0;
  const lengths = points.map((p, i) => {
    const prev = points[i - 1];
    if (prev) length += lengthOf(prev, p);
    return length;
  });
  return (fraction: number): Point => {
    const d = length * Math.min(1, Math.max(0, fraction));
    let index = 0,
      high = lengths.length - 1;
    while (index < high) {
      const mid = Math.floor((index + high) / 2);
      if ((lengths[mid] ?? 0) < d) index = mid + 1;
      else high = mid;
    }
    const p = points[index] ?? points.at(-1);
    if (!p) throw Error("Missing route geometry");
    const prev = points[index - 1],
      start = lengths[index - 1] ?? 0;
    if (!prev) return p;
    const t = (d - start) / ((lengths[index] ?? 0) - start || 1);
    return [prev[0] + (p[0] - prev[0]) * t, prev[1] + (p[1] - prev[1]) * t];
  };
}

export function pointAt(points: Point[], fraction: number) {
  return routeSampler(points)(fraction);
}

// Local tangent plane approximation for short offsets from a running path.
export function offsetMeters(position: Point, points: Point[]) {
  const scale = Math.cos((position[1] * Math.PI) / 180);
  let nearest = Infinity;
  for (const [i, p] of points.entries()) {
    const q = points[i + 1];
    if (!q) break;
    const x = (position[0] - p[0]) * scale,
      y = position[1] - p[1];
    const dx = (q[0] - p[0]) * scale,
      dy = q[1] - p[1];
    const t = Math.max(
      0,
      Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy || 1)),
    );
    nearest = Math.min(nearest, Math.hypot(x - t * dx, y - t * dy));
  }
  return nearest * 111195;
}

export function courseId(course: Course) {
  return [
    course.kind,
    course.meters,
    course.points.length,
    course.points[0],
    course.points[Math.floor(course.points.length / 4)],
    course.points[Math.floor(course.points.length / 2)],
    course.points.at(-1),
  ].join(":");
}
