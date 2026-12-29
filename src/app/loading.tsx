import { RunLoader } from "@/components/run-loader";

export default function Loading() {
  return (
    <main className="page-loading">
      <RunLoader label="Loading page" />
    </main>
  );
}
