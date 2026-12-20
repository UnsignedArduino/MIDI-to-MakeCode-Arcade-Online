import * as React from "react";
import { CopyButton } from "@/components/Buttons/CopyButton.tsx";
import { DownloadButton } from "@/components/Buttons/DownloadButton.tsx";
import { PreviewCard } from "@/components/OperationUIs/ConvertUI/PreviewCard.tsx";
import { call, describeError } from "@/pyodide/client.ts";
import { type OperationResult, OutputFormat } from "@/pyodide/protocol.ts";

const OUTPUT_FORMATS: {
  value: OutputFormat;
  label: string;
  description: string;
}[] = [
  {
    value: OutputFormat.Hex,
    label: "hex",
    description: "Just the hex`...` literal.",
  },
  {
    value: OutputFormat.Code,
    label: "code",
    description: "A statement that plays the song.",
  },
  {
    value: OutputFormat.CodeExtra,
    label: "code_extra",
    description: "Constants for Song-Visualizer.",
  },
];

type ConvertState =
  | { state: "idle" }
  | { state: "running"; done: number; total: number }
  | { state: "done"; result: OperationResult<"convert">; filename: string }
  | { state: "failed"; error: string };

/** Converts a MIDI file to MakeCode Arcade code. */
export function ConvertUI({ ready }: { ready: boolean }): React.ReactNode {
  const [midiFile, setMidiFile] = React.useState<File | null>(null);
  const [paramsFile, setParamsFile] = React.useState<File | null>(null);
  const [format, setFormat] = React.useState<OutputFormat>(OutputFormat.Hex);
  const [verbose, setVerbose] = React.useState(false);
  const [convertState, setConvertState] = React.useState<ConvertState>({
    state: "idle",
  });
  const [conversionCount, setConversionCount] = React.useState(0);

  const running = convertState.state === "running";
  const result = convertState.state === "done" ? convertState.result : null;
  const code = result?.code[format] ?? "";
  const filename = convertState.state === "done" ? convertState.filename : "";

  async function convert(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!midiFile) {
      return;
    }
    setConversionCount((count) => count + 1);
    setConvertState({ state: "running", done: 0, total: 1 });
    try {
      const result = await call(
        "convert",
        {
          midi: new Uint8Array(await midiFile.arrayBuffer()),
          paramsYaml: await paramsFile?.text(),
        },
        {
          verbose,
          onProgress: (done, total) =>
            setConvertState({ state: "running", done, total }),
        },
      );
      setConvertState({
        state: "done",
        result,
        filename: midiFile.name.replace(/\.midi?$/i, ""),
      });
    } catch (err) {
      console.error("Failed to convert:", err);
      setConvertState({ state: "failed", error: describeError(err) });
    }
  }

  return (
    <>
      <div className="row row-cols-1 row-cols-lg-2 g-3 mb-3">
        <div className="col">
          <div className="card h-100">
            <div className="card-header">Input</div>
            <form className="card-body" onSubmit={convert}>
              <div>
                <label htmlFor="Convert-MIDI-Input" className="form-label">
                  MIDI file
                </label>
                <input
                  className="form-control"
                  type="file"
                  id="Convert-MIDI-Input"
                  accept=".mid,.midi,audio/midi"
                  required
                  onChange={(e) => setMidiFile(e.target.files?.[0] ?? null)}
                />
              </div>
              <div className="mt-3">
                <label
                  htmlFor="Convert-InstrumentParameters-Input"
                  className="form-label"
                >
                  Instrument parameters file (optional)
                </label>
                <input
                  className="form-control"
                  type="file"
                  id="Convert-InstrumentParameters-Input"
                  accept=".yaml,.yml"
                  onChange={(e) => setParamsFile(e.target.files?.[0] ?? null)}
                />
                <div className="form-text">
                  Leave blank to use the bundled general instrument parameter
                  file.
                </div>
              </div>
              <div className="form-check mt-3">
                <input
                  className="form-check-input"
                  type="checkbox"
                  id="Convert-Verbose-Input"
                  checked={verbose}
                  onChange={(e) => setVerbose(e.target.checked)}
                />
                <label
                  className="form-check-label"
                  htmlFor="Convert-Verbose-Input"
                >
                  Verbose logging
                </label>
              </div>
              <div className="d-grid mt-3">
                <button
                  className="btn btn-primary"
                  type="submit"
                  disabled={!ready || !midiFile || running}
                >
                  {running ? "Converting..." : "Convert"}
                </button>
              </div>
            </form>
          </div>
        </div>
        <div className="col">
          <div className="card h-100">
            <div className="card-header d-flex justify-content-between align-items-center">
              <span>Output</span>
              <span className="d-flex align-items-center gap-2">
                <select
                  className="form-select form-select-sm w-auto"
                  aria-label="Output format"
                  value={format}
                  onChange={(e) => setFormat(e.target.value as OutputFormat)}
                >
                  {OUTPUT_FORMATS.map(({ value, label }) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <CopyButton
                  text={code}
                  className="btn btn-sm btn-outline-secondary"
                  disabled={!result}
                >
                  Copy all
                </CopyButton>
                <DownloadButton
                  blob={() => new Blob([code], { type: "text/typescript" })}
                  filename={`${filename}.ts`}
                  className="btn btn-sm btn-outline-secondary"
                  disabled={!result}
                >
                  Download
                </DownloadButton>
              </span>
            </div>
            <div className="card-body">
              {convertState.state === "failed" && (
                <div
                  className="alert alert-danger"
                  role="alert"
                  style={{ whiteSpace: "pre-wrap" }}
                >
                  {convertState.error}
                </div>
              )}
              {result && result.warnings.length > 0 && (
                <div className="alert alert-warning" role="alert">
                  <ul className="mb-0">
                    {result.warnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                </div>
              )}
              <textarea
                className="form-control font-monospace"
                aria-label="Output code"
                rows={10}
                readOnly
                value={code}
                placeholder="Converted code will appear here. Paste it into a MakeCode Arcade project's JavaScript view."
              />
              <div className="form-text">
                {
                  OUTPUT_FORMATS.find(({ value }) => value === format)
                    ?.description
                }
              </div>
              {running && (
                <progress
                  className="w-100 mt-3"
                  aria-label="Conversion progress"
                  value={convertState.done}
                  max={convertState.total}
                />
              )}
            </div>
          </div>
        </div>
      </div>
      <PreviewCard
        key={conversionCount}
        code={result?.code ?? null}
        filename={filename}
        verbose={verbose}
      />
    </>
  );
}
