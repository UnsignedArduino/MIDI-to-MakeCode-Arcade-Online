/**
 * Messages between the website and the Pyodide worker.
 *
 * To add an operation, add it to `Operations` here, to `OPERATION_PACKAGES` in
 * `worker.ts`, and to `OPERATIONS` in `bridge.py`. The shapes here must
 * match what `bridge.py` reads and returns.
 */

export const OutputFormat = {
  Hex: "hex",
  Code: "code",
  CodeExtra: "code_extra",
} as const;

export type OutputFormat = (typeof OutputFormat)[keyof typeof OutputFormat];

export const AudioFormat = {
  Wav: "wav",
  Flac: "flac",
  Ogg: "ogg",
  Opus: "opus",
  Mp3: "mp3",
} as const;

export type AudioFormat = (typeof AudioFormat)[keyof typeof AudioFormat];

export const SoundfontFormat = {
  Sf2: "sf2",
  Sf3: "sf3",
} as const;

export type SoundfontFormat =
  (typeof SoundfontFormat)[keyof typeof SoundfontFormat];

type InstrumentParams = {
  /** Instrument parameters as YAML text. Default: the bundled parameters. */
  paramsYaml?: string;
};

export type Operations = {
  /** Convert a MIDI file to MakeCode Arcade code, in every output format. */
  convert: {
    params: InstrumentParams & { midi: Uint8Array };
    result: { code: Record<OutputFormat, string>; warnings: string[] };
  };
  /** Turn converted code back into a MIDI file (lossy). */
  recoverMidi: {
    params: InstrumentParams & { song: string };
    result: { midi: Uint8Array<ArrayBuffer> };
  };
  /** Render converted code to a WAV file, as the simulator plays it. */
  renderAudio: {
    params: { song: string };
    result: { audio: Uint8Array<ArrayBuffer> };
  };
  /** Encode a WAV file from `renderAudio` in a compressed format. */
  encodeAudio: {
    params: { wav: Uint8Array; format: Exclude<AudioFormat, "wav"> };
    result: { audio: Uint8Array<ArrayBuffer> };
  };
  /** Export the instrument parameters as a SoundFont. */
  buildSoundfont: {
    params: InstrumentParams & {
      format: SoundfontFormat;
      /** Render every Nth note and pitch-shift the others. Default: 1. */
      step?: number;
      /** MIDI notes to map, e.g. "36-96" or "40,50-60". Default: 23-119. */
      notes?: string;
      /** Sample rate in Hz. Default: 22050. */
      rate?: number;
      /** Velocity layers per note, 1-127. Default: 1. */
      velocityLayers?: number;
      /** `music.volume()` to match, 0-255. Default: 128. */
      volume?: number;
      /** Skip incomplete or invalid instruments instead of failing. */
      allowIncomplete?: boolean;
    };
    result: { soundfont: Uint8Array<ArrayBuffer> };
  };
};

export type OperationName = keyof Operations;
export type OperationParams<K extends OperationName> = Operations[K]["params"];
export type OperationResult<K extends OperationName> = Operations[K]["result"];

/** Main -> worker. */
export type RequestMessage<K extends OperationName = OperationName> = {
  id: number;
  operation: K;
  params: OperationParams<K>;
  /** Log debug messages and input error tracebacks to the console. */
  verbose: boolean;
};

/**
 * - `"input"`: the user's input can't be used; the message says why.
 * - `"internal"`: anything else, e.g. a bug. Python tracebacks go to stderr.
 */
export const ErrorKind = {
  Input: "input",
  Internal: "internal",
} as const;

export type ErrorKind = (typeof ErrorKind)[keyof typeof ErrorKind];

export type ConsoleStream = "stdout" | "stderr";

/** Worker -> main. Messages with an `id` answer the request with that `id`. */
export type WorkerMessage =
  | { type: "ready" }
  | { type: "fatal"; error: string }
  | { type: ConsoleStream; text: string }
  | { type: "progress"; id: number; done: number; total: number }
  | { type: "result"; id: number; result: OperationResult<OperationName> }
  | { type: "error"; id: number; kind: ErrorKind; error: string };
