import { afterEach, expect, test, vi } from "vitest";
import { POST } from "../src/app/api/activities/route";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
test("authenticated import forwards the user token and saves normalized samples", async () => {
  vi.stubEnv("SUPABASE_URL", "http://localhost:54321");
  vi.stubEnv("SUPABASE_PUBLISHABLE_KEY", "test-key");
  const requests: Request[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo, init: RequestInit) => {
    const req = new Request(input, init);
    requests.push(req);
    if (req.url.endsWith("/auth/v1/user"))
      return Response.json({ id: "test-runner" });
    return Response.json({ id: "activity" }, { status: 201 });
  });
  const request = new Request("http://localhost/api/activities", {
    method: "POST",
    headers: {
      Authorization: "Bearer demo",
      "Content-Type": "application/gpx+xml",
    },
    body: `<gpx><trk><trkseg>
<trkpt lon="106" lat="-6"><time>2026-12-01T10:00:00Z</time></trkpt>
<trkpt lon="106.009" lat="-6"><time>2026-12-01T10:05:00Z</time></trkpt>
</trkseg></trk></gpx>`,
  });
  const response = await POST(request);
  expect(response.status).toBe(201);
  expect(requests).toHaveLength(2);
  for (const req of requests)
    expect(req.headers.get("authorization")).toBe("Bearer demo");
  const save = requests[1];
  if (!save) throw Error("Missing database call");
  expect(save.url).toContain("/rest/v1/activities");
  expect(save.url).not.toMatch(/segments|route/);
  const body = await save.json();
  expect(body).toMatchObject({
    elapsed_ms: 300000,
    source: "gpx",
    route: {
      type: "MultiLineString",
      coordinates: [
        [
          [106, -6],
          [106.009, -6],
        ],
      ],
    },
  });
  expect(body).not.toHaveProperty("owner_id");
});
