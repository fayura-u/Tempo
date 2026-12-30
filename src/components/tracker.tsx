import { distance } from "@turf/distance";
import { LocateFixed, Pause, Play, Volume2, VolumeX } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import type { Session } from "@/domain/guides";
import { dayPart, duration, km, pace, type Run } from "@/domain/log";
import { offsetMeters, type Point } from "@/domain/routes";
import { Dialog } from "./dialog";

const RouteMap = dynamic(() => import("./route-map"), { ssr: false });

type Controls = { close: () => void; start: (session: Session) => void };
export function RunSetup({ goal, close, start }: Controls & { goal: boolean }) {
  const [kind, choose] = useState<"open" | "minutes" | "km">(
    goal ? "km" : "open",
  );
  return (
    <Dialog title={goal ? "Set Goal" : "Run"} close={close}>
      <div className="options">
        {!goal && (
          <button
            type="button"
            aria-pressed={kind === "open"}
            onClick={() => choose("open")}
          >
            Basic
          </button>
        )}
        <button
          type="button"
          aria-pressed={kind === "km"}
          onClick={() => choose("km")}
        >
          Distance
        </button>
        <button
          type="button"
          aria-pressed={kind === "minutes"}
          onClick={() => choose("minutes")}
        >
          Time
        </button>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          start(
            kind === "open"
              ? { kind }
              : {
                  kind,
                  target: Number(
                    new FormData(event.currentTarget).get("target"),
                  ),
                },
          );
        }}
      >
        {kind !== "open" && (
          <label>
            {kind === "km" ? "Distance (km)" : "Time (minutes)"}
            <input
              type="number"
              key={kind}
              required
              name="target"
              defaultValue={kind === "km" ? 5 : 30}
              min={kind === "km" ? 0.1 : 1}
              step={kind === "km" ? 0.1 : 1}
              max={kind === "km" ? 500 : 1440}
            />
          </label>
        )}
        <p>
          {kind === "km"
            ? "Allow location access and keep Tempo open for distance estimates."
            : "Start the timer now. You can enable GPS during the run or enter a distance when you finish."}
        </p>
        <button className="pill orange" type="submit">
          <Play size={17} fill="currentColor" />
          Start Run
        </button>
      </form>
    </Dialog>
  );
}

