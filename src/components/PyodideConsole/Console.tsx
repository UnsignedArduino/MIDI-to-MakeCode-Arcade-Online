import * as React from "react";
import type { ConsoleStream } from "@/pyodide/protocol.ts";

export type ConsoleHandle = {
  /** Write raw text to the console, interpreting \n, \r and \b like a terminal. */
  write: (text: string, stream: ConsoleStream) => void;
  /** Write text on its own line, starting a new line first if needed. */
  writeLine: (text: string, stream: ConsoleStream) => void;
  /** Remove all lines from the console. */
  clear: () => void;
  /** Get all console output as plain text (stdout and stderr combined). */
  getText: () => string;
};

type ConsoleCell = { ch: string; stream: ConsoleStream };

// A tiny terminal model so carriage returns (\r) overwrite the current line
// the way progress bars expect, instead of just being appended.
class ConsoleBuffer {
  lines: ConsoleCell[][] = [[]];
  col = 0;
  private inEscape = false;

  clear() {
    this.lines = [[]];
    this.col = 0;
    this.inEscape = false;
  }

  static linesToText(lines: ConsoleCell[][]) {
    return lines.map((cells) => cells.map((c) => c.ch).join("")).join("\n");
  }

  get currentLineEmpty() {
    return this.lines[this.lines.length - 1].length === 0;
  }

  write(text: string, stream: ConsoleStream) {
    for (const ch of text) {
      // Skip ANSI escape sequences (e.g. colors / cursor moves).
      if (this.inEscape) {
        if (ch >= "@" && ch <= "~" && ch !== "[") {
          this.inEscape = false;
        }
        continue;
      }
      if (ch === "\x1b") {
        this.inEscape = true;
        continue;
      }
      const line = this.lines[this.lines.length - 1];
      if (ch === "\n") {
        this.lines.push([]);
        this.col = 0;
      } else if (ch === "\r") {
        this.col = 0;
      } else if (ch === "\b") {
        this.col = Math.max(0, this.col - 1);
      } else {
        while (line.length < this.col) {
          line.push({ ch: " ", stream });
        }
        line[this.col] = { ch, stream };
        this.col++;
      }
    }
  }
}

function ConsoleLine({ cells }: { cells: ConsoleCell[] }) {
  // Group consecutive characters from the same stream into one span.
  const spans: { text: string; stream: ConsoleStream }[] = [];
  for (const cell of cells) {
    const last = spans[spans.length - 1];
    if (last && last.stream === cell.stream) {
      last.text += cell.ch;
    } else {
      spans.push({ text: cell.ch, stream: cell.stream });
    }
  }
  return (
    <div>
      {spans.map((s, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: spans have no stable identity
          key={i}
          className={s.stream === "stderr" ? "text-danger" : undefined}
        >
          {s.text}
        </span>
      ))}
      {/* Keep empty lines at full height */}
      {cells.length === 0 && "​"}
    </div>
  );
}

/**
 * How the console renders its output:
 * - `"rich"`: a div styled like a textarea, with stderr shown in red.
 * - `"plain"`: a real read-only textarea. No colors, since a textarea can't
 *   color individual characters.
 */
export type ConsoleVariant = "rich" | "plain";

/**
 * A read-only console that shows stdout and stderr, with support for
 * carriage-return progress bars.
 *
 * Write to it through the imperative handle passed via `ref`.
 */
export function PyodideConsole({
  ref,
  height = "15rem",
  variant = "rich",
}: {
  ref?: React.Ref<ConsoleHandle>;
  height?: string;
  variant?: ConsoleVariant;
}): React.ReactNode {
  const buffer = React.useRef(new ConsoleBuffer());
  const el = React.useRef<HTMLElement | null>(null);
  const setEl = React.useCallback((node: HTMLElement | null) => {
    el.current = node;
  }, []);
  const [lines, setLines] = React.useState<ConsoleCell[][]>([[]]);
  const renderScheduled = React.useRef(false);
  const stickToBottom = React.useRef(true);

  // Output may arrive one character at a time, so coalesce re-renders to at
  // most once per animation frame.
  const scheduleRender = React.useCallback(() => {
    if (renderScheduled.current) {
      return;
    }
    renderScheduled.current = true;
    requestAnimationFrame(() => {
      renderScheduled.current = false;
      setLines(buffer.current.lines.map((l) => l.slice()));
    });
  }, []);

  React.useImperativeHandle(
    ref,
    () => ({
      write(text, stream) {
        buffer.current.write(text, stream);
        scheduleRender();
      },
      writeLine(text, stream) {
        const prefix = buffer.current.currentLineEmpty ? "" : "\n";
        buffer.current.write(`${prefix}${text}\n`, stream);
        scheduleRender();
      },
      clear() {
        buffer.current.clear();
        stickToBottom.current = true;
        scheduleRender();
      },
      getText() {
        // Read from the buffer rather than rendered state, so output that
        // hasn't been painted yet is included.
        return ConsoleBuffer.linesToText(buffer.current.lines);
      },
    }),
    [scheduleRender],
  );

  // Auto-scroll to the bottom when new output arrives, unless the user has
  // scrolled up to read earlier output.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-run when the output or the rendered element changes
  React.useLayoutEffect(() => {
    const node = el.current;
    if (node && stickToBottom.current) {
      node.scrollTop = node.scrollHeight;
    }
  }, [lines, variant]);

  const onScroll = (e: React.UIEvent<HTMLElement>) => {
    const node = e.currentTarget;
    stickToBottom.current =
      node.scrollHeight - node.scrollTop - node.clientHeight < 4;
  };

  const className = "form-control font-monospace small";
  const style: React.CSSProperties = {
    height,
    overflowY: "auto",
    whiteSpace: "pre",
    overflowX: "auto",
  };

  if (variant === "plain") {
    const text = ConsoleBuffer.linesToText(lines);
    return (
      <textarea
        ref={setEl}
        className={className}
        style={{ ...style, resize: "none" }}
        value={text}
        readOnly
        wrap="off"
        aria-live="polite"
        onScroll={onScroll}
      />
    );
  }

  return (
    <div
      ref={setEl}
      className={className}
      style={style}
      role="log"
      aria-live="polite"
      onScroll={onScroll}
    >
      {lines.map((cells, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: lines are positional
        <ConsoleLine key={i} cells={cells} />
      ))}
    </div>
  );
}
