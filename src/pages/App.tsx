import * as React from "react";
import { Console, type ConsoleHandle } from "@/components/Console.tsx";
import { Link } from "@/components/Link.tsx";
import { pyodideWorker } from "@/pyodideWorker.ts";

export const Status = {
  Loading: "loading",
  Ready: "ready",
} as const;

export type Status = (typeof Status)[keyof typeof Status];

function App() {
  const [status, setStatus] = React.useState<Status>(Status.Loading);
  const consoleRef = React.useRef<ConsoleHandle>(null);

  React.useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      const m = e.data;
      if (m.type === "ready") {
        setStatus(Status.Ready);
      } else if (m.type === "stdout" || m.type === "stderr") {
        consoleRef.current?.write(m.text, m.type);
      } else if (m.type === "error" || m.type === "fatal") {
        consoleRef.current?.writeLine(m.error, "stderr");
      }
    };
    pyodideWorker.addEventListener("message", onMsg);
    return () => {
      pyodideWorker.removeEventListener("message", onMsg);
    };
  }, []);

  async function testPyodide() {
    console.log("Testing Pyodide...");
    pyodideWorker.postMessage({ id: 0 });
  }

  return (
    <main>
      <div className="container mt-3">
        <h1>MIDI to MakeCode Arcade Online</h1>
        <p>
          Convert a MIDI file into a MakeCode Arcade song right in your browser
          with{" "}
          <Link
            href="https://github.com/UnsignedArduino/MIDI-to-MakeCode-Arcade"
            openInNewTab
          >
            MIDI-to-MakeCode-Arcade
          </Link>{" "}
          running on{" "}
          <Link href="https://pyodide.org/" openInNewTab>
            Pyodide
          </Link>
          .
        </p>
        {status === Status.Loading && (
          <div className="alert alert-info">
            <span className="spinner-border spinner-border-sm me-2" />
            Loading Python...
          </div>
        )}
        {status === Status.Ready && (
          <div className="alert alert-success">
            <span className="me-2">Python is ready!</span>
          </div>
        )}

        <div className="container px-0">
          <div className="row mb-3">
            <div className="col">
              <button
                type="button"
                className="btn btn-primary"
                onClick={testPyodide}
              >
                Test
              </button>
            </div>
          </div>
          <div className="row mb-3">
            <div className="col">
              <div className="card">
                <div className="card-header">Console (stdout + stderr)</div>
                <div className="card-body">
                  <Console ref={consoleRef} />
                </div>
              </div>
            </div>
          </div>
        </div>
        <p>
          Website source code on{" "}
          <Link
            href="https://github.com/UnsignedArduino/MIDI-to-MakeCode-Arcade-Online"
            openInNewTab
          >
            GitHub
          </Link>
          .
        </p>
      </div>
    </main>
  );
}

export default App;