type Fix = { point: [number, number]; time: number };
function useGps(enabled: boolean) {
  const [position, setPosition] = useState<Point>();
  const [meters, setMeters] = useState(0);
  const [status, setStatus] = useState("Finding GPS…");
  useEffect(() => {
    if (!enabled) return;
    if (!navigator.geolocation) {
      setStatus("GPS unavailable. Enter distance at the end.");
      return;
    }
    let last: Fix | undefined;
    setStatus("Finding GPS…");
    const id = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) => {
        if (coords.accuracy > 40) {
          setStatus("Waiting for a better signal…");
          return;
        }
        setStatus("GPS estimate · Keep Tempo visible");
        const fix: Fix = {
          point: [coords.longitude, coords.latitude],
          time: timestamp,
        };
        setPosition(fix.point);
        if (last) {
          const delta = distance(last.point, fix.point, { units: "meters" });
          const seconds = (timestamp - last.time) / 1000;
          if (seconds <= 0 || delta < Math.max(4, coords.accuracy / 2)) return;
          if (seconds < 45 && delta / seconds <= 12)
            setMeters((m) => m + delta);
        }
        last = fix;
      },
      () => setStatus("GPS unavailable. Enter distance at the end."),
      { enableHighAccuracy: true, timeout: 15000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [enabled]);
  return { meters, status, position };
}
function speak(text: string) {
  if ("speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const cue = new SpeechSynthesisUtterance(text);
    cue.lang = "en-US";
    window.speechSynthesis.speak(cue);
  }
}

export function Tracker({
  session,
  save,
  close,
}: {
  session: Session;
  save: (run: Run) => void;
  close: () => void;
}) {
  const [started] = useState(() => Date.now());
  const [state, setState] = useState<
    "running" | "paused" | "review" | "discard"
  >("running");
  const [elapsed, setElapsed] = useState(0);
  const since = useRef(started);
  const [gps, setGps] = useState(session.kind === "km");
  const active = state === "running";
  const { meters, status, position } = useGps(active && gps);
  const course = session.kind === "km" ? session.course : undefined;
  const offset = course && position ? offsetMeters(position, course.points) : 0;
  const [voice, setVoice] = useState(false);
  const guide = session.kind === "guided" ? session.guide : null;
  const goal = guide
    ? guide.minutes * 60000
    : session.kind === "minutes"
      ? session.target * 60000
      : session.kind === "km"
        ? session.target * 1000
        : 0;
  const progress = goal ? (session.kind === "km" ? meters : elapsed) / goal : 0;
  const cue =
    progress >= 1
      ? "Goal reached. Finish now or keep running."
      : guide?.steps
          .filter(([minute]) => minute * 60000 <= elapsed)
          .at(-1)?.[1];
  const startedAt = new Date(started);
  const part = dayPart(startedAt);
  const name =
    course?.name ??
    guide?.name ??
    `${part.charAt(0).toUpperCase()}${part.slice(1)} Run`;
  useEffect(() => {
    if (!active) return;
    const tick = () => setElapsed(Math.max(0, Date.now() - since.current));
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [active]);
  useEffect(() => {
    if (!active || !voice || !cue) return;
    speak(cue);
    return () => window.speechSynthesis?.cancel();
  }, [voice, cue, active]);
  useEffect(() => {
    if (!active || !gps || !navigator.wakeLock) return;
    let lock: WakeLockSentinel | undefined;
    let disposed = false;
    async function keepVisible() {
      if (document.hidden || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (disposed) await next.release();
        else lock = next;
      } catch {
        // Low power mode and some browsers disallow the screen wake lock.
      }
    }
    keepVisible();
    document.addEventListener("visibilitychange", keepVisible);
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", keepVisible);
      void lock?.release();
    };
  }, [active, gps]);
  useEffect(() => {
    const prevent = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, []);

  if (state === "discard")
    return (
      <Dialog title="Discard this run?" close={() => setState("paused")}>
        <p>Your progress will be lost.</p>
        <button className="pill dark" type="button" onClick={close}>
          Discard Run
        </button>
        <button
          type="button"
          className="text-link"
          onClick={() => setState("paused")}
        >
          Keep run
        </button>
      </Dialog>
    );
  if (state === "review")
    return (
      <Dialog title="Finish run" close={() => setState("paused")}>
        <p>
          {duration(elapsed / 1000)} · {name}
        </p>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const value = Number(
              new FormData(event.currentTarget).get("distance"),
            );
            save({
              started_at: startedAt.toISOString(),
              distance_m: value ? value * 1000 : null,
              elapsed_ms: elapsed,
              name,
              source: "timer",
            });
          }}
        >
          <label>
            Distance (km, optional)
            <input
              type="number"
              min="0.001"
              step="0.001"
              max="1000"
              placeholder="Enter distance"
              defaultValue={meters >= 1 ? (meters / 1000).toFixed(3) : ""}
              name="distance"
            />
          </label>
          <button className="pill dark" type="submit">
            Save Run
          </button>
        </form>
        <button
          type="button"
          className="text-link"
          onClick={() => setState("discard")}
        >
          Discard run
        </button>
      </Dialog>
    );
  return (
    <Dialog title={active ? (guide?.name ?? "Running") : "Paused"}>
      {goal > 0 && (
        <div className="goal">
          Goal ·{" "}
          {session.kind === "km"
            ? `${course ? km(course.meters) : session.target} km`
            : `${goal / 60000} min`}
          <progress
            aria-label="Goal progress"
            value={Math.min(1, progress)}
            max="1"
          />
        </div>
      )}
      <div className="clock">{duration(elapsed / 1000)}</div>
      {course?.points[0] && (
        <>
          <div className="live-route">
            <RouteMap
              start={course.points[0]}
              course={course}
              position={position}
              live
            />
          </div>
          <small aria-live="polite">
            {offset > 50
              ? `About ${offset > 1000 ? `${km(offset)} km` : `${Math.round(offset)} m`} off route`
              : course.name}
          </small>
        </>
      )}
      {gps ? (
        <>
          <div className="numbers centered">
            <div>
              <strong>{km(meters)}</strong>
              <span>km</span>
            </div>
            <div>
              <strong>{pace(elapsed, meters)}</strong>
              <span>Pace / km</span>
            </div>
          </div>
          {active && <small>{status}</small>}
        </>
      ) : (
        active && (
          <button
            type="button"
            className="text-link"
            onClick={() => setGps(true)}
          >
            <LocateFixed size={17} />
            Enable GPS from here
          </button>
        )
      )}
      {cue && <p aria-live="polite">{cue}</p>}
      {active && guide && "speechSynthesis" in window && (
        <button
          type="button"
          className="text-link"
          onClick={() => setVoice(!voice)}
        >
          {voice ? <Volume2 size={20} /> : <VolumeX size={20} />}Voice cues{" "}
          {voice ? "on" : "off"}
        </button>
      )}
      {active ? (
        <button
          type="button"
          className="pill dark"
          onClick={() => {
            setElapsed(Date.now() - since.current);
            setState("paused");
          }}
        >
          <Pause size={18} fill="currentColor" />
          Pause
        </button>
      ) : (
        <>
          <button
            type="button"
            className="pill orange"
            onClick={() => {
              since.current = Date.now() - elapsed;
              setState("running");
            }}
          >
            <Play size={18} fill="currentColor" />
            Resume
          </button>
          <button
            type="button"
            className="pill dark"
            disabled={elapsed < 1}
            onClick={() => setState("review")}
          >
            Finish
          </button>
          <button
            type="button"
            className="text-link"
            onClick={() => setState("discard")}
          >
            Discard run
          </button>
        </>
      )}
    </Dialog>
  );
}
