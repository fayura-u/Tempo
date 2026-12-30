"use client";
import {
  Activity,
  ArrowRight,
  Bell,
  Dumbbell,
  House,
  MoonStar,
  Play,
  Sun,
  Sunrise,
  Target,
  Timer,
  Upload,
} from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useEffect, useState } from "react";
import { type Guide, guides, type Session } from "@/domain/guides";
import { dayPart, duration, examples, km, pace, type Run } from "@/domain/log";
import { Dialog } from "./dialog";
import { ImportRun } from "./import-run";
import { GuideCard, Overview, RunList } from "./overview";
import { PageLink } from "./page-link";
import { useNavigationMotion, usePageMotion } from "./tempo-motion";
import { RunSetup, Tracker } from "./tracker";

const RunPlanner = dynamic(() => import("./run-planner"));
type Page = "Home" | "Training" | "Activity" | "Run";
type Panel =
  | "goal"
  | "profile"
  | "notifications"
  | "import"
  | "samples"
  | { type: "guide"; guide: Guide }
  | { type: "tracker"; session: Session }
  | { type: "details" | "delete" | "saved"; run: Run };
const nav = [
  ["Home", "/", House],
  ["Run", "/run", Timer],
  ["Activity", "/activities", Activity],
  ["Training", "/training", Dumbbell],
] as const;
const emptyLog = {
  runs: [] as Run[],
  name: "Fadhel",
  samples: true,
  read: false,
};
const storageKey = "tempo.runner.v1";

