import { loadPyodide, type PyodideInterface, version } from "pyodide";

async function initPyodide(): Promise<PyodideInterface> {
  const py = await loadPyodide({
    indexURL: `https://cdn.jsdelivr.net/pyodide/v${version}/full/`,
  });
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
print("Hello, world!")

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
