import * as React from "react";

/**
 * Copies text to the clipboard, with brief feedback. Pass a function as `text`
 * to read it at click time, e.g. from a ref.
 */
export function CopyButton({
  text,
  children = "Copy",
  className,
  disabled,
  resetAfterMs = 1500,
}: {
  text: string | (() => string);
  children?: React.ReactNode;
  className?: string;
  disabled?: boolean;
  resetAfterMs?: number;
}): React.ReactNode {
  const [copyState, setCopyState] = React.useState<
    "idle" | "copied" | "failed"
  >("idle");
  const resetTimer = React.useRef<number | undefined>(undefined);

  React.useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(
        typeof text === "function" ? text() : text,
      );
      setCopyState("copied");
    } catch (err) {
      console.error("Failed to copy text:", err);
      setCopyState("failed");
    }
    window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(
      () => setCopyState("idle"),
      resetAfterMs,
    );
  }

  return (
    <button
      type="button"
      className={className}
      disabled={disabled}
      onClick={copy}
    >
      {copyState === "copied"
        ? "Copied!"
        : copyState === "failed"
          ? "Copy failed"
          : children}
    </button>
  );
}
