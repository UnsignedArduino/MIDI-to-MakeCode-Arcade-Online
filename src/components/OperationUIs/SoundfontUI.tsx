import * as React from "react";
import { DownloadButton } from "@/components/Buttons/DownloadButton.tsx";
import { formatSize } from "@/lib/format.ts";
import { call, describeError } from "@/pyodide/client.ts";
import { SoundfontFormat } from "@/pyodide/protocol.ts";

const SOUNDFONT_FORMATS: { value: SoundfontFormat; label: string }[] = [
  { value: SoundfontFormat.Sf2, label: "SF2 - works in most players" },
  {
    value: SoundfontFormat.Sf3,
    label: "SF3 - compressed and much smaller, but fewer players read it",
  },
];

// The notes midi2mkcd renders by default (MIDI 23-119)
const NOTE_COUNT = 97;
const DEFAULT_STEP = 3;
// Comma-separated notes and ranges, as midi2mkcd parses them
const NOTES_PATTERN = "\\d{1,3}(-\\d{1,3})?(, ?\\d{1,3}(-\\d{1,3})?)*";
const SAMPLE_RATES = [11025, 22050, 32000, 44100, 48000];

type RenderState =
  | { state: "idle" }
  | { state: "running"; done: number; total: number }
  | {
      state: "done";
      soundfont: Uint8Array<ArrayBuffer>;
      format: SoundfontFormat;
    }
  | { state: "failed"; error: string };

