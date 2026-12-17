export const pyodideWorker = new Worker(
  new URL("./pyodide.worker.ts", import.meta.url),
  {
    type: "module",
  },
);
