import { expect, test } from "vitest";
import { GET, POST } from "../src/app/api/activities/route";
import { InvalidActivity, summarize } from "../src/domain/activity";
import { parseGpx } from "../src/domain/gpx";

const track = `<gpx xmlns="http://www.topografix.com/GPX/1/1" xmlns:t="urn:test"><trk><trkseg>
<trkpt lat="0" lon="0"><time>2026-02-01T07:00:00+07:00</time><extensions><t:hr>142</t:hr></extensions></trkpt>
<trkpt lat="0" lon="0.01"><ele>32</ele><time>2026-02-01T00:05:00Z</time></trkpt>
</trkseg></trk></gpx>`;
test("parses optional sensors and UTC, measures elapsed pace", () => {
  const segments = parseGpx(Buffer.from(track));
  expect(segments[0]?.[0]?.heartRateBpm).toBe(142);
  expect(segments[0]?.[1]?.elevationM).toBe(32);
  const result = summarize(segments);
  expect(result.started_at).toBe("2026-02-01T00:00:00.000Z");
  expect(result.distance_m).toBeCloseTo(1111.95, 1);
  expect(result.elapsed_pace_s_per_km).toBeCloseTo(269.8, 1);
});
test("segment breaks include elapsed time without connecting GPS points", () => {
  const run = summarize([
    [
      { position: [0, 0], timeMs: 0 },
      { position: [0, 0.01], timeMs: 100000 },
    ],
    [
      { position: [10, 0], timeMs: 400000 },
      { position: [10, 0.01], timeMs: 500000 },
    ],
  ]);
  expect(run.distance_m).toBeCloseTo(2223.9, 1);
  expect(run.elapsed_ms).toBe(500000);
});
test.each([
  track.replace('lat="0"', 'lat="91"'),
  track.replace("05:00Z", "00:00Z"),
  track.replace("+07:00", ""),
  track.replace("02-01", "02-30"),
  "<gpx/>",
  `<!DOCTYPE gpx>${track}`,
  track.slice(0, -8),
])("rejects invalid recording %#", (input) => {
  expect(() => summarize(parseGpx(Buffer.from(input)))).toThrow(
    InvalidActivity,
  );
});
test("requires authentication before reading activities or parsing uploads", async () => {
  const request = new Request("http://localhost/api/activities");
  expect((await GET(request)).status).toBe(401);
  expect((await POST(request)).status).toBe(401);
});
