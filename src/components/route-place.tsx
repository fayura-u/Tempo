import { Flag, LocateFixed, MapPin, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Place, Plan } from "@/domain/routes";

export async function askRoutes<T>(
  payload: Plan | { query: string },
  signal: AbortSignal,
): Promise<T> {
  const response = await fetch("/api/routes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error || "Unable to reach the route service.");
  return result;
}

export function RoutePlace({
  place,
  choose,
  focus,
  onEdit,
  destination = false,
}: {
  place?: Place;
  choose: (p: Place) => void;
  focus: () => void;
  onEdit: (editing: boolean) => void;
  destination?: boolean;
}) {
  const [text, setText] = useState(place?.name ?? "");
  const [matches, setMatches] = useState<Place[]>();
  const [message, setMessage] = useState("");
  const [locating, setLocating] = useState(false);
  const request = useRef<AbortController>(null);
  const editing = text !== (place?.name ?? "");
  const label = destination ? "Destination" : "Starting point";
  const Icon = destination ? Flag : MapPin;
  useEffect(() => {
    onEdit(editing || locating);
    return () => onEdit(false);
  }, [editing, locating, onEdit]);
  useEffect(() => () => request.current?.abort(), []);
  function cancel() {
    request.current?.abort();
    setLocating(false);
    setMessage("");
    setMatches(undefined);
  }
  function pick(value: Place) {
    cancel();
    setText(value.name);
    choose(value);
  }
  function locate() {
    cancel();
    const fallback = () => {
      setLocating(false);
      setMessage("Location unavailable. Search for a place or tap the map.");
    };
    if (!navigator.geolocation) return fallback();
    const controller = new AbortController();
    request.current = controller;
    setLocating(true);
    setMessage("Finding your location…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!controller.signal.aborted)
          pick({
            name: "Current location",
            point: [coords.longitude, coords.latitude],
          });
      },
      () => {
        if (!controller.signal.aborted) fallback();
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  }
  async function search() {
    cancel();
    const query = text.trim();
    if (query.length < 3) return setMessage("Type at least three characters.");
    const controller = new AbortController();
    request.current = controller;
    setMessage("Looking for places…");
    try {
      const result = await askRoutes<{ places: Place[] }>(
        { query },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setMatches(result.places);
      setMessage(
        result.places.length ? "" : "No results. Add a city or tap the map.",
      );
    } catch (error) {
      if (!controller.signal.aborted)
        setMessage(
          error instanceof Error
            ? error.message
            : "Search failed. Tap the map instead.",
        );
    }
  }
  return (
    <form
      className="route-field place-search"
      onSubmit={(e) => {
        e.preventDefault();
        void search();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          cancel();
          setText(place?.name ?? "");
        }
      }}
    >
      <label htmlFor={destination ? "route-end" : "route-start"}>{label}</label>
      <div className="route-input">
        <Icon size={18} />
        <input
          id={destination ? "route-end" : "route-start"}
          value={text}
          maxLength={140}
          placeholder="Search or tap the map"
          onFocus={(e) => {
            focus();
            e.target.select();
          }}
          onChange={(e) => {
            cancel();
            setText(e.target.value);
          }}
        />
        {editing && (
          <button
            type="button"
            aria-label="Cancel search"
            onClick={() => {
              cancel();
              setText(place?.name ?? "");
            }}
          >
            <X size={17} />
          </button>
        )}
        {editing || destination ? (
          <button type="submit" aria-label={`Search ${label}`}>
            <Search size={18} />
          </button>
        ) : (
          <button
            type="button"
            title="Use my location"
            aria-label="Use my location"
            onClick={locate}
          >
            <LocateFixed size={20} />
          </button>
        )}
      </div>
      {message && <span role="status">{message}</span>}
      {editing && !message && !matches && (
        <span>Press Enter or tap search, then choose a result.</span>
      )}
      {matches && matches.length > 0 && (
        <div className="place-results">
          {matches.map((p) => (
            <button
              type="button"
              key={p.name + p.point}
              onClick={() => pick(p)}
            >
              {p.name}
            </button>
          ))}
        </div>
      )}
    </form>
  );
}
