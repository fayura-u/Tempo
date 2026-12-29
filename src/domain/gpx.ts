import { Temporal } from "@js-temporal/polyfill";
import { SaxesParser } from "saxes";
import { InvalidActivity, type Sample } from "./activity";

export const maxBytes = 4 * 1024 * 1024;
function fail(): never {
  throw new InvalidActivity(
    "Expected a valid GPX track with coordinates and offset-aware timestamps",
  );
}
function decimal(value: string | undefined, min = -Infinity, max = Infinity) {
  if (!value || !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value.trim())) fail();
  const n = Number(value);
  if (!Number.isFinite(n) || n < min || n > max) fail();
  return n;
}

export function parseGpx(bytes: Uint8Array): Sample[][] {
  if (bytes.length > maxBytes) fail();
  const parser = new SaxesParser({ xmlns: true });
  const segments: Sample[][] = [];
  const path: string[] = [];
  let point: Sample | undefined;
  let value = "";
  let count = 0;
  parser.on("doctype", fail);
  parser.on("opentag", (tag) => {
    path.push(tag.local);
    if (path.length > 32 || (path.length === 1 && tag.local !== "gpx")) fail();
    value = "";
    const key = path.join("/");
    if (key === "gpx/trk/trkseg") segments.push([]);
    if (key === "gpx/trk/trkseg/trkpt") {
      if (++count > 50000) fail();
      point = {
        position: [
          decimal(tag.attributes.lon?.value, -180, 180),
          decimal(tag.attributes.lat?.value, -90, 90),
        ],
        timeMs: NaN,
      };
    }
  });
  parser.on("text", (s) => {
    value += s;
  });
  parser.on("cdata", (s) => {
    value += s;
  });
  parser.on("closetag", (tag) => {
    if (point) {
      if (path.length === 5 && tag.local === "time") {
        if (Number.isFinite(point.timeMs)) fail();
        point.timeMs = Temporal.Instant.from(value.trim()).epochMilliseconds;
      }
      if (path.length === 5 && tag.local === "ele")
        point.elevationM = decimal(value);
      if (tag.local === "hr" && path[4] === "extensions")
        point.heartRateBpm = decimal(value, 0, 255);
      if (path.length === 4) {
        if (!Number.isFinite(point.timeMs)) fail();
        segments.at(-1)?.push(point);
        point = undefined;
      }
    }
    path.pop();
    value = "";
  });
  try {
    parser
      .write(new TextDecoder("utf-8", { fatal: true }).decode(bytes))
      .close();
  } catch {
    fail();
  }
  if (!segments.length) fail();
  return segments;
}
