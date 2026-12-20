import * as React from "react";
import { CopyButton } from "@/components/Buttons/CopyButton.tsx";
import { Link } from "@/components/Link.tsx";
import {
  MAKECODE_EMBED_URL,
  playInVisualizer,
  VISUALIZER_REPO_URL,
} from "@/lib/makecode.ts";

type VisualizerState =
  | { state: "loading" }
  | { state: "started" }
  | { state: "failed"; error: string };

/**
 * Plays a song in Song-Visualizer, in an embedded MakeCode Arcade editor. It
 * starts when mounted; unmount it to stop it.
 */
export function Visualizer({
  song,
  title,
  onClose,
}: {
  /** Converted code in `code_extra` format. */
  song: string;
  title: string;
  onClose: () => void;
}): React.ReactNode {
  const [visualizerState, setVisualizerState] = React.useState<VisualizerState>(
    { state: "loading" },
  );
  const frameRef = React.useRef<HTMLIFrameElement>(null);

  React.useEffect(() => {
    const frame = frameRef.current;
    if (!frame) {
      return;
    }
    const controller = new AbortController();
    // Set here rather than in the JSX, so the editor always loads after
    // playInVisualizer starts listening to it
    frame.src = MAKECODE_EMBED_URL;
    playInVisualizer(frame, song, title, controller.signal).then(
      () => setVisualizerState({ state: "started" }),
      (err) => {
        if (controller.signal.aborted) {
          return;
        }
        console.error("Failed to open the visualizer:", err);
        const error = err instanceof Error ? err.message : String(err);
        setVisualizerState({ state: "failed", error });
      },
    );
    return () => controller.abort();
  }, [song, title]);

  async function enterFullscreen() {
    try {
      await frameRef.current?.requestFullscreen();
    } catch (err) {
      console.error("Failed to enter full screen:", err);
    }
  }

  return (
    <div className="mt-3">
      <div className="d-flex justify-content-between align-items-center mb-2">
        <span role="status">
          {visualizerState.state === "loading" && (
            <>
              <span className="spinner-border spinner-border-sm me-2" />
              Loading MakeCode Arcade...
            </>
          )}
          {visualizerState.state === "started" && (
            <>
              Press B (<kbd>Enter</kbd> or <kbd>E</kbd>) to switch between the
              notes, the track map of instruments, and the lyrics if the song
              has any. If the keys do nothing, click the visualizer first.
            </>
          )}
        </span>
        <span className="flex-shrink-0 ms-3">
          {document.fullscreenEnabled && (
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary me-2"
              onClick={enterFullscreen}
            >
              Full screen
            </button>
          )}
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            onClick={onClose}
          >
            Close visualizer
          </button>
        </span>
      </div>
      {visualizerState.state === "failed" && (
        <div className="alert alert-danger" role="alert">
          Couldn't open the visualizer: {visualizerState.error}.
        </div>
      )}
      <iframe
        ref={frameRef}
        className="w-100 border rounded d-block"
        style={{ aspectRatio: "3 / 2", maxHeight: "85vh" }}
        title="Song visualizer in MakeCode Arcade"
        allow="autoplay; fullscreen"
      />
      <div className="form-text">
        Not playing?{" "}
        <CopyButton
          text={song}
          className="btn btn-link btn-sm p-0 align-baseline"
        >
          Copy the song's constants
        </CopyButton>{" "}
        and use them to replace the ones at the top of{" "}
        <Link href={VISUALIZER_REPO_URL} openInNewTab>
          Song-Visualizer
        </Link>{" "}
        yourself in a new MakeCode Arcade project.
      </div>
    </div>
  );
}
