import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  Headphones,
  Play,
  Timer,
} from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import type { Guide } from "@/domain/guides";
import { duration, km, pace, progress, type Run } from "@/domain/log";
import { useGuidePreview } from "./guide-preview";
import { PageLink } from "./page-link";
import { RunLoader } from "./run-loader";
import { useProgressMotion } from "./tempo-motion";

export function Overview({
  runs,
  now,
  onSamples,
}: {
  runs: Run[];
  now: Date;
  onSamples: () => void;
}) {
  const [days, setDays] = useState<7 | 30>(7);
  const [selected, select] = useState<number | null>(null);
  const stats = progress(runs, now, days);
  const total = km(stats.meters);
  const progressRef = useProgressMotion(
    `${days}-${stats.buckets.map((b) => b.meters).join("-")}`,
  );
  const peak = Math.max(1, ...stats.buckets.map((b) => b.meters));
  return (
    <section>
      <div className="section-head">
        <h2>Your Progress</h2>
        <label className="select">
          {days === 7 ? "Last 7 days" : "Last 30 days"}
          <ChevronDown size={16} />
          <select
            aria-label="Progress period"
            value={days}
            onChange={(event) => {
              select(null);
              setDays(event.target.value === "7" ? 7 : 30);
            }}
          >
            <option value="7">Last 7 days</option>
            <option value="30">Last 30 days</option>
          </select>
        </label>
      </div>
      <div className="progress-card" ref={progressRef}>
        <div className="totals">
          <div>
            <div className="distance">
              <div className="sr-only">{total}</div>
              <div className="odometer" aria-hidden="true">
                {total.split("").map((digit, i) => (
                  // biome-ignore lint/suspicious/noArrayIndexKey: Each reel is identified by its place value, even when digits repeat.
                  <b key={total.length - i}>{digit}</b>
                ))}
              </div>{" "}
              <span>km</span>
            </div>
            <div className="caption">
              Total Distance
              {runs[0]?.source === "sample" && (
                <button className="sample" type="button" onClick={onSamples}>
                  Sample data
                </button>
              )}
            </div>
          </div>
          <div className="numbers">
            <div>
              <strong>{stats.count}</strong>
              <span>Runs</span>
            </div>
            <div>
              <strong>{stats.average}</strong>
              <span>Avg. Pace</span>
            </div>
            <div>
              <strong>{duration(stats.ms / 1000)}</strong>
              <span>Time</span>
            </div>
          </div>
        </div>
        <div className="bars">
          {stats.buckets.map((b) => {
            const label = b.from.toLocaleDateString(
              "en-US",
              days === 7
                ? { weekday: "short" }
                : { day: "numeric", month: "short" },
            );
            const date = b.from.toLocaleDateString("en-US", {
              day: "numeric",
              month: "short",
            });
            const end = new Date(b.until.getTime() - 1).toLocaleDateString(
              "en-US",
              { day: "numeric", month: "short" },
            );
            const period = days === 7 ? date : `${date} – ${end}`;
            const tooltip = `${period} · ${km(b.meters)} km · ${b.count} ${b.count === 1 ? "run" : "runs"}`;
            const chosen = selected === b.from.getTime();
            return (
              <button
                type="button"
                className="bar"
                key={b.from.getTime()}
                aria-label={tooltip}
                aria-pressed={chosen}
                onClick={() => select(chosen ? null : b.from.getTime())}
                onBlur={() => select(null)}
              >
                <span className="track">
                  <i
                    style={{
                      height: b.meters
                        ? `${Math.max(3, (b.meters / peak) * 100)}%`
                        : 0,
                    }}
                  />
                </span>
                <span className="day">{label}</span>
                <span className="bar-readout">{tooltip}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function GuideCard({ guide, open }: { guide: Guide; open: () => void }) {
  const { card, preview, description } = useGuidePreview(guide);
  return (
    <button
      ref={card}
      aria-description={description}
      aria-keyshortcuts="ArrowLeft ArrowRight"
      type="button"
      className={`guide-card ${guide.photo}`}
      onClick={open}
    >
      <Image
        src={`/${guide.photo}.jpg`}
        alt=""
        fill
        loading="eager"
        sizes="(max-width: 930px) 135vw, 62vw"
      />
      <span className="kind">
        <Headphones size={17} strokeWidth={2.3} /> Guided Run
      </span>
      {preview}
      <span className="guide-name">{guide.name}</span>
      <span className="guide-detail">
        {guide.minutes} min <i /> {guide.type}
      </span>
      <span className="circle">
        <Play size={19} fill="currentColor" />
      </span>
    </button>
  );
}

export function RunList({
  runs,
  open,
  home,
}: {
  runs: Run[] | null;
  open: (run: Run) => void;
  home: boolean;
}) {
  return (
    <section className="recent">
      <div className="section-head">
        <h2>{home ? "Recent Runs" : "Run History"}</h2>
        {home && (
          <PageLink href="/activities">
            View all <ArrowRight size={18} />
          </PageLink>
        )}
      </div>
      {runs === null && (
        <RunLoader
          label={home ? "Loading recent runs" : "Loading run history"}
        />
      )}
      {runs?.length === 0 && (
        <p className="empty">
          Start a run or import a GPX file to see it here.
        </p>
      )}
      {(home ? runs?.slice(0, 3) : runs)?.map((run) => (
        <button
          type="button"
          key={run.started_at}
          className="run-row"
          onClick={() => open(run)}
        >
          <span className="row-icon">
            <Timer />
          </span>
          <span className="run-title">
            <strong>{run.name}</strong>
            <small>
              {new Date(run.started_at).toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              })}
              {run.source === "sample" && " · Sample"}
            </small>
          </span>
          <span>
            <strong>{run.distance_m ? `${km(run.distance_m)} km` : "—"}</strong>
            <small>Distance</small>
          </span>
          <span className="pace">
            <strong>{pace(run.elapsed_ms, run.distance_m)}</strong>
            <small>Avg. Pace</small>
          </span>
          <span>
            <strong>{duration(run.elapsed_ms / 1000)}</strong>
            <small>Time</small>
          </span>
          <ChevronRight size={20} />
        </button>
      ))}
    </section>
  );
}
