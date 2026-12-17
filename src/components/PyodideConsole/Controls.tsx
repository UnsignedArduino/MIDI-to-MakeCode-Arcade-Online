import * as React from "react";
import type { ConsoleHandle } from "@/components/PyodideConsole/Console.tsx";

type ConsoleRef = React.RefObject<ConsoleHandle | null>;

const buttonClass = "";

/** Copies all console output to the clipboard, with brief feedback. */
export function PyodideConsoleCopyAllButton({
  consoleRef,
  className,
  resetAfterMs = 1500,
}: {
  consoleRef: ConsoleRef;
  className?: string;
  resetAfterMs?: number;
}): React.ReactNode {
  const [copyState, setCopyState] = React.useState<
    "idle" | "copied" | "failed"
  >("idle");
  const resetTimer = React.useRef<number | undefined>(undefined);

  React.useEffect(() => () => window.clearTimeout(resetTimer.current), []);

  async function copy() {
    const text = consoleRef.current?.getText() ?? "";
    try {
      await navigator.clipboard.writeText(text);
      setCopyState("copied");
    } catch (err) {
      console.error("Failed to copy console output:", err);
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
      className={className ? `${buttonClass} ${className}` : buttonClass}
      onClick={copy}
    >
      {copyState === "copied"
        ? "Copied!"
        : copyState === "failed"
          ? "Copy failed"
          : "Copy all"}
    </button>
  );
}

/** Clears all console output. */
export function PyodideConsoleClearButton({
  consoleRef,
  className,
}: {
  consoleRef: ConsoleRef;
  className?: string;
}): React.ReactNode {
  return (
    <button
      type="button"
      className={className ? `${buttonClass} ${className}` : buttonClass}
      onClick={() => consoleRef.current?.clear()}
    >
      Clear
    </button>
  );
}
