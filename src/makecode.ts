/**
 * Runs a converted song in Song-Visualizer, inside an embedded MakeCode Arcade
 * editor.
 *
 * With `?controller=1` the editor takes commands from the page embedding it,
 * through `postMessage`, and asks that page for its saved projects. The messages
 * are defined in pxt's `localtypings/pxteditor.d.ts`, and
 * `webapp/public/controller.html` there is an example of a controller.
 */

const MAKECODE_ORIGIN = "https://arcade.makecode.com";
export const MAKECODE_EMBED_URL = `${MAKECODE_ORIGIN}/?controller=1#editor`;

export const VISUALIZER_REPO_URL =
  "https://github.com/UnsignedArduino/Song-Visualizer";
// Pinned, because the editor doesn't tell us when a project fails to compile.
// When updating this, check that the visualizer still plays.
const VISUALIZER_COMMIT = "5eb4989537691189b524e5efa3c68d0371ccc4e6";
const VISUALIZER_FILES_URL = `https://raw.githubusercontent.com/UnsignedArduino/Song-Visualizer/${VISUALIZER_COMMIT}/`;

// How many characters of the title fit beside the song's clock
const SMALL_FONT_LINE_LENGTH = 32;
const BIG_FONT_LINE_LENGTH = 18;

const START_TIMEOUT_MS = 60_000;

/** File contents by file name. */
type ProjectFiles = Record<string, string>;

/** The parts of the editor's messages that are used here. */
type EditorMessage = {
  type?: string;
  action?: string;
  id?: string;
  success?: boolean;
};

async function fetchVisualizerFile(
  name: string,
  signal: AbortSignal,
): Promise<string> {
  const response = await fetch(VISUALIZER_FILES_URL + name, { signal });
  if (!response.ok) {
    throw new Error(`Could not download ${name} (HTTP ${response.status})`);
  }
  return response.text();
}

/**
 * Replaces each `const` of `source` that `constants` also declares. Both must
 * declare them on a single line.
 */
function replaceConstants(source: string, constants: string): string {
  let result = source;
  for (const line of constants.split(/\r?\n/)) {
    const name = line.match(/^const (\w+)\b/)?.[1];
    if (!name) {
      continue;
    }
    const declaration = new RegExp(`^const ${name}\\b.*$`, "m");
    if (!declaration.test(result)) {
      throw new Error(`Song-Visualizer has no constant named ${name}`);
    }
    // A function, so that "$" in the song's text isn't special
    result = result.replace(declaration, () => line);
  }
  return result;
}

/**
 * Wraps a title to fit beside the song's clock: after spaces and underscores, or
 * inside words that are too long for a line.
 */
function wrapTitle(title: string): string {
  // Arcade picks one font for the whole title, the same way
  const usesBigFont = /[\u2001-\uffff]/.test(title);
  const length = usesBigFont ? BIG_FONT_LINE_LENGTH : SMALL_FONT_LINE_LENGTH;
  const line = new RegExp(
    `(.{1,${length}})(?:\\s+|(?<=_)|$)|(.{${length}})`,
    "gu",
  );
  return title.trim().replace(line, "$1$2\n").trimEnd();
}

async function buildProject(
  song: string,
  title: string,
  signal: AbortSignal,
): Promise<ProjectFiles> {
  const config = JSON.parse(await fetchVisualizerFile("pxt.json", signal));
  const names: string[] = config.files;
  const files: ProjectFiles = Object.fromEntries(
    await Promise.all(
      names.map(async (name) => [
        name,
        await fetchVisualizerFile(name, signal),
      ]),
    ),
  );
  // The project doesn't compile if a test file is listed but missing
  config.testFiles = undefined;
  files["pxt.json"] = JSON.stringify(config);
  files["main.ts"] = replaceConstants(
    files["main.ts"],
    [
      song,
      `const title = ${JSON.stringify(wrapTitle(title))};`,
      "const SHOW_RENDER_STATS = false;",
    ].join("\n"),
  );
  return files;
}

/**
 * Plays a song in the editor in `frame`, which must be loading
 * `MAKECODE_EMBED_URL`. Call this before the editor has loaded.
 *
 * Resolves once the editor has been told to start. That doesn't mean that the
 * project compiled: the editor reports success either way.
 *
 * @param song Converted code in `code_extra` format.
 * @param signal Stops listening to the editor, and rejects if still starting.
 */
export function playInVisualizer(
  frame: HTMLIFrameElement,
  song: string,
  title: string,
  signal: AbortSignal,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const pending = new Map<string, (message: EditorMessage) => void>();
    const project = buildProject(song, title, signal);
    project.catch(reject);
    let imported = false;

    const timeout = window.setTimeout(
      () => reject(new Error("The MakeCode Arcade editor didn't load")),
      START_TIMEOUT_MS,
    );
    signal.addEventListener("abort", () => {
      window.clearTimeout(timeout);
      reject(signal.reason);
    });

    function post(message: object) {
      frame.contentWindow?.postMessage(message, MAKECODE_ORIGIN);
    }

    function send(action: string, params: object = {}): Promise<void> {
      return new Promise((resolveSend, rejectSend) => {
        const id = crypto.randomUUID();
        pending.set(id, ({ success }) =>
          success
            ? resolveSend()
            : rejectSend(new Error(`MakeCode Arcade failed to ${action}`)),
        );
        post({ type: "pxteditor", id, action, response: true, ...params });
      });
    }

    async function start() {
      const text = await project;
      const now = Math.floor(Date.now() / 1000);
      const header = {
        id: crypto.randomUUID(),
        name: title,
        target: "arcade",
        targetVersion: "",
        editor: "tsprj",
        meta: {},
        pubId: "",
        pubCurrent: false,
        isDeleted: false,
        recentUse: now,
        modificationTime: now,
      };
      await send("importproject", { project: { header, text } });
      // Fills the frame with the simulator, hiding the code
      await send("setsimulatorfullscreen", { enabled: true });
      await send("startsimulator");
      window.clearTimeout(timeout);
      resolve();
    }

    window.addEventListener(
      "message",
      (e: MessageEvent<EditorMessage>) => {
        if (e.origin !== MAKECODE_ORIGIN || e.source !== frame.contentWindow) {
          return;
        }
        const message = e.data;
        if (message.type === "pxteditor" && message.id) {
          pending.get(message.id)?.(message);
          pending.delete(message.id);
        } else if (message.action === "workspacesync") {
          // The editor asks for its saved projects before it finishes loading
          post({ ...message, success: true, projects: [], editor: {} });
        } else if (message.action === "workspaceloaded" && !imported) {
          imported = true;
          start().catch(reject);
        }
      },
      { signal },
    );
  });
}
