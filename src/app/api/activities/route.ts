import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { InvalidActivity, summarize } from "../../../domain/activity";
import { maxBytes, parseGpx } from "../../../domain/gpx";

const config = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1),
});
const summary =
  "id,started_at,distance_m,elapsed_ms,elapsed_pace_s_per_km,source";
function error(status: number, message: string) {
  return Response.json({ error: message }, { status });
}
async function authenticate(request: Request) {
  const token = request.headers
    .get("authorization")
    ?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return error(401, "Bearer token required");
  const env = config.safeParse(process.env);
  if (!env.success) return error(503, "Supabase is not configured");
  const db = createClient(
    env.data.SUPABASE_URL,
    env.data.SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
      global: { headers: { Authorization: `Bearer ${token}` } },
    },
  );
  const result = await db.auth.getUser(token);
  if (result.error || !result.data.user) return error(401, "Invalid session");
  return db;
}

export async function GET(request: Request) {
  const db = await authenticate(request);
  if (db instanceof Response) return db;
  const { data, error: failure } = await db
    .from("activities")
    .select(summary)
    .order("started_at", { ascending: false })
    .limit(50);
  if (failure) return error(503, "Cannot read activities");
  return Response.json(data, {
    headers: { "Cache-Control": "private, no-store" },
  });
}

async function readBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) throw new InvalidActivity("Empty upload");
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

export async function POST(request: Request) {
  const db = await authenticate(request);
  if (db instanceof Response) return db;
  if (
    request.headers.get("content-type")?.split(";")[0]?.trim() !==
    "application/gpx+xml"
  )
    return error(415, "Expected application/gpx+xml");
  try {
    const bytes = await readBody(request);
    if (!bytes) return error(413, "Maximum file size is 4 MiB");
    const segments = parseGpx(bytes);
    const { started_at, distance_m, elapsed_ms } = summarize(segments);
    const route = {
      type: "MultiLineString",
      coordinates: segments.map((segment) =>
        segment.map((point) => point.position),
      ),
    };
    const { data, error: failure } = await db
      .from("activities")
      .insert({
        source: "gpx",
        started_at,
        distance_m,
        elapsed_ms,
        segments,
        route,
      })
      .select(summary)
      .single();
    if (failure?.code === "23505")
      return error(409, "Activity already exists at that start time");
    if (failure) return error(503, "Could not save activity");
    return Response.json(data, { status: 201 });
  } catch (e) {
    if (e instanceof InvalidActivity) return error(422, e.message);
    throw e;
  }
}