/** Renders instrument parameters as a SoundFont. */
export function SoundfontUI({ ready }: { ready: boolean }): React.ReactNode {
  const [paramsFile, setParamsFile] = React.useState<File | null>(null);
  const [format, setFormat] = React.useState<SoundfontFormat>(
    SoundfontFormat.Sf2,
  );
  // Text, so the field can be empty while the user is typing
  const [step, setStep] = React.useState(String(DEFAULT_STEP));
  const [notes, setNotes] = React.useState("23-119");
  const [rate, setRate] = React.useState(22050);
  const [velocityLayers, setVelocityLayers] = React.useState("1");
  const [volume, setVolume] = React.useState("128");
  const [allowIncomplete, setAllowIncomplete] = React.useState(false);
  const advancedRef = React.useRef<HTMLDetailsElement>(null);
  const [verbose, setVerbose] = React.useState(false);
  const [renderState, setRenderState] = React.useState<RenderState>({
    state: "idle",
  });

  const running = renderState.state === "running";
  const result = renderState.state === "done" ? renderState : null;

  async function render(e: React.SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setRenderState({ state: "running", done: 0, total: 1 });
    try {
      const { soundfont } = await call(
        "buildSoundfont",
        {
          paramsYaml: await paramsFile?.text(),
          format,
          step: Number(step),
          notes,
          rate,
          velocityLayers: Number(velocityLayers),
          volume: Number(volume),
          allowIncomplete,
        },
        {
          verbose,
          onProgress: (done, total) =>
            setRenderState({ state: "running", done, total }),
        },
      );
      setRenderState({ state: "done", soundfont, format });
    } catch (err) {
      console.error("Failed to render SoundFont:", err);
      setRenderState({ state: "failed", error: describeError(err) });
    }
  }

  return (
    <div className="row row-cols-1 row-cols-lg-2 g-3 mb-3">
      <div className="col">
        <div className="card h-100">
          <div className="card-header">Input</div>
          <form className="card-body" onSubmit={render}>
            <div>
              <label
                htmlFor="Soundfont-InstrumentParameters-Input"
                className="form-label"
              >
                Instrument parameters file (optional)
              </label>
              <input
                className="form-control"
                type="file"
                id="Soundfont-InstrumentParameters-Input"
                accept=".yaml,.yml"
                onChange={(e) => setParamsFile(e.target.files?.[0] ?? null)}
              />
              <div className="form-text">
                Leave blank to use the bundled general instrument parameter
                file.
              </div>
            </div>
            <div className="mt-3">
              <label className="form-label" htmlFor="Soundfont-Format-Select">
                SoundFont format
              </label>
              <select
                className="form-select"
                id="Soundfont-Format-Select"
                value={format}
                onChange={(e) => setFormat(e.target.value as SoundfontFormat)}
              >
                {SOUNDFONT_FORMATS.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="mt-3">
              <label htmlFor="Soundfont-Step-Input" className="form-label">
                Note step
              </label>
              <input
                className="form-control"
                type="number"
                id="Soundfont-Step-Input"
                min={1}
                max={NOTE_COUNT}
                required
                value={step}
                onChange={(e) => setStep(e.target.value)}
              />
              <div className="form-text">
                Renders every Nth note and pitch-shifts the others from it. A
                larger step is faster and makes a smaller file, but is less
                accurate.
              </div>
            </div>
            <details
              ref={advancedRef}
              className="mt-3"
              // The browser can't show what's wrong with a field in a closed
              // section, and would silently refuse to submit the form
              onInvalidCapture={() => {
                if (advancedRef.current) {
                  advancedRef.current.open = true;
                }
              }}
            >
              <summary>Advanced options</summary>
              <div className="mt-3">
                <label htmlFor="Soundfont-Notes-Input" className="form-label">
                  MIDI notes
                </label>
                <input
                  className="form-control"
                  type="text"
                  id="Soundfont-Notes-Input"
                  required
                  pattern={NOTES_PATTERN}
                  title="Notes and ranges separated by commas, such as 36-96 or 40,50-60"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
                <div className="form-text">
                  Notes to include, such as 36-96 or 40,50-60. Notes outside
                  23-119 have no pitch in MakeCode Arcade.
                </div>
              </div>
              <div className="mt-3">
                <label className="form-label" htmlFor="Soundfont-Rate-Select">
                  Sample rate
                </label>
                <select
                  className="form-select"
                  id="Soundfont-Rate-Select"
                  value={rate}
                  onChange={(e) => setRate(Number(e.target.value))}
                >
                  {SAMPLE_RATES.map((value) => (
                    <option key={value} value={value}>
                      {value} Hz
                    </option>
                  ))}
                </select>
                <div className="form-text">
                  A higher rate keeps more treble, but makes a larger file.
                </div>
              </div>
              <div className="mt-3">
                <label
                  htmlFor="Soundfont-VelocityLayers-Input"
                  className="form-label"
                >
                  Velocity layers
                </label>
                <input
                  className="form-control"
                  type="number"
                  id="Soundfont-VelocityLayers-Input"
                  min={1}
                  max={127}
                  required
                  value={velocityLayers}
                  onChange={(e) => setVelocityLayers(e.target.value)}
                />
                <div className="form-text">
                  Renders each note at this many velocities, to match MakeCode
                  Arcade's loudness exactly. Multiplies the file size.
                </div>
              </div>
              <div className="mt-3">
                <label htmlFor="Soundfont-Volume-Input" className="form-label">
                  Volume
                </label>
                <input
                  className="form-control"
                  type="number"
                  id="Soundfont-Volume-Input"
                  min={0}
                  max={255}
                  required
                  value={volume}
                  onChange={(e) => setVolume(e.target.value)}
                />
                <div className="form-text">
                  The music.volume() to match. MakeCode Arcade's default is 128.
                </div>
              </div>
              <div className="form-check mt-3">
                <input
                  className="form-check-input"
                  type="checkbox"
                  id="Soundfont-AllowIncomplete-Input"
                  checked={allowIncomplete}
                  onChange={(e) => setAllowIncomplete(e.target.checked)}
                />
                <label
                  className="form-check-label"
                  htmlFor="Soundfont-AllowIncomplete-Input"
                >
                  Skip incomplete or invalid instruments in the parameters file
                </label>
              </div>
            </details>
            <div className="form-check mt-3">
              <input
                className="form-check-input"
                type="checkbox"
                id="Soundfont-Verbose-Input"
                checked={verbose}
                onChange={(e) => setVerbose(e.target.checked)}
              />
              <label
                className="form-check-label"
                htmlFor="Soundfont-Verbose-Input"
              >
                Verbose logging
              </label>
            </div>
            <div className="d-grid mt-3">
              <button
                className="btn btn-primary"
                type="submit"
                disabled={!ready || running}
              >
                {running ? "Rendering..." : "Render SoundFont"}
              </button>
            </div>
          </form>
        </div>
      </div>
      <div className="col">
        <div className="card h-100">
          <div className="card-header">Output</div>
          <div className="card-body">
            {renderState.state === "failed" && (
              <div
                className="alert alert-danger"
                role="alert"
                style={{ whiteSpace: "pre-wrap" }}
              >
                {renderState.error}
              </div>
            )}
            {result && (
              <p className="mb-2">
                SoundFont file size: {formatSize(result.soundfont.length)}
              </p>
            )}
            <div className="d-grid">
              <DownloadButton
                blob={() => new Blob(result ? [result.soundfont] : [])}
                filename={`arcade.${result?.format ?? format}`}
                className="btn btn-primary"
                disabled={!result}
              >
                Download SoundFont
              </DownloadButton>
            </div>
            <div className="form-text">
              Use it in a MIDI editor to hear roughly what MakeCode Arcade will
              play. The instruments are in bank 0 and the drum kit is in bank
              128.
            </div>
            {running && (
              <progress
                className="w-100 mt-3"
                aria-label="Rendering progress"
                value={renderState.done}
                max={renderState.total}
              />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
