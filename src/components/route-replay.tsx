import { animate, type JSAnimation } from "animejs";
import { Pause, Play, RotateCcw, X } from "lucide-react";
import type { Map as LibreMap } from "maplibre-gl";
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { km } from "@/domain/log";
import { type Course, routeSampler } from "@/domain/routes";
import styles from "./route-replay.module.css";

export function RouteReplay({
  map,
  course,
}: {
  map: LibreMap;
  course: Course;
}) {
  const [mode, setMode] = useState<"idle" | "playing" | "paused" | "ended">(
    "idle",
  );
  const overlay = useRef<SVGSVGElement>(null);
  const route = useRef<SVGPolylineElement>(null);
  const runner = useRef<SVGGElement>(null);
  const range = useRef<HTMLInputElement>(null);
  const distance = useRef<HTMLSpanElement>(null);
  const motion = useRef<JSAnimation | null>(null);
  const fraction = useRef(0);
  const sample = useMemo(() => routeSampler(course.points), [course]);
  const playing = mode === "playing";
  const active = mode !== "idle";

  // The marker shares the same distance index as the kilometre labels.
  // Only the projected trail needs rebuilding on zoom or pan.
  const paint = useCallback(
    (value: number) => {
      fraction.current = value;
      const { x, y } = map.project(sample(value));
      runner.current?.setAttribute("transform", `translate(${x} ${y})`);
      route.current?.setAttribute("stroke-dashoffset", String(1 - value));
      const meters = course.meters * value;
      if (range.current) {
        range.current.value = String(meters);
        range.current.setAttribute("aria-valuetext", `${km(meters)} km`);
      }
      if (distance.current) distance.current.textContent = km(meters);
    },
    [course, map, sample],
  );

  const project = useCallback(() => {
    if (overlay.current?.getAttribute("visibility") !== "visible") return;
    route.current?.setAttribute(
      "points",
      course.points
        .map((p) => {
          const { x, y } = map.project(p);
          return `${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(" "),
    );
    paint(fraction.current);
  }, [course, map, paint]);
  useLayoutEffect(() => {
    const view = overlay.current;
    if (!view) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let intro: JSAnimation | undefined;
    function stop() {
      motion.current?.cancel();
      view?.setAttribute("visibility", "hidden");
    }
    function pause() {
      if (document.hidden || document.querySelector("dialog[open]")) {
        if (motion.current === intro) {
          stop();
          return;
        }
        motion.current?.pause();
        setMode((m) => (m === "playing" ? "paused" : m));
      }
    }
    function reduce() {
      stop();
      fraction.current = 0;
      setMode("idle");
    }
    map.on("move", project);
    document.addEventListener("visibilitychange", pause);
    document.addEventListener("focusin", pause);
    reduced.addEventListener("change", reduce);
    if (!reduced.matches) {
      const cursor = { value: 0 };
      view.setAttribute("visibility", "visible");
      project();
      intro = animate(cursor, {
        value: 1,
        duration: 980,
        ease: "inOutQuad",
        onUpdate: () => paint(cursor.value),
        onComplete: () => {
          view.setAttribute("visibility", "hidden");
          paint(0);
        },
      });
      motion.current = intro;
    }
    return () => {
      stop();
      map.off("move", project);
      document.removeEventListener("visibilitychange", pause);
      document.removeEventListener("focusin", pause);
      reduced.removeEventListener("change", reduce);
    };
  }, [map, paint, project]);

  function toggle() {
    motion.current?.cancel();
    if (playing) {
      setMode("paused");
      return;
    }
    const cursor = { value: active && mode !== "ended" ? fraction.current : 0 };
    overlay.current?.setAttribute("visibility", "visible");
    project();
    setMode("playing");
    paint(cursor.value);
    const duration = Math.min(30000, Math.max(8000, course.meters * 2.6));
    motion.current = animate(cursor, {
      value: 1,
      duration: duration * (1 - cursor.value),
      ease: "linear",
      onUpdate: () => paint(cursor.value),
      onComplete: () => {
        paint(1);
        setMode("ended");
      },
    });
  }
  function close() {
    motion.current?.cancel();
    overlay.current?.setAttribute("visibility", "hidden");
    paint(0);
    setMode("idle");
  }
  const Icon = playing ? Pause : mode === "ended" ? RotateCcw : Play;
  return (
    <>
      <svg
        ref={overlay}
        visibility="hidden"
        aria-hidden="true"
        className={styles.overlay}
      >
        <polyline
          ref={route}
          fill="none"
          pathLength={1}
          strokeDasharray="1 1"
          stroke="#161616"
          style={{ strokeWidth: 3.2 }}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        <g ref={runner}>
          <circle r="16" fill="#ff500c" opacity="0.30" />
          <circle r="9" stroke="white" fill="#111" style={{ strokeWidth: 3 }} />
          <circle r="3" fill="#ff500c" />
        </g>
      </svg>
      <div className={styles.player} data-replay={active ? "active" : "idle"}>
        <button
          type="button"
          onClick={toggle}
          aria-label={
            playing
              ? "Pause preview"
              : mode === "ended"
                ? "Replay route"
                : active
                  ? "Resume preview"
                  : "Preview route"
          }
        >
          <Icon size={15} fill={mode === "ended" ? "none" : "currentColor"} />
          {!active && "Preview route"}
        </button>
        <div hidden={!active} className={styles.timeline}>
          <input
            ref={range}
            type="range"
            min="0"
            max={course.meters}
            step="any"
            defaultValue="0"
            aria-label="Preview distance"
            onChange={(e) => {
              motion.current?.cancel();
              const ratio = e.currentTarget.valueAsNumber / course.meters;
              paint(ratio);
              setMode(ratio >= 1 ? "ended" : "paused");
            }}
          />
          <span>
            <span ref={distance}>0.00</span> km
          </span>
          <button type="button" onClick={close} aria-label="Close preview">
            <X size={17} />
          </button>
        </div>
      </div>
    </>
  );
}
