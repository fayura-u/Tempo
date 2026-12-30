"use client";
import {
  Bookmark,
  ChevronDown,
  CircleArrowRight,
  MapPin,
  Play,
  Route,
  Shuffle,
  SlidersHorizontal,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { Session } from "@/domain/guides";
import { km } from "@/domain/log";
import {
  type Course,
  courseId,
  defaultPlan,
  type Kind,
  type Place,
  type Plan,
  type Point,
  type Preference,
  senayan,
} from "@/domain/routes";
import { Dialog } from "./dialog";
import { ascent, kinds, RouteCards, RouteDetails } from "./route-details";
import { askRoutes, RoutePlace } from "./route-place";
import { useRouteMotion } from "./tempo-motion";

const RouteMap = dynamic(() => import("./route-map"), { ssr: false });
const preferences = {
  balanced: "Balanced",
  flat: "Flatter routes",
  hills: "More hills",
  paths: "More footpaths",
  quiet: "Fewer main roads",
};
const storage = "tempo.routes.v1";
const pin = (point: Point): Place => ({
  name: `${point[1].toFixed(5)}, ${point[0].toFixed(5)}`,
  point,
});

export default function RunPlanner({ start }: { start: (s: Session) => void }) {
  const [origin, setOrigin] = useState(senayan);
  const [finish, setFinish] = useState<Place>();
  const [pinEnd, setPinEnd] = useState(false);
  const [editingOrigin, editOrigin] = useState(false);
  const [editingFinish, editFinish] = useState(false);
  const editing = editingOrigin || editingFinish;
  const [kind, setKind] = useState<Kind>(defaultPlan.kind);
  const [distance, setDistance] = useState(String(defaultPlan.km));
  const [preference, setPreference] = useState<Preference>(
    defaultPlan.preference,
  );
  const [courses, setCourses] = useState<Course[]>([]);
  const [selected, setSelected] = useState<Course>();
  const [saved, setSaved] = useState<Course[]>([]);
  const [panel, setPanel] = useState<"saved" | "details">();
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState("");
  const [plan, request] = useState<Plan | null>(defaultPlan);
  const [busy, setBusy] = useState(true);
  const map = useRef<HTMLDivElement>(null);
  const planner = useRouteMotion(
    selected && !editing ? courseId(selected) : undefined,
  );
  const direct = kind === "direct";
  const target = Number(distance);
  const validDistance = target >= 1 && target <= 42.2;
  const canPlan = !editing && (direct ? !!finish : validDistance);
  const far =
    selected &&
    !direct &&
    Math.abs(selected.meters - target * 1000) > target * 100;

  useEffect(() => {
    try {
      const routes = JSON.parse(localStorage.getItem(storage) ?? "[]");
      if (Array.isArray(routes))
        setSaved(
          routes.filter(
            (c) => c?.points?.length >= 2 && typeof c.meters === "number",
          ),
        );
    } catch {
      setStorageError("Unable to load saved routes on this device.");
    }
  }, []);
  useEffect(() => {
    if (!plan) return;
    const controller = new AbortController();
    async function load(p: Plan) {
      try {
        const result = await askRoutes<{ courses: Course[] }>(
          p,
          controller.signal,
        );
        if (controller.signal.aborted) return;
        setCourses(result.courses);
        setSelected(result.courses[0]);
      } catch (e) {
        if (!controller.signal.aborted)
          setError(
            e instanceof Error
              ? e.message
              : "Could not load routes. Try again.",
          );
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    }
    void load(plan);
    return () => controller.abort();
  }, [plan]);
  function invalidate() {
    request(null);
    setBusy(false);
    setCourses([]);
    setSelected(undefined);
    setError("");
  }
  function place(p: Place, end: boolean) {
    invalidate();
    if (end) setFinish(p);
    else setOrigin(p);
    setPinEnd(!end && direct);
  }
  function showMap() {
    if (window.matchMedia("(max-width: 800px)").matches)
      map.current?.scrollIntoView({ block: "start" });
  }
  function generate() {
    if (!canPlan) return;
    const seed = plan ? (plan.seed % 999990) + 4 : 1;
    invalidate();
    setBusy(true);
    request({
      kind,
      start: origin.point,
      end: direct ? finish?.point : undefined,
      preference,
      km: direct ? 5 : target,
      seed,
    });
    showMap();
  }
  function toggle(c: Course) {
    const id = courseId(c);
    const filtered = saved.filter((item) => courseId(item) !== id);
    const next = filtered.length === saved.length ? [c, ...saved] : filtered;
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      setSaved(next);
      setStorageError("");
    } catch {
      setStorageError("Could not update saved routes. Check browser storage.");
    }
  }
  function openSaved(c: Course) {
    const a = c.points[0],
      b = c.points.at(-1);
    if (!a || !b) return;
    invalidate();
    setOrigin(pin(a));
    setKind(c.kind);
    setPinEnd(false);
    setFinish(c.kind === "direct" ? pin(b) : undefined);
    setDistance(
      String(Math.max(1, Math.min(42.2, Math.round(c.meters / 100) / 10))),
    );
    setPreference("balanced");
    setSelected(c);
    setPanel(undefined);
    showMap();
  }
  function run() {
    if (!selected) return;
    setPanel(undefined);
    start({ kind: "km", target: selected.meters / 1000, course: selected });
  }
  const endMode = direct && pinEnd;
  return (
    <div className="run-planner" ref={planner}>
      <div className="planner-heading">
        <h1>
          PLAN YOUR RUN<span>.</span>
        </h1>
        <button
          type="button"
          className="pill saved-link"
          aria-label="Saved Routes"
          onClick={() => setPanel("saved")}
        >
          <Bookmark size={18} />
          <span>Saved Routes</span>
        </button>
        <button
          type="button"
          className="pill dark quick-start"
          onClick={() => start({ kind: "open" })}
        >
          <Play size={16} fill="currentColor" />
          Quick Start
        </button>
      </div>
      <div className="route-builder">
        <div className="route-filters">
          <RoutePlace
            key={origin.point.toString()}
            place={origin}
            onEdit={editOrigin}
            focus={() => setPinEnd(false)}
            choose={(p) => place(p, false)}
          />
          <div className="route-field">
            <span>Route type</span>
            <div className="options">
              {(Object.keys(kinds) as Kind[]).map((k) => (
                <button
                  type="button"
                  key={k}
                  aria-pressed={kind === k}
                  onClick={() => {
                    if (k !== kind) {
                      invalidate();
                      setKind(k);
                      setPinEnd(k === "direct");
                    }
                  }}
                >
                  {kinds[k]}
                </button>
              ))}
            </div>
          </div>
          {direct ? (
            <RoutePlace
              key={`end${finish?.point}`}
              place={finish}
              onEdit={editFinish}
              choose={(p) => place(p, true)}
              focus={() => setPinEnd(true)}
              destination
            />
          ) : (
            <div className="route-field">
              <div className="distance-label">
                <label htmlFor="distance">Target distance</label>
                <div>
                  <input
                    id="distance"
                    type="number"
                    min="1"
                    max="42.2"
                    step="0.1"
                    value={distance}
                    onChange={(e) => {
                      invalidate();
                      setDistance(e.target.value);
                    }}
                  />
                  km
                </div>
              </div>
              <input
                aria-label="Target distance in km"
                type="range"
                style={
                  {
                    "--distance": `${Math.min(100, Math.max(0, (100 * ((target || 1) - 1)) / 41.2))}%`,
                  } as React.CSSProperties
                }
                min="1"
                max="42.2"
                step="0.1"
                value={target || 1}
                onChange={(e) => {
                  invalidate();
                  setDistance(e.target.value);
                }}
              />
              <div className="distance-presets">
                {[1, 3, 5, 10, 15, 21.1].map((d) => (
                  <button
                    type="button"
                    key={d}
                    aria-pressed={target === d}
                    onClick={() => {
                      if (target !== d) {
                        invalidate();
                        setDistance(String(d));
                      }
                    }}
                  >
                    {d}K
                  </button>
                ))}
              </div>
              {!validDistance && <span role="alert">Choose 1 to 42.2 km.</span>}
            </div>
          )}
          <div className="route-field">
            <label htmlFor="preference">Route preference</label>
            <div className="route-input preference">
              <SlidersHorizontal size={18} />
              <select
                id="preference"
                value={preference}
                onChange={(e) => {
                  invalidate();
                  setPreference(e.target.value as Preference);
                }}
              >
                {Object.entries(preferences).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
              <ChevronDown size={18} />
            </div>
          </div>
          <button
            className="pill dark find-routes"
            type="button"
            onClick={generate}
            disabled={busy || !canPlan}
          >
            {busy ? (
              <>
                <Route size={19} />
                Finding Routes…
              </>
            ) : selected && !direct ? (
              <>
                <Shuffle size={19} />
                Shuffle Routes
              </>
            ) : (
              <>
                <Route size={19} />
                Find Routes
              </>
            )}
          </button>
        </div>
        <div className="route-view" ref={map}>
          <RouteMap
            start={origin.point}
            end={direct ? finish?.point : undefined}
            course={editing ? undefined : selected}
            onPin={(p) => place(pin(p), endMode)}
          />
          <div className="pin-tip">
            <MapPin size={15} /> Tap map to set{" "}
            {endMode ? "destination" : "start"}
            {direct && (
              <button type="button" onClick={() => setPinEnd(!pinEnd)}>
                Switch
              </button>
            )}
          </div>
          {busy ? (
            <div role="status" className="route-notice">
              Finding nearby routes…
            </div>
          ) : error ? (
            <div role="alert" className="route-notice">
              {error}
              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => setError("")}
              >
                <X size={18} />
              </button>
            </div>
          ) : selected && !editing ? (
            <div className="route-summary">
              <button
                className="route-metrics"
                type="button"
                onClick={() => setPanel("details")}
                aria-label="View route details and download GPX"
              >
                <span>
                  <strong>
                    {km(selected.meters)} <i>km</i>
                  </strong>
                  Distance
                </span>
                <span>
                  <strong>{ascent(selected)}</strong>Est. gain
                </span>
                <span>
                  <strong>
                    {Math.round((selected.meters * 6) / 1000)} <i>min</i>
                  </strong>
                  At 6:00/km
                </span>
                <CircleArrowRight size={21} />
              </button>
              <button className="pill orange" type="button" onClick={run}>
                <Play size={16} fill="currentColor" />
                Start Run
              </button>
            </div>
          ) : null}
        </div>
      </div>
      {far && (
        <p className="target-note" role="status">
          This route is {km(Math.abs(selected.meters - target * 1000))} km{" "}
          {selected.meters > target * 1000 ? "longer" : "shorter"} than your
          target. Try shuffling for a closer match.
        </p>
      )}
      {courses.length > 0 && !editing && (
        <section className="suggested">
          <div className="section-head">
            <h2>Suggested Routes</h2>
            <button type="button" onClick={() => setPanel("details")}>
              Route details <CircleArrowRight size={18} />
            </button>
          </div>
          <RouteCards
            courses={courses}
            selected={selected}
            select={(c) => {
              setSelected(c);
              showMap();
            }}
            saved={saved}
            toggle={toggle}
          />
        </section>
      )}
      {storageError && <p role="alert">{storageError}</p>}
      <p className="route-footnote">
        Searches and route points go to{" "}
        <a href="https://openrouteservice.org/">openrouteservice</a>. Check
        access and crossings locally. Map data ©{" "}
        <a href="https://www.openstreetmap.org/copyright">
          OpenStreetMap contributors
        </a>
        .
      </p>
      {panel === "saved" && (
        <Dialog title="Saved Routes" close={() => setPanel(undefined)}>
          <p>Bookmarked routes include coordinates and stay in this browser.</p>
          {storageError && <p role="alert">{storageError}</p>}
          {saved.length ? (
            <RouteCards
              courses={saved}
              select={openSaved}
              saved={saved}
              toggle={toggle}
            />
          ) : (
            <p>Tap the bookmark on a suggested route to save it here.</p>
          )}
        </Dialog>
      )}
      {panel === "details" && selected && (
        <RouteDetails
          course={selected}
          start={run}
          close={() => setPanel(undefined)}
        />
      )}
    </div>
  );
}
