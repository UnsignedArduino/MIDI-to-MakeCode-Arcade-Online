import * as React from "react";
import { DownloadButton } from "@/components/Buttons/DownloadButton.tsx";
import { Visualizer } from "@/components/OperationUIs/ConvertUI/Visualizer.tsx";
import { call, describeError } from "@/pyodide/client.ts";
import { AudioFormat, type OutputFormat } from "@/pyodide/protocol.ts";

const AUDIO_FORMATS: { value: AudioFormat; label: string; mime: string }[] = [
  { value: AudioFormat.Wav, label: "WAV", mime: "audio/wav" },
  { value: AudioFormat.Flac, label: "FLAC", mime: "audio/flac" },
  { value: AudioFormat.Ogg, label: "Ogg Vorbis", mime: "audio/ogg" },
  { value: AudioFormat.Opus, label: "Ogg Opus", mime: "audio/ogg" },
  { value: AudioFormat.Mp3, label: "MP3", mime: "audio/mpeg" },
];

type RenderState =
  | { state: "idle" }
  | { state: "running"; done: number; total: number }
  | { state: "done"; wav: Uint8Array<ArrayBuffer> }
  | { state: "failed"; error: string };

/**
 * Previews a converted song. Give it a new `key` for each conversion, so it
 * never shows the audio or visualizer of an earlier song.
 */
export function PreviewCard({
  code,
  filename,
  verbose,
}: {
  /** The converted code, or null if there is nothing to preview. */
  code: Record<OutputFormat, string> | null;
  /** Name for downloaded files, without an extension. */
  filename: string;
  verbose: boolean;
}): React.ReactNode {
  const [renderState, setRenderState] = React.useState<RenderState>({
    state: "idle",
  });
  const [format, setFormat] = React.useState<AudioFormat>(AudioFormat.Wav);
  const [encodeError, setEncodeError] = React.useState<string | null>(null);
  const [visualizerOpen, setVisualizerOpen] = React.useState(false);
  const audioRef = React.useRef<HTMLAudioElement>(null);

  const running = renderState.state === "running";
  const wav = renderState.state === "done" ? renderState.wav : null;

  React.useEffect(() => {
    const audio = audioRef.current;
    if (!wav || !audio) {
      return;
    }
    const url = URL.createObjectURL(new Blob([wav], { type: "audio/wav" }));
    audio.src = url;
    return () => {
      // Removing a playing element from the page doesn't stop it
      audio.pause();
      URL.revokeObjectURL(url);
    };
  }, [wav]);

  async function render() {
    if (!code) {
      return;
    }
    setEncodeError(null);
    setRenderState({ state: "running", done: 0, total: 1 });
    try {
      const { audio } = await call(
        "renderAudio",
        { song: code.hex },
        {
          verbose,
          onProgress: (done, total) =>
            setRenderState({ state: "running", done, total }),
        },
      );
      setRenderState({ state: "done", wav: audio });
    } catch (err) {
      console.error("Failed to render audio:", err);
      setRenderState({ state: "failed", error: describeError(err) });
    }
  }

  async function encode(wav: Uint8Array<ArrayBuffer>): Promise<Blob> {
    setEncodeError(null);
    const type = AUDIO_FORMATS.find(({ value }) => value === format)?.mime;
    if (format === AudioFormat.Wav) {
      return new Blob([wav], { type });
    }
    try {
      const { audio } = await call("encodeAudio", { wav, format }, { verbose });
      return new Blob([audio], { type });
    } catch (err) {
      setEncodeError(describeError(err));
      throw err;
    }
  }

  const error =
    renderState.state === "failed" ? renderState.error : encodeError;

  return (
    <div className="card mb-3">
      <div className="card-header">Preview</div>
      <div className="card-body">
        {error && (
          <div
            className="alert alert-danger"
            role="alert"
            style={{ whiteSpace: "pre-wrap" }}
          >
            {error}
          </div>
        )}
        {wav && (
          <div className="d-flex flex-wrap align-items-center gap-2 mb-2">
            {/* biome-ignore lint/a11y/useMediaCaption: it's the user's own song */}
            <audio
              ref={audioRef}
              className="flex-grow-1"
              aria-label="Rendered song"
              controls
            />
            <div className="input-group w-auto">
              <select
                className="form-select"
                aria-label="Audio download format"
                value={format}
                onChange={(e) => setFormat(e.target.value as AudioFormat)}
              >
                {AUDIO_FORMATS.map(({ value, label }) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <DownloadButton
                blob={() => encode(wav)}
                filename={`${filename}.${format}`}
                className="btn btn-primary"
              >
                Download audio
              </DownloadButton>
            </div>
          </div>
        )}
        <div className="d-flex flex-wrap gap-2">
          {!wav && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={!code || running}
              onClick={render}
            >
              {running ? "Rendering..." : "Render audio"}
            </button>
          )}
          {!visualizerOpen && (
            <button
              type="button"
              className="btn btn-outline-primary"
              disabled={!code}
              onClick={() => setVisualizerOpen(true)}
            >
              Open visualizer
            </button>
          )}
        </div>
        {running && (
          <progress
            className="w-100 mt-3"
            aria-label="Rendering progress"
            value={renderState.done}
            max={renderState.total}
          />
        )}
        <div className="form-text">
          {code
            ? "Rendered audio sounds like the MakeCode Arcade simulator. The visualizer plays the song in MakeCode Arcade itself, which loads from arcade.makecode.com."
            : "Convert a song to hear it here."}
        </div>
        {code && visualizerOpen && (
          <Visualizer
            song={code.code_extra}
            title={filename}
            onClose={() => setVisualizerOpen(false)}
          />
        )}
      </div>
    </div>
  );
}
