import {
  type ConsoleStream,
  ErrorKind,
  type OperationName,
  type OperationParams,
  type OperationResult,
  type RequestMessage,
  type WorkerMessage,
} from "@/protocol.ts";

/** Whether the worker has loaded Python and midi2mkcd. */
export type WorkerStatus =
  | { state: "loading" }
  | { state: "ready" }
  | { state: "failed"; error: string };

/** An operation failed. See `ErrorKind` for what `kind` means. */
export class OperationError extends Error {
  readonly kind: ErrorKind;

  constructor(kind: ErrorKind, message: string) {
    super(message);
    this.name = "OperationError";
    this.kind = kind;
  }
}

/** A message to show the user for anything `call` rejects with. */
export function describeError(err: unknown): string {
  if (err instanceof OperationError && err.kind === ErrorKind.Input) {
    return err.message;
  }
  const message = err instanceof Error ? err.message : String(err);
  return `Something went wrong: ${message}. The console may have more details.`;
}

export type ProgressHandler = (done: number, total: number) => void;

type PendingCall = {
  resolve: (result: OperationResult<OperationName>) => void;
  reject: (error: OperationError) => void;
  onProgress?: ProgressHandler;
};

type OutputListener = (text: string, stream: ConsoleStream) => void;

const worker = new Worker(new URL("./pyodide.worker.ts", import.meta.url), {
  type: "module",
});

let status: WorkerStatus = { state: "loading" };
let nextId = 0;
const pendingCalls = new Map<number, PendingCall>();
const statusListeners = new Set<() => void>();
const outputListeners = new Set<OutputListener>();

function setStatus(newStatus: WorkerStatus) {
  status = newStatus;
  for (const listener of statusListeners) {
    listener();
  }
}

function takePendingCall(id: number): PendingCall | undefined {
  const pending = pendingCalls.get(id);
  pendingCalls.delete(id);
  return pending;
}

worker.addEventListener("message", (e: MessageEvent<WorkerMessage>) => {
  const m = e.data;
  switch (m.type) {
    case "ready":
      setStatus({ state: "ready" });
      break;
    case "fatal":
      setStatus({ state: "failed", error: m.error });
      break;
    case "stdout":
    case "stderr":
      for (const listener of outputListeners) {
        listener(m.text, m.type);
      }
      break;
    case "progress":
      pendingCalls.get(m.id)?.onProgress?.(m.done, m.total);
      break;
    case "result":
      takePendingCall(m.id)?.resolve(m.result);
      break;
    case "error":
      takePendingCall(m.id)?.reject(new OperationError(m.kind, m.error));
      break;
  }
});

// The worker script itself failed (e.g. it couldn't be downloaded), so nothing
// will answer the pending calls.
worker.addEventListener("error", (e) => {
  const error = e.message || "The Python worker failed to load";
  setStatus({ state: "failed", error });
  for (const pending of pendingCalls.values()) {
    pending.reject(new OperationError(ErrorKind.Internal, error));
  }
  pendingCalls.clear();
});

export function getWorkerStatus(): WorkerStatus {
  return status;
}

/** Call `listener` when the status changes. Returns an unsubscribe function. */
export function subscribeToWorkerStatus(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => statusListeners.delete(listener);
}

/** Listen to Python's stdout and stderr. Returns an unsubscribe function. */
export function subscribeToOutput(listener: OutputListener): () => void {
  outputListeners.add(listener);
  return () => outputListeners.delete(listener);
}

/**
 * Run an operation in the worker. Calls made while Python is still loading wait
 * for it.
 *
 * Rejects with an `OperationError` if the operation fails.
 */
export function call<K extends OperationName>(
  operation: K,
  params: OperationParams<K>,
  {
    onProgress,
    verbose = false,
  }: { onProgress?: ProgressHandler; verbose?: boolean } = {},
): Promise<OperationResult<K>> {
  return new Promise((resolve, reject) => {
    const id = nextId++;
    pendingCalls.set(id, {
      // The worker answers a request with the result of its own operation
      resolve: (result) => resolve(result as OperationResult<K>),
      reject,
      onProgress,
    });
    const request: RequestMessage<K> = { id, operation, params, verbose };
    worker.postMessage(request);
  });
}
