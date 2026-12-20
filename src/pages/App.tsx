import * as React from "react";
import { Link } from "@/components/Link.tsx";
import { ConvertUI } from "@/components/OperationUIs/ConvertUI.tsx";
import { RecoverUI } from "@/components/OperationUIs/Recover.tsx";
import {
  type ConsoleHandle,
  PyodideConsole,
} from "@/components/PyodideConsole/Console.tsx";
import {
  PyodideConsoleClearButton,
  PyodideConsoleCopyAllButton,
} from "@/components/PyodideConsole/Controls.tsx";
import {
  getWorkerStatus,
  subscribeToOutput,
  subscribeToWorkerStatus,
} from "@/pyodideWorker.ts";

function App() {
  const status = React.useSyncExternalStore(
    subscribeToWorkerStatus,
    getWorkerStatus,
  );
  const consoleRef = React.useRef<ConsoleHandle>(null);

  React.useEffect(
    () =>
      subscribeToOutput((text, stream) =>
        consoleRef.current?.write(text, stream),
      ),
    [],
  );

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
        {status.state === "loading" && (
          <div className="alert alert-info">
            <span className="spinner-border spinner-border-sm me-2" />
            Loading Python...
          </div>
        )}
        {status.state === "ready" && (
          <div className="alert alert-success">
            <span className="me-2">Python is ready!</span>
          </div>
        )}
        {status.state === "failed" && (
          <div className="alert alert-danger" role="alert">
            Failed to load Python: {status.error}. Reload the page to try again.
          </div>
        )}

        <ConvertUI ready={status.state === "ready"} />
        <RecoverUI ready={status.state === "ready"} />
        <div className="card mb-3">
          <div className="card-header d-flex justify-content-between align-items-center">
            <span>Console (Pyodide stdout + stderr)</span>
            <span>
              <PyodideConsoleCopyAllButton
                className="btn btn-sm btn-outline-secondary me-2"
                consoleRef={consoleRef}
              />
              <PyodideConsoleClearButton
                className="btn btn-sm btn-outline-secondary"
                consoleRef={consoleRef}
              />
            </span>
          </div>
          <div className="card-body">
            <PyodideConsole ref={consoleRef} />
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
