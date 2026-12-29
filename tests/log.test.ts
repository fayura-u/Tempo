import { describe, expect, test } from "vitest";
import {
  duration,
  examples,
  km,
  pace,
  progress,
  type Run,
} from "../src/domain/log";

const now = new Date(2026, 0, 2, 12);
function run(day: number, meters: number | null, seconds: number): Run {
  return {
    started_at: new Date(2026, 0, day, 8).toISOString(),
    elapsed_ms: seconds * 1000,
    distance_m: meters,
    name: "Morning run",
    source: "timer",
  };
}
describe("local activity summary", () => {
  test("includes today's local date and six earlier days across year boundaries", () => {
    const stats = progress(
      [
        run(-5, 800, 120),
        run(-4, 1000, 300),
        run(2, 500, 200),
        run(3, 2000, 600),
      ],
      now,
      7,
    );
    expect(stats.count).toBe(2);
    expect(stats.buckets.map((day) => day.meters)).toEqual([
      1000, 0, 0, 0, 0, 0, 500,
    ]);
    expect(stats.average).toBe("5′33″");
  });
  test("counts timer-only runs without distorting average pace", () => {
    const stats = progress([run(1, 1000, 305), run(1, null, 300)], now, 7);
    expect(stats.ms).toBe(605000);
    expect(stats.count).toBe(2);
    expect(stats.average).toBe("5′05″");
    expect(pace(5000, null)).toBe("—");
  });
  test("groups 30 days into six consecutive five-day intervals", () => {
    const stats = progress(
      [
        run(-28, 1000, 100),
        run(-27, 500, 180),
        run(-23, 300, 90),
        run(-22, 400, 150),
        run(2, 2500, 950),
      ],
      now,
      30,
    );
    expect(stats.buckets.map((b) => b.meters)).toEqual([
      800, 400, 0, 0, 0, 2500,
    ]);
    expect(stats.count).toBe(4);
  });
  test("calculates samples and handles minute and hour boundaries", () => {
    const stats = progress(examples(now), now, 7);
    expect(km(stats.meters)).toBe("18.64");
    expect(duration(stats.ms / 1000)).toBe("1:40:45");
    expect(duration(3599.7)).toBe("1:00:00");
    expect(pace(359890, 1000)).toBe("6′00″");
  });
});
