# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

## Project

A static website that runs [MIDI-to-MakeCode-Arcade](https://github.com/UnsignedArduino/MIDI-to-MakeCode-Arcade) (the `midi2mkcd` Python package) in the browser through Pyodide. It converts MIDI files to songs, renders converted songs to audio, recovers MIDI files from songs and renders instrument parameters as a SoundFont.

The Python library lives in the sibling repo (locally `E:\MIDI-to-MakeCode-Arcade`, with its own AGENTS.md). Parts of it already anticipate Pyodide: optional extras (`audio` = numpy + tqdm, `compress` = soundfile) are imported lazily and raise `MissingDependencyError` when missing; the library never prints and reports long work through a `progress(done, total)` callback; and `jobs=1` (the default) never starts a process pool, which is the only mode that works under Pyodide.

Stack: React 19 + TypeScript + Vite 8, Bootstrap 5 (+ bootstrap-icons), Biome, pnpm, deployed as static assets to Cloudflare Workers with Wrangler.

## Commands

```bash
pnpm install
pnpm dev          # Vite dev server
pnpm build        # tsc -b (type check) then vite build -> dist/
pnpm preview      # serve dist/
pnpm check        # biome check . (lint + format + import order, read-only)
pnpm check:fix    # biome check --write . (same checks, applies safe fixes)
pnpm ci:check     # biome ci .
pnpm deploy       # wrangler deploy (uploads dist/; run build first)
```

There are no tests yet. Type checking happens only in `pnpm build` (`tsc -b`).

## Architecture

- **Worker boundary.** Pyodide runs only in a module Web Worker, `src/pyodide/worker.ts`. It loads Pyodide from the jsDelivr CDN (`indexURL` uses the installed `pyodide` npm package's `version`, so CDN files and the npm JS always match), installs the `midi2mkcd` version pinned in `MIDI2MKCD_VERSION` from PyPI, and imports `src/pyodide/bridge.py` (bundled with `?raw`).
- **Operations.** The website asks for named operations and never sends Python code. `src/pyodide/protocol.ts` defines every message and each operation's params and result. `src/pyodide/bridge.py` has one function per operation and is the only code that calls `midi2mkcd`. To add an operation, add it to `Operations` (`protocol.ts`), `OPERATION_PACKAGES` (`worker.ts`; Pyodide packages loaded on first use, such as numpy) and `OPERATIONS` (`bridge.py`). Nothing checks `bridge.py` against the TypeScript types, so keep them in sync by hand.
- **Worker client.** `src/pyodide/client.ts` owns the single shared `Worker`. Components use its `call(operation, params, {onProgress, verbose})`, which rejects with an `OperationError`: kind `"input"` (a `Midi2MkcdError`, safe to show as is) or `"internal"` (traceback in the console). It also exposes the loading status and the stdout/stderr stream. Operations block the worker, so they run one at a time and can't be cancelled.
- **Visualizer.** `src/lib/makecode.ts` plays a converted song in [Song-Visualizer](https://github.com/UnsignedArduino/Song-Visualizer), in an iframe of the MakeCode Arcade editor driven with `postMessage` (`?controller=1`). It downloads the visualizer's files from GitHub at the commit pinned in `VISUALIZER_COMMIT`, swaps in the `code_extra` constants and sends the editor the whole project. The editor doesn't report compile errors, so play a song in it after changing the pin or the constants.
- **Console streaming.** Python stdout/stderr are set up with raw byte handlers and `isatty: true`, so output is forwarded byte by byte (decoded with a streaming `TextDecoder`) with no line buffering. That lets `\r` progress bars (tqdm etc.) behave like a terminal. `PyodideConsole` (`src/components/PyodideConsole/Console.tsx`) is a tiny terminal model: it handles `\n`, `\r`, `\b`, strips ANSI escapes, colors stderr, batches re-renders to one per animation frame, and auto-scrolls unless the user has scrolled up. It is driven imperatively through a `ConsoleHandle` ref (`write`, `writeLine`, `clear`, `getText`); `Controls.tsx` has buttons that use that ref.
- **Vite config.** `pyodide` is excluded from dependency pre-bundling (it loads its own files at runtime), and workers are built as ES modules. A small plugin adds the Cloudflare Web Analytics script to builds (never the dev server) when `CF_WEB_ANALYTICS_TOKEN` is set in `.env` (see `.env.example`).
- **Deployment.** `wrangler.jsonc` serves `./dist` as static assets with SPA fallback; there is no Worker script. Cloudflare rebuilds and deploys the site on every push to `master`, so pushing is deploying.

## Conventions

- Import from `src` through the `@/` alias (`@/components/...`), with explicit `.ts`/`.tsx` extensions (`allowImportingTsExtensions`).
- `verbatimModuleSyntax` and `erasableSyntaxOnly` are on: use `import type` for types, and no TS enums or namespaces. Enum-like values use the `as const` object + derived union type pattern (see `OutputFormat` in `protocol.ts`).
- Biome: 2-space indent, double quotes; `noExplicitAny` is an error. Run `pnpm check:fix` before committing.
- Styling is Bootstrap utility classes. `index.html` sets `data-bs-theme="auto"`, but Bootstrap's CSS only knows `light` and `dark`, so the page renders light until a color-mode script is added.
