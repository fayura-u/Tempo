import { afterEach, expect, test, vi } from "vitest";
import { POST } from "../src/app/api/routes/route";
import { type Feature, planSchema, recommend } from "../src/domain/recommend";
import {
  defaultPlan,
  lengthOf,
  offsetMeters,
  type Plan,
  pointAt,
  routeSampler,
} from "../src/domain/routes";

const plan: Plan = { ...defaultPlan, start: [0, 0], km: 2 };
test("the preview follows distance across unevenly spaced samples, including repeats", () => {
  const sample = routeSampler([
    [0, 0],
    [0, 0],
    [0.001, 0],
    [0.001, 0],
    [0.01, 0],
  ]);
  expect(sample(0)).toEqual([0, 0]);
  expect(sample(0.5)[0]).toBeCloseTo(0.005, 7);
  expect(sample(0.1)[0]).toBeCloseTo(0.001, 7);
  expect(sample(1)[0]).toBeCloseTo(0.01, 7);
});
function trail(name: string, latitude: number, way = 7, ascent = 15): Feature {
  const coordinates = [
    [0, 0, 0],
    [0, latitude, 15],
    [0.005, latitude, 12],
    [0.005, 0, 10],
    [0, 0, 0],
  ];
  return {
    geometry: { type: "LineString", coordinates },
    properties: {
      ascent,
      summary: { distance: 2000 },
      segments: [{ steps: [{ name, distance: 2000 }] }],
      extras: { waytype: { values: [[0, 4, way]] } },
    },
  };
}
test("orders paths, gradients and distance, and skips reverse duplicates", () => {
  const path = trail("Path", 0.004);
  const reverse = structuredClone(path);
  reverse.geometry.coordinates.reverse();
  const hill = trail("Hill", -0.004, 2, 69);
  const longer = trail("Detour", 0.007);
  longer.properties.summary.distance = 3200;
  const routes = [longer, hill, path, reverse];
  expect(recommend(routes, plan).map((c) => c.name)).toEqual([
    "Path",
    "Hill",
    "Detour",
  ]);
  expect(recommend(routes, { ...plan, preference: "hills" })[0]?.name).toBe(
    "Hill",
  );
  expect(recommend(routes, { ...plan, preference: "flat" })[0]?.name).toBe(
    "Path",
  );
  expect(recommend(routes, { ...plan, preference: "quiet" })[0]?.name).toBe(
    "Path",
  );
});
test("out and back interpolates halfway by distance and retraces the same path", () => {
  const [route] = recommend([trail("Return", 0.004)], {
    ...plan,
    kind: "return",
    km: 1.4,
  });
  if (!route) throw Error("No route");
  expect(route.points).toHaveLength(5);
  expect(route.heights).toHaveLength(5);
  expect(route.points).toEqual(route.points.slice().reverse());
  const turn = pointAt(route.points, 0.5);
  expect(turn[1]).toBeCloseTo(0.004, 6);
  expect(lengthOf([0, 0], [0, 0.004]) + lengthOf([0, 0.004], turn)).toBeCloseTo(
    700,
    1,
  );
  expect(route.meters).toBe(1400);
  expect(
    recommend([trail("Short", 0.004)], { ...plan, kind: "return", km: 12 }),
  ).toEqual([]);
});
test("rejects paths with ferries, construction, or large gaps to the pin", () => {
  expect(
    recommend([trail("Ship", 0.004, 9), trail("Work", 0.004, 10)], plan),
  ).toEqual([]);
  expect(recommend([trail("Far", 0.004)], defaultPlan)).toEqual([]);
});
test("measures GPS offset against segments, including their endpoints", () => {
  expect(
    offsetMeters(
      [0.005, 0.001],
      [
        [0, 0],
        [0.01, 0],
      ],
    ),
  ).toBeCloseTo(111.195, 2);
  expect(
    offsetMeters(
      [0.011, 0],
      [
        [0, 0],
        [0.01, 0],
      ],
    ),
  ).toBeCloseTo(111.195, 2);
});
function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/routes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
test("invalid coordinates, distance, and destinations never reach the provider", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  for (const change of [
    { km: 0 },
    { km: 44 },
    { start: [0, 86] },
    { kind: "direct" },
    { kind: "direct", end: [0, 0] },
    { kind: "direct", end: [0, 1] },
  ]) {
    const payload = { ...plan, ...change };
    expect(planSchema.safeParse(payload).success).toBe(false);
    expect((await post(payload)).status).toBe(400);
  }
  expect(fetch).not.toHaveBeenCalled();
});
test("a missing server key is handled without an upstream request", async () => {
  vi.stubEnv("ORS_API_KEY", "");
  expect((await post(plan)).status).toBe(503);
});
test("filters server data and keeps usable routes when another request fails", async () => {
  vi.stubEnv("ORS_API_KEY", "test-key");
  const fetch = vi
    .fn()
    .mockImplementationOnce(async () =>
      Response.json({ features: [trail("Park", 0.004)], metadata: "secret" }),
    )
    .mockImplementation(async () => new Response("error", { status: 404 }));
  vi.stubGlobal("fetch", fetch);
  const response = await post(plan);
  expect(fetch).toHaveBeenCalledTimes(4);
  expect(fetch.mock.calls[0]?.[1].headers.Authorization).toBe("test-key");
  expect(response.headers.get("cache-control")).toContain("no-store");
  const value = await response.json();
  expect(value.courses).toHaveLength(1);
  expect(value.courses[0].name).toBe("Park");
  expect(JSON.stringify(value)).not.toMatch(/secret|test-key/);
});
test("A to B uses both pins and requests real alternative routes", async () => {
  vi.stubEnv("ORS_API_KEY", "test-key");
  const feature = trail("Here", 0.004);
  feature.geometry.coordinates.pop();
  const fetch = vi.fn(async (_url: string, _options: RequestInit) =>
    Response.json({ features: [feature] }),
  );
  vi.stubGlobal("fetch", fetch);
  const end = [0.005, 0];
  const response = await post({ ...plan, kind: "direct", end });
  expect(response.status).toBe(200);
  expect(fetch).toHaveBeenCalledTimes(1);
  const body = JSON.parse(String(fetch.mock.calls[0]?.[1].body));
  expect(body.coordinates).toEqual([plan.start, end]);
  expect(body.alternative_routes.target_count).toBe(3);
});
test("search encodes user text, filters place details and hides upstream errors", async () => {
  vi.stubEnv("ORS_API_KEY", "test-key");
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({
        features: [
          {
            properties: { label: "A & B", id: 1 },
            geometry: { coordinates: [106, -6] },
          },
        ],
      }),
    )
    .mockResolvedValueOnce(
      new Response("private provider error", { status: 403 }),
    );
  vi.stubGlobal("fetch", fetch);
  const query = { query: "A & B" };
  expect(await (await post(query)).json()).toEqual({
    places: [{ name: query.query, point: [106, -6] }],
  });
  expect(new URL(fetch.mock.calls[0]?.[0]).searchParams.get("text")).toBe(
    query.query,
  );
  const denied = await post(query);
  expect(denied.status).toBe(503);
  expect(await denied.text()).not.toMatch(/private provider error|test-key/);
});
