"""
The Python side of the worker: one function per operation in `protocol.ts`.

`pyodide.worker.ts` writes this file into Pyodide's file system, imports it and
calls `run`. Each operation takes its params as a dict (keys as in `protocol.ts`)
and a progress callback, and returns its result as a dict.

numpy and soundfile are only loaded for the operations that need them, so import
the midi2mkcd modules that use them inside those functions.
"""

import io
import logging
import sys
import traceback
import wave
from collections.abc import Callable
from typing import Any

import midi2mkcd
from midi2mkcd.song_to_midi import song_to_midi
from midi2mkcd.utils.song_text import decode_song_hex, parse_song_text

type Params = dict[str, Any]
type Result = dict[str, Any]
type Progress = Callable[[int, int], None]

OUTPUT_FORMATS = ("hex", "code", "code_extra")
# soundfile (format, subtype) for each compressed `AudioFormat`
SOUNDFILE_FORMATS = {
    "flac": ("FLAC", "PCM_16"),
    "ogg": ("OGG", "VORBIS"),
    "opus": ("OGG", "OPUS"),
    "mp3": ("MP3", "MPEG_LAYER_III"),
}
ENCODE_CHUNK_SAMPLES = 4096


def convert(params: Params, progress: Progress) -> Result:
    result = midi2mkcd.convert(
        params["midi"], params.get("paramsYaml"), progress=progress
    )
    return {
        "code": {fmt: result.to_typescript(fmt) for fmt in OUTPUT_FORMATS},
        "warnings": result.warnings,
    }


def recover_midi(params: Params, progress: Progress) -> Result:
    midi = song_to_midi(params["song"], params.get("paramsYaml"), progress=progress)
    return {"midi": midi}


def render_audio(params: Params, progress: Progress) -> Result:
    from midi2mkcd import audio

    song = decode_song_hex(parse_song_text(params["song"]).hex)
    samples = audio.render_song(song, progress=progress)
    return {"audio": audio.to_wav_bytes(samples)}


def encode_audio(params: Params, progress: Progress) -> Result:
    import numpy as np
    import soundfile

    format_, subtype = SOUNDFILE_FORMATS[params["format"]]
    # Always mono 16-bit, as `render_audio` writes it
    with wave.open(io.BytesIO(params["wav"])) as wav:
        rate = wav.getframerate()
        pcm = np.frombuffer(wav.readframes(wav.getnframes()), dtype="<i2")
    buf = io.BytesIO()
    with soundfile.SoundFile(
        buf, "w", rate, channels=1, format=format_, subtype=subtype
    ) as out:
        # Not midi2mkcd's `to_audio_bytes`: it writes the whole song at once, and
        # the Vorbis encoder then overflows WebAssembly's stack, killing Pyodide
        for start in range(0, len(pcm), ENCODE_CHUNK_SAMPLES):
            out.write(pcm[start : start + ENCODE_CHUNK_SAMPLES])
    return {"audio": buf.getvalue()}


def build_soundfont(params: Params, progress: Progress) -> Result:
    raise NotImplementedError("Building a SoundFont isn't implemented yet")


OPERATIONS: dict[str, Callable[[Params, Progress], Result]] = {
    "convert": convert,
    "recoverMidi": recover_midi,
    "renderAudio": render_audio,
    "encodeAudio": encode_audio,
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
