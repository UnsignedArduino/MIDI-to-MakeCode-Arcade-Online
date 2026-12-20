"""
The Python side of the worker: one function per operation in `protocol.ts`.

`worker.ts` writes this file into Pyodide's file system, imports it and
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
from unittest import mock

import midi2mkcd
from midi2mkcd.song_to_midi import song_to_midi
from midi2mkcd.utils.song_text import decode_song_hex, parse_song_text
from midi2mkcd.utils.strings import parse_range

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
# Building an SF2 needs over 5 times its size in memory, and WebAssembly has 4 GB
MAX_SF2_BYTES = 600_000_000


def _write_in_chunks(
    file: Any, data: Any, samplerate: int, *, format: str, subtype: str
) -> None:
    """
    `soundfile.write` for mono samples, a chunk at a time.

    `soundfile.write` encodes everything at once, and the Vorbis encoder then
    overflows WebAssembly's stack, killing Pyodide.
    """
    import soundfile

    with soundfile.SoundFile(
        file, "w", samplerate, channels=1, format=format, subtype=subtype
    ) as out:
        for start in range(0, len(data), ENCODE_CHUNK_SAMPLES):
            out.write(data[start : start + ENCODE_CHUNK_SAMPLES])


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

    format_, subtype = SOUNDFILE_FORMATS[params["format"]]
    # Always mono 16-bit, as `render_audio` writes it
    with wave.open(io.BytesIO(params["wav"])) as wav:
        rate = wav.getframerate()
        pcm = np.frombuffer(wav.readframes(wav.getnframes()), dtype="<i2")
    buf = io.BytesIO()
    _write_in_chunks(buf, pcm, rate, format=format_, subtype=subtype)
    return {"audio": buf.getvalue()}


# `buildSoundfont` param -> `SoundFontOptions` field
SOUNDFONT_OPTIONS = {
    "step": "step",
    "rate": "rate",
    "velocityLayers": "velocity_layers",
    "volume": "volume",
}


def build_soundfont(params: Params, progress: Progress) -> Result:
    import soundfile
    from midi2mkcd import soundfont

    instruments = params.get("paramsYaml")
    source = "bundled" if instruments is None else "custom"
    if instruments is not None:
        instruments = midi2mkcd.load_instrument_params(
            instruments, allow_incomplete=params.get("allowIncomplete", False)
        )
    # Only the options that were given, so midi2mkcd's defaults apply to the rest
    given = {
        option: params[key]
        for key, option in SOUNDFONT_OPTIONS.items()
        if params.get(key) is not None
    }
    try:
        if params.get("notes") is not None:
            given["notes"] = parse_range(params["notes"])
        options = soundfont.SoundFontOptions(**given, sf3=params["format"] == "sf3")
        options.check()
    except ValueError as e:
        raise midi2mkcd.Midi2MkcdError(f"Invalid SoundFont options: {e}") from e
    if not options.sf3:
        size = soundfont.estimate_size(instruments, options)
        if size > MAX_SF2_BYTES:
            raise midi2mkcd.Midi2MkcdError(
                f"The SF2 would be about {size / 1e6:.0f} MB, too large to build in "
                f"the browser (the limit is {MAX_SF2_BYTES / 1e6:.0f} MB). Use a larger "
                "note step, fewer notes or velocity layers, a lower sample rate, or "
                "the SF3 format."
            )
    # midi2mkcd encodes SF3 samples with `soundfile.write`
    with mock.patch.object(soundfile, "write", _write_in_chunks):
        data = soundfont.build_soundfont(
            instruments,
            options,
            comment=f"Made by midi2mkcd {midi2mkcd.__version__} from {source} params",
            progress=progress,
        )
    return {"soundfont": data}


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
