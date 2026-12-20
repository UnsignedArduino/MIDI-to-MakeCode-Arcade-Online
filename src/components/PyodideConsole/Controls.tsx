import type * as React from "react";
import { CopyButton } from "@/components/Buttons/CopyButton.tsx";
import type { ConsoleHandle } from "@/components/PyodideConsole/Console.tsx";

type ConsoleRef = React.RefObject<ConsoleHandle | null>;

const buttonClass = "";

/** Copies all console output to the clipboard, with brief feedback. */
export function PyodideConsoleCopyAllButton({
  consoleRef,
  className,
  resetAfterMs,
}: {
  consoleRef: ConsoleRef;
  className?: string;
  resetAfterMs?: number;
}): React.ReactNode {
  return (
    <CopyButton
      text={() => consoleRef.current?.getText() ?? ""}
      className={className ? `${buttonClass} ${className}` : buttonClass}
      resetAfterMs={resetAfterMs}
    >
      Copy all
    </CopyButton>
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
