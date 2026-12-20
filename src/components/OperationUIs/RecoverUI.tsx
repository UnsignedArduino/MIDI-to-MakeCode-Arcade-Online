import * as React from "react";
import { PasteButton } from "@/components/PasteButton.tsx";
import { UploadButton } from "@/components/UploadButton.tsx";
import { downloadBlob } from "@/download.ts";
import { ErrorKind, type OperationResult } from "@/protocol.ts";
import { call, OperationError } from "@/pyodideWorker.ts";

type RecoverState =
  | { state: "idle" }
  | { state: "running"; done: number; total: number }
  | { state: "done"; result: OperationResult<"recoverMidi"> }
  | { state: "failed"; error: string };

function describeError(err: unknown): string {
  if (err instanceof OperationError && err.kind === ErrorKind.Input) {
    return err.message;
  }
  const message = err instanceof Error ? err.message : String(err);
  return `Something went wrong: ${message}. The console may have more details.`;
}

/** Formats a size in bytes as B, KiB or MiB. */
function formatSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  const kib = bytes / 1024;
  // Compare the rounded value, so this never shows "1024.0 KiB"
  if (Number(kib.toFixed(1)) < 1024) {
    return `${kib.toFixed(1)} KiB`;
  }
  return `${(kib / 1024).toFixed(1)} MiB`;
}

function downloadMidi(midi: Uint8Array<ArrayBuffer>) {
  downloadBlob(new Blob([midi], { type: "audio/midi" }), "recovered.mid");
}

/** Recovers a MIDI file from converted MakeCode Arcade code. */
export function RecoverUI({ ready }: { ready: boolean }): React.ReactNode {
  const [song, setSong] = React.useState("");
  const [paramsFile, setParamsFile] = React.useState<File | null>(null);
  const [verbose, setVerbose] = React.useState(false);
  const [recoverState, setRecoverState] = React.useState<RecoverState>({
    state: "idle",
  });

  const running = recoverState.state === "running";
  const result = recoverState.state === "done" ? recoverState.result : null;

  async function recover(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!song.trim()) {
      return;
    }
    setRecoverState({ state: "running", done: 0, total: 1 });
    try {
      const result = await call(
        "recoverMidi",
        { song, paramsYaml: await paramsFile?.text() },
        {
          verbose,
          onProgress: (done, total) =>
            setRecoverState({ state: "running", done, total }),
        },
      );
      setRecoverState({ state: "done", result });
    } catch (err) {
      console.error("Failed to recover:", err);
      setRecoverState({ state: "failed", error: describeError(err) });
    }
  }

  return (
    <div className="row row-cols-1 row-cols-lg-2 g-3 mb-3">
      <div className="col">
        <div className="card h-100">
          <div className="card-header d-flex justify-content-between align-items-center">
            <span>Input</span>
            <span>
              <PasteButton
                onPaste={setSong}
                className="btn btn-sm btn-outline-secondary me-2"
              >
                Paste clipboard
              </PasteButton>
              <UploadButton
                onUpload={setSong}
                accept=".ts"
                className="btn btn-sm btn-outline-secondary"
              >
                Upload
              </UploadButton>
            </span>
          </div>
          <form className="card-body" onSubmit={recover}>
            <div>
              <textarea
                className="form-control font-monospace"
                aria-label="Input code"
                rows={10}
                required
                value={song}
                onChange={(e) => setSong(e.target.value)}
                placeholder="Paste your code to recover here. Either a hex`...` song, or the exact code from convert in code_extra format (8 lines)."
              />
            </div>
            <div className="mt-3">
              <label
                htmlFor="Recover-InstrumentParameters-Input"
                className="form-label"
              >
                Instrument parameters file (optional)
              </label>
              <input
                className="form-control"
                type="file"
                id="Recover-InstrumentParameters-Input"
                accept=".yaml,.yml"
                onChange={(e) => setParamsFile(e.target.files?.[0] ?? null)}
              />
              <div className="form-text">
                Leave blank if the bundled general instrument parameter file was
                used for this song.
              </div>
            </div>
            <div className="form-check mt-3">
              <input
                className="form-check-input"
                type="checkbox"
                id="Recover-Verbose-Input"
                checked={verbose}
                onChange={(e) => setVerbose(e.target.checked)}
              />
              <label
                className="form-check-label"
                htmlFor="Recover-Verbose-Input"
              >
                Verbose logging
              </label>
            </div>
            <div className="d-grid mt-3">
              <button
                className="btn btn-primary"
                type="submit"
                disabled={!ready || !song.trim() || running}
              >
                {running ? "Recovering..." : "Recover"}
              </button>
            </div>
          </form>
        </div>
      </div>
      <div className="col">
        <div className="card h-100">
          <div className="card-header">Output</div>
          <div className="card-body">
            {recoverState.state === "failed" && (
              <div
                className="alert alert-danger"
                role="alert"
                style={{ whiteSpace: "pre-wrap" }}
              >
                {recoverState.error}
              </div>
            )}
            {result && (
              <p className="mb-2">
                MIDI file size: {formatSize(result.midi.length)}
              </p>
            )}
            <div className="d-grid">
              <button
                className="btn btn-primary"
                type="button"
                disabled={!result}
                onClick={() => result && downloadMidi(result.midi)}
              >
                Download MIDI file
              </button>
            </div>
            <div className="form-text">
              Recovery is lossy: timing, note lengths and velocities are
              approximate, and lyrics are only kept in code_extra format.
            </div>
            {running && (
              <progress
                className="w-100 mt-3"
                aria-label="Recovery progress"
                value={recoverState.done}
                max={recoverState.total}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
