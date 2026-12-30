import { Bookmark, Download, Play } from "lucide-react";
import { km } from "@/domain/log";
import { type Course, courseId, lengthOf } from "@/domain/routes";
import { Dialog } from "./dialog";
import { RouteTrace } from "./route-trace";

export const kinds = { loop: "Loop", return: "Out & Back", direct: "A to B" };
export function ascent(c: Course) {
  return c.gain === null ? "—" : `${Math.round(c.gain)} m`;
}
export function RouteCards({
  courses,
  selected,
  saved,
  select,
  toggle,
}: {
  courses: Course[];
  selected?: Course;
  saved: Course[];
  select: (c: Course) => void;
  toggle: (c: Course) => void;
}) {
  return (
    <div className="route-cards">
      {courses.map((c) => {
        const id = courseId(c);
        const bookmarked = saved.some((item) => courseId(item) === id);
        return (
          <div className="route-card" key={id}>
            <button
              type="button"
              className="choose-route"
              aria-pressed={selected ? courseId(selected) === id : undefined}
              onClick={() => select(c)}
            >
              <RouteTrace course={c} />
              <span>
                <strong>{c.name}</strong>
                <span>
                  {km(c.meters)} km · {kinds[c.kind]}
                </span>
                <span>{ascent(c)} est. gain</span>
              </span>
            </button>
            <button
              type="button"
              className="icon save-route"
              aria-label={`${(bookmarked ? "Unsave " : "Save ") + c.name} ${km(c.meters)} km`}
              aria-pressed={bookmarked}
              onClick={() => toggle(c)}
            >
              <Bookmark size={20} fill={bookmarked ? "currentColor" : "none"} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
function exportGpx(course: Course) {
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?>' +
    '<gpx xmlns="http://www.topografix.com/GPX/1/1" version="1.1" creator="Tempo"><trk><name>' +
    course.name
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;") +
    "</name><trkseg>" +
    course.points
      .map(
        ([lng, lat], i) =>
          `<trkpt lat="${lat}" lon="${lng}">${course.heights ? `<ele>${course.heights[i]}</ele>` : ""}</trkpt>`,
      )
      .join("") +
    "</trkseg></trk></gpx>";
  const url = URL.createObjectURL(
    new Blob([xml], { type: "application/gpx+xml" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `tempo-${km(course.meters)}km.gpx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Elevation({ course }: { course: Course }) {
  const h = course.heights;
  if (!h) return <p>Elevation unavailable.</p>;
  const low = Math.min(...h),
    high = Math.max(...h);
  let distance = 0;
  const axis = course.points.map((p, i) => {
    const prev = course.points[i - 1];
    if (prev) distance += lengthOf(prev, p);
    return distance;
  });
  return (
    <div className="route-elevation">
      <strong>Elevation estimate</strong> · {Math.round(low)}–{Math.round(high)}{" "}
      m
      <svg aria-hidden="true" viewBox="0 0 360 80">
        <polygon
          fill="#ff500c24"
          stroke="var(--orange)"
          points={`0,83 ${h.map((v, i) => `${(360 * (axis[i] ?? 0)) / distance},${75 - ((v - low) * 70) / (high - low || 1)}`).join(" ")} 360,83`}
        />
      </svg>
    </div>
  );
}
export function RouteDetails({
  course,
  start,
  close,
}: {
  course: Course;
  start: () => void;
  close: () => void;
}) {
  return (
    <Dialog title={course.name} close={close}>
      <p>
        {kinds[course.kind]} · {km(course.meters)} km · {ascent(course)}{" "}
        estimated gain
      </p>
      <Elevation course={course} />
      <p>
        About {Math.round((course.meters * 6) / 1000)} min at 6:00/km. The route
        follows mapped paths and roads. Check local access and crossings before
        running.
      </p>
      <p>
        Keep Tempo visible to track with GPS. The GPX file includes the route
        coordinates.
      </p>
      <button className="pill orange" type="button" onClick={start}>
        <Play size={17} fill="currentColor" />
        Start Run
      </button>
      <button
        type="button"
        className="text-link"
        onClick={() => exportGpx(course)}
      >
        <Download size={17} />
        Download GPX
      </button>
    </Dialog>
  );
}
