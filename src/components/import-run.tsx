import { Upload } from "lucide-react";
import { useState } from "react";
import { InvalidActivity, summarize } from "@/domain/activity";
import type { Run } from "@/domain/log";
import { Dialog } from "./dialog";
import { RunLoader } from "./run-loader";
export function ImportRun({
  close,
  runs,
  save,
}: {
  close: () => void;
  runs: Run[];
  save: (run: Run) => void;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function read(file: File) {
    setError("");
    setBusy(true);
    try {
      const { parseGpx, maxBytes } = await import("@/domain/gpx");
      if (file.size > maxBytes)
        throw new InvalidActivity("Choose a file smaller than 4 MiB.");
      const stats = summarize(
        parseGpx(new Uint8Array(await file.arrayBuffer())),
      );
      if (runs.some((run) => run.started_at === stats.started_at))
        throw new InvalidActivity("You already saved a run at this time.");
      save({
        ...stats,
        name: file.name.replace(/\.gpx$/i, "") || "Imported Run",
        source: "gpx",
      });
    } catch (err) {
      setError(
        err instanceof InvalidActivity
          ? err.message
          : "Could not open this file. Try another GPX recording.",
      );
      setBusy(false);
    }
  }
  return (
    <Dialog title="Import Run" close={busy ? undefined : close}>
      <p>
        Choose a GPX file up to 4 MiB. Only the run summary is saved in this
        browser. Your GPS track stays in the file.
      </p>
      {busy ? (
        <RunLoader label="Importing GPX file" />
      ) : (
        <label className="file">
          <Upload />
          Choose GPX File
          <input
            type="file"
            accept=".gpx,application/gpx+xml"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) read(file);
              event.target.value = "";
            }}
          />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
    </Dialog>
  );
}
