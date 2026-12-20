import { loadPyodide, version } from "pyodide";
import type { PyCallable, PyDict } from "pyodide/ffi";
import bridgeSource from "@/pyodide/bridge.py?raw";
import {
  type ConsoleStream,
  ErrorKind,
  type OperationName,
  type OperationResult,
  type RequestMessage,
  type WorkerMessage,
} from "@/pyodide/protocol.ts";

const MIDI2MKCD_VERSION = "0.2.0";

// Pyodide packages to load the first time an operation needs them, on top of
// what midi2mkcd itself depends on.
const OPERATION_PACKAGES: Record<OperationName, string[]> = {
  convert: [],
  recoverMidi: [],
  renderAudio: ["numpy"],
  encodeAudio: ["numpy", "soundfile"],
  buildSoundfont: ["numpy", "soundfile"],
};

// Rendering reports progress for every note, far more often than is visible
const PROGRESS_INTERVAL_MS = 50;

// What `run` in bridge.py returns
type BridgeResponse =
  | { result: OperationResult<OperationName> }
  | { kind: ErrorKind; error: string };

function post(message: WorkerMessage, transfer: Transferable[] = []) {
  self.postMessage(message, { transfer });
}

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
      post({ type: stream, text });
    }
  };
}

async function initPyodide() {
  const py = await loadPyodide({
    indexURL: `https://cdn.jsdelivr.net/pyodide/v${version}/full/`,
  });
  // isatty makes Python line-buffer / flush like a terminal and makes
  // progress bar libraries render as they would in a real console.
  py.setStdout({ raw: makeRawHandler("stdout"), isatty: true });
  py.setStderr({ raw: makeRawHandler("stderr"), isatty: true });
  await py.loadPackage("micropip");
  const micropip = py.pyimport("micropip");
  await micropip.install(`midi2mkcd==${MIDI2MKCD_VERSION}`);
  micropip.destroy();
  // A real module rather than runPython, so tracebacks show its source lines.
  // Pyodide's home directory is the working directory, which is on sys.path.
  py.FS.writeFile("bridge.py", bridgeSource);
  const run: PyCallable = py.pyimport("bridge.run");
  return { py, run };
}

const pyodide = initPyodide();
pyodide.then(
  () => post({ type: "ready" }),
  (e) => post({ type: "fatal", error: String(e) }),
);

async function handleRequest({
  id,
  operation,
  params,
  verbose,
}: RequestMessage) {
  const { py, run } = await pyodide;
  const packages = OPERATION_PACKAGES[operation];
  if (packages.length > 0) {
    await py.loadPackage(packages);
  }

  let lastProgress = Number.NEGATIVE_INFINITY;
  const onProgress = (done: number, total: number) => {
    const now = performance.now();
    if (done === total || now - lastProgress >= PROGRESS_INTERVAL_MS) {
      lastProgress = now;
      post({ type: "progress", id, done, total });
    }
  };
  const pyParams: PyDict = py.toPy(params);
  let response: BridgeResponse;
  try {
    const pyResponse: PyDict = run(operation, pyParams, onProgress, verbose);
    try {
      response = pyResponse.toJs({
        dict_converter: Object.fromEntries,
        create_pyproxies: false,
      });
    } finally {
      pyResponse.destroy();
    }
  } finally {
    pyParams.destroy();
  }

  if ("error" in response) {
    post({ type: "error", id, ...response });
    return;
  }
  // toJs copied any bytes out of Python's memory, so they can be moved to the
  // main thread instead of being copied again.
  const transfer = Object.values(response.result)
    .filter((value) => value instanceof Uint8Array)
    .map((value) => value.buffer);
  post({ type: "result", id, result: response.result }, transfer);
}

self.onmessage = async (e: MessageEvent<RequestMessage>) => {
  try {
    await handleRequest(e.data);
  } catch (err) {
    post({
      type: "error",
      id: e.data.id,
      kind: ErrorKind.Internal,
      error: String(err),
    });
  }
};
