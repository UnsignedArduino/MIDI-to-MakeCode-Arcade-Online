import * as React from "react";

/** Reads text from the clipboard and passes it to `onPaste`, with brief feedback. */
export function PasteButton({
  onPaste,
  children = "Paste",
  className,
  disabled,
  resetAfterMs = 1500,
}: {
  onPaste: (text: string) => void;
  children?: React.ReactNode;
  className?: string;
  disabled?: boolean;
  resetAfterMs?: number;
}): React.ReactNode {
  const [pasteState, setPasteState] = React.useState<
    "idle" | "pasted" | "failed"
  >("idle");
  const resetTimer = React.useRef<number | undefined>(undefined);

  React.useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  async function paste() {
    try {
      onPaste(await navigator.clipboard.readText());
      setPasteState("pasted");
    } catch (err) {
      console.error("Failed to paste text:", err);
      setPasteState("failed");
    }
    window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(
      () => setPasteState("idle"),
      resetAfterMs,
    );
  }

  return (
    <button
      type="button"
      className={className}
      disabled={disabled}
      onClick={paste}
    >
      {pasteState === "pasted"
        ? "Pasted!"
        : pasteState === "failed"
          ? "Paste failed"
          : children}
    </button>
  );
}
