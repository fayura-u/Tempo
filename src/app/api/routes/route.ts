import { z } from "zod";
import {
  coordinate,
  directions,
  planSchema,
  queries,
  recommend,
} from "../../../domain/recommend";
import { type Course, defaultPlan, type Plan } from "../../../domain/routes";

const search = z.object({ query: z.string().trim().min(3).max(140) });
const places = z.object({
  features: z.array(
    z.object({
      properties: z.object({ label: z.string() }),
      geometry: z.object({ coordinates: coordinate }),
    }),
  ),
});
const base = "https://api.heigit.org";
const minute: number[] = [];
let preview: { until: number; routes: Promise<Course[]> } | undefined;

class ProviderError extends Error {
  constructor(public status: number) {
    super();
  }
}
function reserve(count: number) {
  const cutoff = Date.now() - 60000;
  while (minute[0] && minute[0] < cutoff) minute.shift();
  if (minute.length + count > 36) throw new ProviderError(429);
  for (let i = 0; i < count; i++) minute.push(Date.now());
}
async function request(path: string, key: string, body?: unknown) {
  const response = await fetch(base + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: key,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) throw new ProviderError(response.status);
  return response.json();
}
async function routes(plan: Plan, key: string) {
  const candidates = queries(plan);
  reserve(candidates.length);
  const results = await Promise.allSettled(
    candidates.map(async (body) => {
      const data = await request(
        "/openrouteservice/v2/directions/foot-walking/geojson",
        key,
        body,
      );
      return directions.parse(data).features;
    }),
  );
  const features = results.flatMap((result) =>
    result.status === "fulfilled" ? result.value : [],
  );
  if (!features.length) {
    const failure = results.find((r) => r.status === "rejected");
    if (failure) throw failure.reason;
  }
  return recommend(features, plan);
}

// Share only the fixed public GBK preview. Never cache a runner's location or search.
async function planRoutes(plan: Plan, key: string) {
  if (JSON.stringify(plan) !== JSON.stringify(planSchema.parse(defaultPlan)))
    return routes(plan, key);
  if (!preview || preview.until < Date.now()) {
    const pending = routes(plan, key);
    preview = { until: Date.now() + 3600000, routes: pending };
    pending.then(
      (result) => {
        if (!result.length) preview = undefined;
      },
      () => {
        preview = undefined;
      },
    );
  }
  return preview.routes;
}
function reply(data: object, status = 200) {
  return Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
}
export async function POST(req: Request) {
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 2048
  )
    return reply({ error: "Expected a small JSON request." }, 400);
  const payload = await req.json().catch(() => null);
  const lookup = search.safeParse(payload);
  const plan = planSchema.safeParse(payload);
  if (!lookup.success && !plan.success)
    return reply(
      {
        error:
          "Check your locations and distance. Choose two different points within 80 km.",
      },
      400,
    );
  const key = process.env.ORS_API_KEY?.trim();
  if (!key)
    return reply(
      {
        error:
          "Route planning requires ORS_API_KEY on the server. Quick Start is available.",
      },
      503,
    );
  try {
    if (lookup.success) {
      reserve(1);
      const params = new URLSearchParams({
        text: lookup.data.query,
        size: "5",
      });
      const data = places.parse(
        await request(`/pelias/v1/search?${params}`, key),
      );
      return reply({
        places: data.features.map((item) => ({
          name: item.properties.label,
          point: item.geometry.coordinates,
        })),
      });
    }
    if (plan.success) {
      const courses = await planRoutes(plan.data, key);
      if (courses.length) return reply({ courses });
    }
  } catch (error) {
    const status = error instanceof ProviderError ? error.status : 502;
    if (status === 429)
      return reply({ error: "Too many requests. Try again in a minute." }, 429);
    if (status === 401 || status === 403)
      return reply(
        {
          error:
            "Route service access denied. Check the server’s OpenRouteService key.",
        },
        503,
      );
    if (lookup.success || ![400, 404, 422].includes(status))
      return reply(
        {
          error: "The route service is unavailable. Retry or use Quick Start.",
        },
        502,
      );
  }
  return reply(
    {
      error:
        "No walkable route found. Move your pin closer to a path or change the distance.",
    },
    422,
  );
}