export function Tempo({ page }: { page: Page }) {
  const main = usePageMotion();
  const menu = useNavigationMotion();
  const [log, setLog] = useState(emptyLog);
  const [now, setNow] = useState<Date | null>(null);
  const [panel, show] = useState<Panel | null>(null);
  const [warning, warn] = useState("");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setLog(JSON.parse(saved));
    } catch {
      warn(
        "Local storage is unavailable. Changes will only last until you leave this page.",
      );
    }
    setNow(new Date());
    const interval = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(interval);
  }, []);
  function change(update: Partial<typeof log>) {
    const next = { ...log, ...update };
    setLog(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      warn(
        "Could not save to this browser. Changes will only last until you leave this page.",
      );
    }
  }
  const close = () => show(null);
  function save(run: Run) {
    change({
      samples: false,
      runs: [run, ...log.runs].sort(
        (a, b) => Date.parse(b.started_at) - Date.parse(a.started_at),
      ),
    });
    setNow(new Date());
    show({ type: "saved", run });
  }
  function start(session: Session) {
    show({ type: "tracker", session });
  }
  const runs = log.samples && now ? examples(now) : log.runs;
  const period = now && dayPart(now);
  const GreetingIcon =
    period === "morning" ? Sunrise : period === "evening" ? MoonStar : Sun;
  const openRun = (run: Run) => show({ type: "details", run });
  const openGuide = (guide: Guide) => show({ type: "guide", guide });
  return (
    <>
      <header className="wrap">
        <PageLink className="brand" href="/" aria-label="Tempo home">
          <Image unoptimized width={48} height={35} src="/tempo.png" alt="" />
          tempo.
        </PageLink>
        <nav ref={menu} aria-label="Main">
          {nav.map(([label, url, Icon]) => (
            <PageLink
              href={url}
              key={label}
              aria-current={page === label ? "page" : undefined}
            >
              <Icon />
              {label}
            </PageLink>
          ))}
        </nav>
        <div className="tools">
          <button
            type="button"
            className="import"
            onClick={() => show("import")}
            aria-label="Import Run"
          >
            <Upload size={18} />
            <span>Import Run</span>
          </button>
          <button
            type="button"
            className="bell icon"
            aria-label="Notifications"
            onClick={() => {
              change({ read: true });
              show("notifications");
            }}
          >
            <Bell size={23} />
            {!log.read && <i />}
          </button>
          <button
            type="button"
            className="avatar"
            aria-label="Profile"
            onClick={() => show("profile")}
          >
            <Image fill sizes="250px" src="/track.jpg" alt="" />
          </button>
        </div>
      </header>
      <main className="wrap" ref={main}>
        {warning && <p role="alert">{warning}</p>}
        {page === "Home" && (
          <>
            <section className="hero">
              <Image
                className="hero-sky"
                src="/track.jpg"
                alt=""
                width={3000}
                height={4500}
                sizes="(max-width: 740px) 1000px, 90vw"
                loading="eager"
              />
              <p className="hero-greeting">
                <GreetingIcon size="1.15em" aria-hidden="true" />
                <span>
                  {period ? `Good ${period}` : "Welcome back"}, {log.name}
                </span>
              </p>
              <div className="hero-type">
                <h1 aria-label="Let’s run">
                  <span aria-hidden="true">
                    {"LET’S".split("").map((letter) => (
                      <b key={letter}>{letter}</b>
                    ))}
                  </span>{" "}
                  <span className="sprint" aria-hidden="true">
                    {"RUN".split("").map((letter) => (
                      <b key={letter}>{letter}</b>
                    ))}
                  </span>
                </h1>
              </div>
              <div className="hero-portrait">
                <Image
                  className="hero-athlete"
                  src="/runner.png"
                  alt=""
                  width={3000}
                  height={4500}
                  sizes="(max-width: 590px) 245vw, (max-width: 740px) 190vw, (max-width: 930px) 980px, (max-width: 1600px) 105vw, 1620px"
                  preload
                />
              </div>
              <div className="actions">
                <button
                  type="button"
                  className="pill orange"
                  onClick={() => start({ kind: "open" })}
                >
                  <Play size={18} fill="currentColor" />
                  Start Run
                </button>
                <button
                  type="button"
                  className="pill glass"
                  onClick={() => show("goal")}
                >
                  <Target size={21} />
                  Set Goal
                </button>
              </div>
              <span className="hero-signature">Find your tempo.</span>
              <div className="hero-shine" aria-hidden="true" />
            </section>
            <div className="split">
              {now ? (
                <Overview
                  runs={runs}
                  now={now}
                  onSamples={() => show("samples")}
                />
              ) : (
                <div />
              )}
              <section>
                <div className="section-head">
                  <h2>For You</h2>
                  <PageLink href="/training">
                    View all <ArrowRight size={18} />
                  </PageLink>
                </div>
                <GuideCard
                  guide={guides[0]}
                  open={() => openGuide(guides[0])}
                />
              </section>
            </div>
          </>
        )}
        {page === "Run" ? (
          <RunPlanner start={start} />
        ) : page === "Training" ? (
          <>
            <h1 className="page-title">GUIDED RUNS</h1>
            <div className="library">
              {guides.map((guide) => (
                <GuideCard
                  key={guide.name}
                  guide={guide}
                  open={() => openGuide(guide)}
                />
              ))}
            </div>
          </>
        ) : (
          <>
            {page === "Activity" && (
              <>
                <h1 className="page-title">ACTIVITY</h1>
                {now && (
                  <Overview
                    runs={runs}
                    now={now}
                    onSamples={() => show("samples")}
                  />
                )}
              </>
            )}
            <RunList
              home={page === "Home"}
              runs={now ? runs : null}
              open={openRun}
            />
          </>
        )}
      </main>
      {panel === "profile" && (
        <Dialog title="Your profile" close={close}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const name = String(
                new FormData(e.currentTarget).get("name"),
              ).trim();
              if (name) {
                change({ name });
                close();
              }
            }}
          >
            <label>
              First name
              <input
                name="name"
                defaultValue={log.name}
                maxLength={22}
                pattern=".*\S.*"
                required
              />
            </label>
            <p>
              Your profile and run summaries stay in this browser. Clearing site
              data removes them.
            </p>
            {log.samples && (
              <button
                type="button"
                className="text-link"
                onClick={() => show("samples")}
              >
                Manage sample runs
              </button>
            )}
            <button className="pill dark" type="submit">
              Save Changes
            </button>
          </form>
        </Dialog>
      )}
      {panel === "samples" && (
        <Dialog title="Sample runs" close={close}>
          <p>
            These four examples show how your progress will look. They disappear
            when you save or import your first run.
          </p>
          <button
            type="button"
            className="pill dark"
            onClick={() => {
              change({ samples: false });
              close();
            }}
          >
            Hide Sample Runs
          </button>
        </Dialog>
      )}
      {panel === "notifications" && (
        <Dialog title="Notifications" close={close}>
          <h3>Welcome to Tempo, {log.name}.</h3>
          <p>
            Already have a run on your watch? Export a GPX file from your device
            to add it here.
          </p>
          <button
            type="button"
            className="pill dark"
            onClick={() => show("import")}
          >
            <Upload size={18} />
            Import Run
          </button>
        </Dialog>
      )}
      {panel === "import" && (
        <ImportRun close={close} runs={log.runs} save={save} />
      )}
      {panel === "goal" && <RunSetup goal close={close} start={start} />}
      {panel && typeof panel === "object" && (
        <>
          {panel.type === "guide" && (
            <Dialog title={panel.guide.name} close={close}>
              <p>
                {panel.guide.minutes} min · {panel.guide.type} · On-screen cues
                with optional voice
              </p>
              <ol>
                {panel.guide.steps.map(([at, text]) => (
                  <li key={at}>
                    <strong>{at} min</strong>
                    {text}
                  </li>
                ))}
              </ol>
              <button
                type="button"
                className="pill orange"
                onClick={() => start({ kind: "guided", guide: panel.guide })}
              >
                <Play size={17} fill="currentColor" />
                Start Guided Run
              </button>
            </Dialog>
          )}
          {panel.type === "tracker" && (
            <Tracker session={panel.session} save={save} close={close} />
          )}
          {(panel.type === "details" || panel.type === "saved") && (
            <Dialog
              title={panel.type === "saved" ? "Run saved" : panel.run.name}
              close={close}
            >
              <p>
                {new Date(panel.run.started_at).toLocaleString("en-US", {
                  dateStyle: "long",
                  timeStyle: "short",
                })}{" "}
                ·{" "}
                {panel.run.source === "sample"
                  ? "Sample data"
                  : panel.run.source === "gpx"
                    ? "GPX"
                    : "Timer"}
              </p>
              <div className="numbers">
                <div>
                  <strong>{km(panel.run.distance_m)}</strong>
                  <span>Distance (km)</span>
                </div>
                <div>
                  <strong>
                    {pace(panel.run.elapsed_ms, panel.run.distance_m)}
                  </strong>
                  <span>Pace / km</span>
                </div>
                <div>
                  <strong>{duration(panel.run.elapsed_ms / 1000)}</strong>
                  <span>Time</span>
                </div>
              </div>
              {panel.type === "saved" ? (
                <button type="button" className="pill dark" onClick={close}>
                  Done
                </button>
              ) : panel.run.source === "sample" ? (
                <button
                  className="text-link"
                  type="button"
                  onClick={() => show("samples")}
                >
                  About sample runs
                </button>
              ) : (
                <button
                  type="button"
                  className="text-link"
                  onClick={() => show({ type: "delete", run: panel.run })}
                >
                  Delete run
                </button>
              )}
            </Dialog>
          )}
          {panel.type === "delete" && (
            <Dialog title="Delete this run?" close={close}>
              <p>
                This will permanently remove {panel.run.name} from this browser.
              </p>
              <button
                type="button"
                className="pill dark"
                onClick={() => {
                  change({ runs: log.runs.filter((r) => r !== panel.run) });
                  close();
                }}
              >
                Delete Run
              </button>
            </Dialog>
          )}
        </>
      )}
    </>
  );
}
