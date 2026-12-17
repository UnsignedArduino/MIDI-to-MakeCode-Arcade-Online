import { loadPyodide, type PyodideInterface, version } from "pyodide";

type ConsoleStream = "stdout" | "stderr";

// Decode raw bytes as they arrive (streaming, so multi-byte UTF-8 characters
// split across calls are handled) and forward them immediately. No line
// buffering, so carriage returns used by progress bars come through as-is.
function makeRawHandler(stream: ConsoleStream) {
  const decoder = new TextDecoder("utf-8");
  const byte = new Uint8Array(1);
  return (charCode: number) => {
    byte[0] = charCode;
    const text = decoder.decode(byte, { stream: true });
    if (text) {
      self.postMessage({ type: stream, text });
    }
  };
}

async function initPyodide(): Promise<PyodideInterface> {
  const py = await loadPyodide({
    indexURL: `https://cdn.jsdelivr.net/pyodide/v${version}/full/`,
  });
  // isatty makes Python line-buffer / flush like a terminal and makes
  // progress bar libraries render as they would in a real console.
  py.setStdout({ raw: makeRawHandler("stdout"), isatty: true });
  py.setStderr({ raw: makeRawHandler("stderr"), isatty: true });
  await py.loadPackage("micropip");
  // const micropip = py.pyimport("micropip");
  // await micropip.install("midi2mkcd"); // or "midi2mkcd==1.2.3" to pin
  return py;
}

const pyodide = initPyodide();
pyodide.then(
  () => self.postMessage({ type: "ready" }),
  (e) => self.postMessage({ type: "fatal", error: String(e) }),
);

self.onmessage = async (e: MessageEvent<{ id: number }>) => {
  const { id } = e.data;
  console.log("Received message from main thread:", e.data);
  try {
    const py = await pyodide;
    const result = await py.runPythonAsync(`
import sys
import time

print("Hello, world!")
print("This goes to stderr", file=sys.stderr)

total = 30
for i in range(total + 1):
    filled = i * 20 // total
    bar = "#" * filled + "-" * (20 - filled)
    sys.stderr.write(f"\\rProgress: [{bar}] {i}/{total}")
    sys.stderr.flush()
    time.sleep(0.05)
sys.stderr.write("\\n")

print("Done!")

1+2
`);
    console.log("Python execution succeeded");
    console.log("result:", result);
    self.postMessage({
      type: "result",
      id,
      result: result?.toJs?.() ?? result,
    });
  } catch (err) {
    self.postMessage({ type: "error", id, error: String(err) });
  }
};
