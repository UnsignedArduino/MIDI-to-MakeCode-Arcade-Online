import * as React from "react";

/**
 * Downloads a blob as a file, with brief feedback. Pass a function as `blob` to
 * build it at click time; it may be async.
 */
export function DownloadButton({
  blob,
  filename,
  children = "Download",
  className,
  disabled,
  resetAfterMs = 1500,
}: {
  blob: Blob | (() => Blob | Promise<Blob>);
  filename: string;
  children?: React.ReactNode;
  className?: string;
  disabled?: boolean;
  resetAfterMs?: number;
}): React.ReactNode {
  const [downloadState, setDownloadState] = React.useState<
    "idle" | "preparing" | "downloaded" | "failed"
  >("idle");
  const resetTimer = React.useRef<number | undefined>(undefined);

  React.useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  async function download() {
    window.clearTimeout(resetTimer.current);
    try {
      let data = typeof blob === "function" ? blob() : blob;
      if (data instanceof Promise) {
        setDownloadState("preparing");
        data = await data;
      }
      const url = URL.createObjectURL(data);
      // Revoking right away can cancel the download in some browsers. This is
      // deliberately not cleared on unmount, or the URL would leak.
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      link.click();
      setDownloadState("downloaded");
    } catch (err) {
      console.error("Failed to download file:", err);
      setDownloadState("failed");
    }
    window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(
      () => setDownloadState("idle"),
      resetAfterMs,
    );
  }

  return (
    <button
      type="button"
      className={className}
      disabled={disabled || downloadState === "preparing"}
      onClick={download}
    >
      {downloadState === "preparing"
        ? "Preparing..."
        : downloadState === "downloaded"
          ? "Downloaded!"
          : downloadState === "failed"
            ? "Download failed"
            : children}
    </button>
  );
}
