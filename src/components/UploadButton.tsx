import * as React from "react";

/** Opens a file picker and passes the chosen file's text to `onUpload`, with brief feedback. */
export function UploadButton({
  onUpload,
  accept,
  children = "Upload",
  className,
  disabled,
  resetAfterMs = 1500,
}: {
  onUpload: (text: string) => void;
  accept?: string;
  children?: React.ReactNode;
  className?: string;
  disabled?: boolean;
  resetAfterMs?: number;
}): React.ReactNode {
  const [uploadState, setUploadState] = React.useState<
    "idle" | "uploaded" | "failed"
  >("idle");
  const inputRef = React.useRef<HTMLInputElement>(null);
  const resetTimer = React.useRef<number | undefined>(undefined);

  React.useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    // Without this, choosing the same file again wouldn't fire a change event
    e.target.value = "";
    if (!file) {
      return;
    }
    try {
      onUpload(await file.text());
      setUploadState("uploaded");
    } catch (err) {
      console.error("Failed to read file:", err);
      setUploadState("failed");
    }
    window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(
      () => setUploadState("idle"),
      resetAfterMs,
    );
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        hidden
        accept={accept}
        onChange={upload}
      />
      <button
        type="button"
        className={className}
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        {uploadState === "uploaded"
          ? "Uploaded!"
          : uploadState === "failed"
            ? "Upload failed"
            : children}
      </button>
    </>
  );
}
