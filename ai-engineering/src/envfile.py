"""Muat berkas .env tanpa dependensi tambahan.

Aturan mengikuti pemuat .env di sisi Node (server/index.js):
- variabel yang sudah ada di lingkungan (export di shell, systemd, dashboard hosting) tidak ditimpa;
- baris kosong dan komentar (#) dilewati; awalan `export ` boleh;
- nilai boleh diberi tanda kutip; komentar sebaris ( #...) hanya dikenali pada nilai tanpa kutip;
- nilai kosong dianggap tidak diisi, supaya `OPENROUTER_TIMEOUT=` tidak membuat float("") gagal.
"""
import os
from pathlib import Path


def parse_env(text: str) -> dict[str, str]:
    values: dict[str, str] = {}
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line[7:].lstrip()
        key, sep, value = line.partition("=")
        key, value = key.strip(), value.strip()
        if not sep or not key.replace("_", "").isalnum() or key[0].isdigit():
            continue
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        else:
            value = value.split(" #", 1)[0].strip()
        if value:
            values[key] = value
    return values


def load_env(path: str | Path) -> list[str]:
    """Isi os.environ dari berkas; kembalikan nama variabel yang benar-benar diisi."""
    try:
        text = Path(path).read_text(encoding="utf-8")
    except FileNotFoundError:
        return []
    loaded = []
    for key, value in parse_env(text).items():
        if key not in os.environ:
            os.environ[key] = value
            loaded.append(key)
    return loaded
