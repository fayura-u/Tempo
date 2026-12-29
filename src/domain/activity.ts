import { distance } from "@turf/distance";

export type Sample = {
  position: [longitude: number, latitude: number];
  timeMs: number;
  elevationM?: number;
  heartRateBpm?: number;
};
export class InvalidActivity extends Error {}

export function summarize(segments: Sample[][]) {
  const first = segments[0]?.[0];
  if (!first) throw new InvalidActivity("Missing track");
  let previousTime = -Infinity;
  let meters = 0;
  for (const segment of segments) {
    if (segment.length < 2)
      throw new InvalidActivity("Each segment needs two or more samples");
    for (const [i, sample] of segment.entries()) {
      if (!Number.isFinite(sample.timeMs) || sample.timeMs <= previousTime)
        throw new InvalidActivity("Timestamps must increase");
      previousTime = sample.timeMs;
      const last = segment[i - 1];
      if (last)
        meters += distance(last.position, sample.position, { units: "meters" });
    }
  }
  if (!(meters > 0)) throw new InvalidActivity("No distance recorded");
  const elapsedMs = previousTime - first.timeMs;
  return {
    started_at: new Date(first.timeMs).toISOString(),
    elapsed_ms: elapsedMs,
    distance_m: meters,
    elapsed_pace_s_per_km: elapsedMs / meters,
  };
}
