"""OCR with Tesseract, prepared the same way as the website's photo reader (src/lib/ocr.ts):
greyscale, contrast stretch, and downscale so the longest side is at most 1800 px.

Uses the Tesseract command-line tool with the English model, like the site.
Install it on a Mac with:  brew install tesseract
"""

from __future__ import annotations

import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

MAX_SIDE = 1800


def prepare(img: Image.Image) -> Image.Image:
    img = img.convert("L")
    scale = min(1.0, MAX_SIDE / max(img.size))
    if scale < 1:
        img = img.resize((round(img.width * scale), round(img.height * scale)), Image.Resampling.BILINEAR)
    arr = np.asarray(img).astype(np.float32)
    lo, hi = float(arr.min()), float(arr.max())
    arr = (arr - lo) / max(1.0, hi - lo) * 255
    return Image.fromarray(arr.astype(np.uint8))


def tesseract_available() -> bool:
    return shutil.which("tesseract") is not None


def ocr_image(img: Image.Image, lang: str = "eng", psm: int = 6) -> str:
    return tesseract_stdout(prepare(img), lang, psm)


def tesseract_stdout(img: Image.Image, lang: str = "eng", psm: int = 6) -> str:
    """OCR an image that is already prepared."""
    if not tesseract_available():
        raise RuntimeError("Tesseract isn't installed. On a Mac: brew install tesseract")
    with tempfile.TemporaryDirectory() as tmp:
        path = Path(tmp) / "label.png"
        img.save(path)
        result = subprocess.run(
            ["tesseract", str(path), "stdout", "-l", lang, "--psm", str(psm)],
            capture_output=True, text=True, timeout=60,
        )
    if result.returncode != 0:
        raise RuntimeError(f"Tesseract failed: {result.stderr.strip()[:300]}")
    # Collapse the blank lines Tesseract puts between text lines.
    lines = [line.rstrip() for line in result.stdout.splitlines()]
    return "\n".join(line for line in lines if line.strip())


def ocr_file(path: Path, **kwargs) -> str:
    with Image.open(path) as img:
        return ocr_image(img.convert("RGB"), **kwargs)
