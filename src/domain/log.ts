export type Run = {
  started_at: string;
  distance_m: number | null;
  elapsed_ms: number;
  name: string;
  source: "gpx" | "timer" | "sample";
};
export function duration(seconds: number) {
  const s = Math.round(seconds);
  const pad = (value: number) => String(value).padStart(2, "0");
  return (
    (s >= 3600 ? `${Math.floor(s / 3600)}:` : "") +
    pad(Math.floor(s / 60) % 60) +
    ":" +
    pad(s % 60)
  );
}
export function pace(ms: number, meters: number | null) {
  if (!meters) return "—";
  const seconds = Math.round(ms / meters);
  return `${Math.floor(seconds / 60)}′${String(seconds % 60).padStart(2, "0")}″`;
}
export function km(meters: number | null) {
  return meters === null ? "—" : (meters / 1000).toFixed(2);
}
export function dayPart(date: Date) {
  return date.getHours() < 12
    ? "morning"
    : date.getHours() < 17
      ? "afternoon"
      : "evening";
}
function dayOffset(date: Date, offset: number) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + offset);
}
export function examples(date: Date): Run[] {
  const samples = [
    [-6, 4200, 1395],
    [-4, 6300, 1980],
    [-2, 3120, 1020],
    [-1, 5020, 1650],
  ] as const;
  return samples
    .map<Run>(([offset, distance_m, seconds], i) => {
      const at = dayOffset(date, offset);
      at.setHours(i === 2 ? 17 : 6, 12 + i * 5);
      return {
        started_at: at.toISOString(),
        elapsed_ms: seconds * 1000,
        distance_m,
        source: "sample",
        name: i === 2 ? "Evening Run" : "Morning Run",
      };
    })
    .reverse();
}

export function progress(runs: Run[], now: Date, days: 7 | 30) {
  const width = days === 7 ? 1 : 5;
  const buckets = Array.from({ length: days / width }, (_, index) => {
    const from = dayOffset(now, 1 - days + index * width);
    const until = dayOffset(from, width);
    return { from, until, meters: 0, count: 0 };
  });
  let meters = 0,
    ms = 0,
    timedMs = 0,
    count = 0;
  for (const run of runs) {
    const at = new Date(run.started_at);
    const bucket = buckets.find((b) => at >= b.from && at < b.until);
    if (!bucket) continue;
    bucket.count++;
    bucket.meters += run.distance_m ?? 0;
    meters += run.distance_m ?? 0;
    ms += run.elapsed_ms;
    if (run.distance_m) timedMs += run.elapsed_ms;
    count++;
  }
  return { meters, ms, count, average: pace(timedMs, meters), buckets };
}
