"""
The Python side of the worker: one function per operation in `protocol.ts`.

`pyodide.worker.ts` writes this file into Pyodide's file system, imports it and
calls `run`. Each operation takes its params as a dict (keys as in `protocol.ts`)
and a progress callback, and returns its result as a dict.

numpy and soundfile are only loaded for the operations that need them, so import
the midi2mkcd modules that use them inside those functions.
"""

import logging
import sys
import traceback
from collections.abc import Callable
from typing import Any

import midi2mkcd
from midi2mkcd.song_to_midi import song_to_midi

type Params = dict[str, Any]
type Result = dict[str, Any]
type Progress = Callable[[int, int], None]


def convert(params: Params, progress: Progress) -> Result:
    result = midi2mkcd.convert(
        params["midi"], params.get("paramsYaml"), progress=progress
    )
    return {
        "code": result.to_typescript(params["format"]),
        "warnings": result.warnings,
    }


def recover_midi(params: Params, progress: Progress) -> Result:
    midi = song_to_midi(params["song"], params.get("paramsYaml"), progress=progress)
    return {"midi": midi}


def render_audio(params: Params, progress: Progress) -> Result:
    raise NotImplementedError("Rendering audio isn't implemented yet")


def build_soundfont(params: Params, progress: Progress) -> Result:
    raise NotImplementedError("Building a SoundFont isn't implemented yet")


OPERATIONS: dict[str, Callable[[Params, Progress], Result]] = {
    "convert": convert,
    "recoverMidi": recover_midi,
    "renderAudio": render_audio,
    "buildSoundfont": build_soundfont,
}


def run(operation: str, params: Params, progress: Progress, verbose: bool) -> Result:
    """
    Run an operation.

    :return: ``{"result": ...}``, or ``{"kind": ..., "error": ...}`` if it failed
     (see `ErrorKind` in `protocol.ts`).
    """
    logging.getLogger("midi2mkcd").setLevel(logging.DEBUG if verbose else logging.INFO)
    try:
        return {"result": OPERATIONS[operation](params, progress)}
    except midi2mkcd.Midi2MkcdError as e:
        if verbose:
            traceback.print_exc()
        return {"kind": "input", "error": str(e)}
    except Exception as e:  # noqa: BLE001 - reported to the website
        traceback.print_exc()
        return {"kind": "internal", "error": f"{type(e).__name__}: {e}"}


def _configure_logging() -> None:
    handler = logging.StreamHandler(sys.stderr)
    handler.setFormatter(logging.Formatter("%(name)s - %(levelname)s - %(message)s"))
    logging.getLogger("midi2mkcd").addHandler(handler)


_configure_logging()
