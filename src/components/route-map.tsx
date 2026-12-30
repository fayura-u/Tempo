"use client";
import {
  AttributionControl,
  Map as LibreMap,
  LngLatBounds,
  Marker,
  NavigationControl,
  setWorkerCount,
  setWorkerUrl,
} from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import {
  type Course,
  courseId,
  type Point,
  routeSampler,
  senayan,
} from "@/domain/routes";
import { RouteReplay } from "./route-replay";
import { RouteTrace } from "./route-trace";

setWorkerCount(2);
setWorkerUrl("/map-worker");
type Props = {
  start: Point;
  end?: Point;
  course?: Course;
  onPin?: (point: Point) => void;
  live?: boolean;
  position?: Point;
};
function pin(map: LibreMap, point: Point, style: string, text: string) {
  const element = document.createElement("div");
  element.className = `course-pin ${style}`;
  element.textContent = text;
  return new Marker({ element }).setLngLat(point).addTo(map);
}

export default function RouteMap({
  start,
  end,
  course,
  onPin,
  live,
  position,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const [map, ready] = useState<LibreMap>();
  const [error, fail] = useState(false);
  const clicked = useRef(onPin);
  useEffect(() => {
    clicked.current = onPin;
  }, [onPin]);
  useEffect(() => {
    if (!host.current) return;
    let view: LibreMap;
    try {
      view = new LibreMap({
        container: host.current,
        style: "https://tiles.openfreemap.org/styles/positron",
        center: senayan.point,
        zoom: 14,
        maxZoom: 19,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        doubleClickZoom: false,
      });
    } catch {
      fail(true);
      return;
    }
    const timeout = setTimeout(() => fail(true), 18000);
    view.addControl(
      new AttributionControl({
        compact: false,
        customAttribution:
          '<a href="https://openrouteservice.org/" target="_blank" rel="noopener">© openrouteservice.org</a>',
      }),
    );
    if (!live)
      view.addControl(
        new NavigationControl({ showCompass: false }),
        "top-right",
      );
    view.on("load", () => {
      clearTimeout(timeout);
      fail(false);
      for (const [layer, color] of Object.entries({
        water: "#aacfe4",
        park: "#b9dcad",
        landcover_wood: "#c0dcaf",
        building: "#e3e1dc",
      })) {
        if (view.getLayer(layer)) {
          view.setPaintProperty(layer, "fill-color", color);
          view.setPaintProperty(
            layer,
            "fill-opacity",
            layer === "building" ? 0.7 : 0.88,
          );
        }
      }
      ready(view);
    });
    view.on("click", (e) => {
      const { lng, lat } = e.lngLat.wrap();
      if (Math.abs(lat) <= 85) clicked.current?.([lng, lat]);
    });
    return () => {
      clearTimeout(timeout);
      view.remove();
    };
  }, [live]);
  useEffect(() => {
    if (!map) return;
    const markers: Marker[] = [];
    const points = course?.points ?? (end ? [start, end] : [start]);
    const origin = points[0] ?? start;
    const finish = points.at(-1);
    if (course) {
      const sample = routeSampler(points);
      map.addSource("planned", {
        type: "geojson",
        data: {
          type: "Feature",
          properties: {},
          geometry: { type: "LineString", coordinates: points },
        },
      });
      for (const [id, color, width] of [
        ["outline", "#ffffff", live ? 7 : 9],
        ["track", "#ff500c", live ? 4 : 5.5],
      ] as const) {
        map.addLayer({
          id: `tempo-${id}`,
          source: "planned",
          type: "line",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": color, "line-width": width },
        });
      }
      if (!live) {
        const until = course.meters / (course.kind === "return" ? 2 : 1);
        const step = until > 12000 ? 5000 : until > 6500 ? 2000 : 1000;
        for (let m = step; m < until - 180; m += step) {
          markers.push(
            pin(map, sample(m / course.meters), "kilometre", String(m / 1000)),
          );
        }
      }
      if (course.kind === "return")
        markers.push(pin(map, sample(0.5), "turn", "↶"));
    }
    if (finish && (course?.kind === "direct" || end))
      markers.push(pin(map, finish, "finish", "B"));
    markers.push(pin(map, origin, "origin", ""));
    function fitRoute(view: LibreMap) {
      if (!course && !end) {
        view.jumpTo({ center: start, zoom: Math.max(14, view.getZoom()) });
        return;
      }
      const bounds = new LngLatBounds(origin, origin);
      for (const p of points) bounds.extend(p);
      view.fitBounds(bounds, {
        duration: 0,
        maxZoom: 16,
        padding: live
          ? { top: 19, bottom: 40, left: 23, right: 23 }
          : { top: 80, bottom: course ? 142 : 56, left: 35, right: 56 },
      });
    }
    fitRoute(map);
    const resize = () => fitRoute(map);
    if (!live) map.on("resize", resize);
    return () => {
      map.off("resize", resize);
      for (const m of markers) m.remove();
      if (course && map.getStyle()) {
        map.removeLayer("tempo-outline");
        map.removeLayer("tempo-track");
        map.removeSource("planned");
      }
    };
  }, [map, course, start, end, live]);
  useEffect(() => {
    if (!position || !map) return;
    const marker = pin(map, position, "gps", "");
    map.easeTo({
      center: position,
      zoom: Math.max(map.getZoom(), 16),
      duration: 300,
    });
    return () => {
      marker.remove();
    };
  }, [map, position]);
  return (
    <>
      <div ref={host} className="route-map" />
      {map && course && !live && (
        <RouteReplay key={courseId(course)} map={map} course={course} />
      )}
      {!map && !error && (
        <div className="map-status" role="status">
          Loading map…
        </div>
      )}
      {error && (
        <div className="map-status">
          {course && <RouteTrace course={course} />}
          <span>
            Map unavailable.{" "}
            {live ? "Check your connection." : "Try place search or GPS."}
          </span>
          <a href="https://openrouteservice.org/">© openrouteservice.org</a>
        </div>
      )}
    </>
  );
}
