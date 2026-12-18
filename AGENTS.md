# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

## Project

A static website that runs [MIDI-to-MakeCode-Arcade](https://github.com/UnsignedArduino/MIDI-to-MakeCode-Arcade) (the `midi2mkcd` Python package) in the browser through Pyodide. The project is at an early stage: today the page loads Pyodide in a worker, runs a hard-coded test script and shows its output. Installing and calling `midi2mkcd` is not wired up yet (see the commented-out `micropip.install` in `src/pyodide.worker.ts`).

The Python library lives in the sibling repo (locally `E:\MIDI-to-MakeCode-Arcade`, with its own AGENTS.md). Parts of it already anticipate Pyodide: optional extras (`audio` = numpy + tqdm, `compress` = soundfile) are imported lazily and raise `MissingDependencyError` when missing; the library never prints and reports long work through a `progress(done, total)` callback; and `jobs=1` (the default) never starts a process pool, which is the only mode that works under Pyodide.

Stack: React 19 + TypeScript + Vite 8, Bootstrap 5 (+ bootstrap-icons), Biome, pnpm, deployed as static assets to Cloudflare Workers with Wrangler.

## Commands

```bash
pnpm install
pnpm dev          # Vite dev server
pnpm build        # tsc -b (type check) then vite build -> dist/
pnpm preview      # serve dist/
pnpm lint         # biome check .
pnpm format       # biome check --write . (format + lint fixes + organize imports)
pnpm ci:lint      # biome ci .
pnpm deploy       # wrangler deploy (uploads dist/; run build first)
```

There are no tests yet. Type checking happens only in `pnpm build` (`tsc -b`).

## Architecture

- **Worker boundary.** Pyodide runs only in a module Web Worker, `src/pyodide.worker.ts`. `src/pyodideWorker.ts` creates the single shared `Worker` instance that the UI imports. The worker loads Pyodide from the jsDelivr CDN (`indexURL` uses the installed `pyodide` npm package's `version`, so CDN files and the npm JS always match), then posts `{type: "ready"}` or `{type: "fatal", error}`.
- **Message protocol** (worker → main), handled in `src/pages/App.tsx`: `ready`, `fatal`, `stdout` / `stderr` (`{text}`), `result` (`{id, result}`), `error` (`{id, error}`). Main → worker messages currently carry only `{id}`. Keep both sides in sync when extending this.
- **Console streaming.** Python stdout/stderr are set up with raw byte handlers and `isatty: true`, so output is forwarded byte by byte (decoded with a streaming `TextDecoder`) with no line buffering. That lets `\r` progress bars (tqdm etc.) behave like a terminal. `PyodideConsole` (`src/components/PyodideConsole/Console.tsx`) is a tiny terminal model: it handles `\n`, `\r`, `\b`, strips ANSI escapes, colors stderr, batches re-renders to one per animation frame, and auto-scrolls unless the user has scrolled up. It is driven imperatively through a `ConsoleHandle` ref (`write`, `writeLine`, `clear`, `getText`); `Controls.tsx` has buttons that use that ref.
- **Vite config.** `pyodide` is excluded from dependency pre-bundling (it loads its own files at runtime), and workers are built as ES modules.
- **Deployment.** `wrangler.jsonc` serves `./dist` as static assets with SPA fallback; there is no Worker script.

## Conventions

- Import from `src` through the `@/` alias (`@/components/...`), with explicit `.ts`/`.tsx` extensions (`allowImportingTsExtensions`).
- `verbatimModuleSyntax` and `erasableSyntaxOnly` are on: use `import type` for types, and no TS enums or namespaces. Enum-like values use the `as const` object + derived union type pattern (see `Status` in `App.tsx`).
- Biome: 2-space indent, double quotes; `noExplicitAny` is an error. Run `pnpm format` before committing.
- Styling is Bootstrap utility classes. `index.html` sets `data-bs-theme="auto"`, but Bootstrap's CSS only knows `light` and `dark`, so the page renders light until a color-mode script is added.
