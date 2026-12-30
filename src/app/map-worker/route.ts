import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-static";

// Serve the worker from the installed version of MapLibre, on the same origin.
export async function GET() {
  const code = await readFile(
    path.join(
      process.cwd(),
      "node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs",
    ),
    "utf8",
  );
  return new Response(code, {
    headers: { "Content-Type": "text/javascript; charset=utf-8" },
  });
}
