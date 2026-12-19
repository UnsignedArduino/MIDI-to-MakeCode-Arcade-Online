import * as React from "react";
import { CopyButton } from "@/components/CopyButton.tsx";
import { Link } from "@/components/Link.tsx";
import {
  type ConsoleHandle,
  PyodideConsole,
} from "@/components/PyodideConsole/Console.tsx";
import {
  PyodideConsoleClearButton,
  PyodideConsoleCopyAllButton,
} from "@/components/PyodideConsole/Controls.tsx";
import { pyodideWorker } from "@/pyodideWorker.ts";

const Status = {
  Loading: "loading",
  Ready: "ready",
} as const;

type Status = (typeof Status)[keyof typeof Status];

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
              <div className="card">
                <div className="card-header">Input</div>
                <div className="card-body">
                  <div>
                    <label htmlFor="Convert-MIDI-Input" className="form-label">
                      MIDI file
                    </label>
                    <input
                      className="form-control"
                      type="file"
                      id="Convert-MIDI-Input"
                      accept=".mid,.midi,audio/midi"
                      required
                    />
                  </div>
                  <div className="mt-3">
                    <label
                      htmlFor="Convert-InstrumentParameters-Input"
                      className="form-label"
                    >
                      Instrument parameters file (optional)
                    </label>
                    <input
                      className="form-control"
                      type="file"
                      id="Convert-InstrumentParameters-Input"
                      accept=".yaml,.yml"
                    />
                    <div className="form-text">
                      Leave blank to use the bundled general instrument
                      parameter file.
                    </div>
                  </div>
                  <div className="mt-3">
                    <label
                      className="form-label"
                      htmlFor="Convert-OutputFormat-Select"
                    >
                      Output format
                    </label>
                    <select
                      className="form-select"
                      id="Convert-OutputFormat-Select"
                    >
                      <option selected value="1">
                        hex - just the hex`...` literal
                      </option>
                      <option value="2">
                        code - a statement that plays the song
                      </option>
                      <option value="3">
                        code_extra - constants for Song-Visualizer
                      </option>
                    </select>
                  </div>
                  <div className="form-check mt-3">
                    <input
                      className="form-check-input"
                      type="checkbox"
                      value=""
                      id="Convert-Verbose-Input"
                    />
                    <label
                      className="form-check-label"
                      htmlFor="Convert-Verbose-Input"
                    >
                      Verbose logging
                    </label>
                  </div>
                  <div className="d-grid mt-3">
                    <button className="btn btn-primary" type="button">
                      Convert
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="row mb-3">
            <div className="col">
              <div className="card">
                <div className="card-header d-flex justify-content-between align-items-center">
                  <span>Output</span>
                  <span>
                    <CopyButton
                      text={""}
                      className="btn btn-sm btn-outline-secondary"
                    >
                      Copy all
                    </CopyButton>
                  </span>
                </div>
                <div className="card-body">
                  <div>
                    <label
                      htmlFor="Convert-Code-Output"
                      className="form-label"
                      hidden
                      aria-hidden
                    >
                      Output code
                    </label>
                    <textarea
                      className="form-control font-monospace"
                      id="Convert-Code-Output"
                      rows={10}
                      readOnly
                      placeholder="Converted code will appear here. Paste it into a MakeCode Arcade project's JavaScript view."
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
          <div className="row mb-3">
            <div className="col">
              <div className="card">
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
