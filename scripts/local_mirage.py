"""Self-contained local Cactus Mirage runner backed by ./model_mirage (no pip install cactus required)."""
from __future__ import annotations

import ctypes
import io
import json
import os
import platform
import sys
import threading
from functools import wraps
from PIL import Image, ImageFile, ImageOps

ImageFile.LOAD_TRUNCATED_IMAGES = True

_lock = threading.RLock()
_lib_handle = None
_loaded_weights = None

PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_MODEL_DIR = os.path.join(PROJECT_ROOT, "model_mirage")


def synchronized(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        with _lock:
            return fn(*args, **kwargs)
    return wrapper


def _platform_subdir() -> tuple[str, str]:
    machine = platform.machine().lower()
    arch = "arm64" if machine in ("arm64", "aarch64") else "x86_64"
    if sys.platform == "darwin":
        return f"macos-{arch}", "libcactus.dylib"
    if sys.platform.startswith("linux"):
        return f"linux-{arch}", "libcactus.so"
    if sys.platform == "win32":
        return f"windows-{arch}", "libcactus.dll"
    raise RuntimeError(f"Unsupported platform for local Mirage runtime: {sys.platform} ({machine})")


def resolve_mirage_paths(model_dir: str | None = None) -> tuple[str, str]:
    """Resolve local mirage.cact weights and native libcactus shared library paths."""
    base_dir = os.path.abspath(model_dir or os.environ.get("MIRAGE_MODEL_DIR") or DEFAULT_MODEL_DIR)
    weights_path = os.path.join(base_dir, "mirage.cact")
    if not os.path.isfile(weights_path):
        raise FileNotFoundError(f"Mirage weights not found at {weights_path}")

    override_lib = os.environ.get("CACTUS_LIB_PATH")
    if override_lib and os.path.isfile(override_lib):
        return weights_path, override_lib

    subdir, lib_filename = _platform_subdir()
    candidates = [
        os.path.join(base_dir, "bin", subdir, lib_filename),
        os.path.join(base_dir, lib_filename),
    ]
    for candidate in candidates:
        if os.path.isfile(candidate):
            return weights_path, candidate

    raise FileNotFoundError(
        f"Native Mirage runtime library ({lib_filename}) not found in {os.path.join(base_dir, 'bin', subdir)}"
    )


def _bind_library(lib_path: str):
    lib = ctypes.CDLL(lib_path)
    text, integer = ctypes.c_char_p, ctypes.c_int
    signatures = {
        "load": ([text, ctypes.c_uint64], integer),
        "models": ([], integer),
        "last_error": ([], text),
        "set_threads": ([integer], None),
        "describe": ([text, integer, integer, text, text, text, text, integer], integer),
    }
    for name, (argtypes, restype) in signatures.items():
        fn = getattr(lib, "cactus_" + name)
        fn.argtypes = argtypes
        fn.restype = restype
    return lib


def _prepare_rgb_image(image, width: int | None = None, height: int | None = None) -> tuple[bytes, int, int]:
    if width is not None or height is not None:
        if not isinstance(width, int) or not isinstance(height, int) or width <= 0 or height <= 0:
            raise ValueError("raw RGB input requires positive integer width and height")
        if not isinstance(image, (bytes, bytearray, memoryview)):
            raise TypeError("explicit dimensions require packed RGB bytes")
        data = bytes(image)
        if len(data) != width * height * 3:
            raise ValueError("RGB data length must be width * height * 3")
        return data, width, height

    if isinstance(image, Image.Image):
        rgb = ImageOps.exif_transpose(image).convert("RGB")
    else:
        source = io.BytesIO(image) if isinstance(image, (bytes, bytearray, memoryview)) else os.fspath(image)
        with Image.open(source) as opened:
            rgb = ImageOps.exif_transpose(opened).convert("RGB")
    return rgb.tobytes(), rgb.width, rgb.height


def _encode_options(language: str | None, keywords) -> tuple[bytes | None, bytes | None]:
    if keywords is not None and not isinstance(keywords, str):
        keywords = "\n".join(keywords)
    return (
        language.encode("utf-8") if language else None,
        keywords.encode("utf-8") if keywords else None,
    )


class LocalMirage:
    """Offline Cactus Mirage wrapper reading weights and runtime directly from model_mirage/."""

    def __init__(self, model_dir: str | None = None, buffer_size: int = 16 * 1024 * 1024):
        if buffer_size <= 0:
            raise ValueError("buffer_size must be positive")
        self.weights, self.lib_path = resolve_mirage_paths(model_dir)
        self._buffer = ctypes.create_string_buffer(buffer_size)
        self._bind()

    @synchronized
    def _bind(self):
        global _lib_handle, _loaded_weights
        if _lib_handle is None:
            _lib_handle = _bind_library(self.lib_path)
            _lib_handle.cactus_set_threads(0)

        if _loaded_weights != self.weights:
            with open(self.weights, "rb") as handle:
                data = handle.read()
            if _lib_handle.cactus_load(data, len(data)) < 0:
                _loaded_weights = None
                raise RuntimeError(_lib_handle.cactus_last_error().decode("utf-8", "replace"))
            if not _lib_handle.cactus_models() & 4:
                raise ValueError("Selected archive is not a Mirage vision model")
            _loaded_weights = self.weights
        return _lib_handle

    @synchronized
    def describe(self, image, *, options=None, language=None, keywords=None, width=None, height=None, **settings) -> dict:
        if options is not None and not isinstance(options, dict):
            raise TypeError("options must be a dictionary")
        merged = dict(options or {})
        if merged.keys() & settings.keys():
            raise ValueError("an option was supplied both in options and as a keyword")
        merged.update(settings)
        encoded = json.dumps(merged, ensure_ascii=False, allow_nan=False).encode("utf-8")
        rgb, img_w, img_h = _prepare_rgb_image(image, width, height)
        lang_bytes, kw_bytes = _encode_options(language, keywords)
        lib = self._bind()
        code = lib.cactus_describe(rgb, img_w, img_h, encoded, lang_bytes, kw_bytes, self._buffer, len(self._buffer))
        if code < 0:
            raise RuntimeError(lib.cactus_last_error().decode("utf-8", "replace"))
        return json.loads(self._buffer.value.decode("utf-8"))

    def extract(self, image, form: dict, **options) -> dict:
        if not isinstance(form, dict) or not form:
            raise ValueError("form must be a nonempty dictionary of fields")
        return self.describe(image, form=form, **options)
