import type { Course } from "@/domain/routes";

// Project route coordinates at the local latitude, preserving their aspect ratio.
export function RouteTrace({ course }: { course: Course }) {
  const [lng, lat] = course.points[0] ?? [0, 0];
  const cos = Math.cos((lat * Math.PI) / 180);
  const points = course.points.map(([x, y]) => ({
    x: (x - lng) * cos,
    y: lat - y,
  }));
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  const left = Math.min(...xs),
    top = Math.min(...ys);
  const w = Math.max(...xs) - left,
    h = Math.max(...ys) - top;
  const scale = 80 / (Math.max(w, h) || 1);
  const x = (v: number) => 50 + (v - left - w / 2) * scale;
  const y = (v: number) => 50 + (v - top - h / 2) * scale;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="route-trace">
      <polyline
        pathLength="1"
        fill="none"
        stroke="var(--orange)"
        strokeLinejoin="round"
        strokeLinecap="round"
        style={{ strokeWidth: 4.2 }}
        points={points
          .map((p) => `${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`)
          .join(" ")}
      />
      <circle cx={x(0)} cy={y(0)} r="5" fill="#111" stroke="white" />
    </svg>
  );
}
