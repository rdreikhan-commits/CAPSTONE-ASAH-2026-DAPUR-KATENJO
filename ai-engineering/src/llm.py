"""Klien model bahasa untuk chatbot: OpenRouter (cloud) atau Ollama (lokal).

Keduanya punya satu antarmuka: `chat(messages, tools=None, num_predict=160, options=None)` yang
mengembalikan pesan model berbentuk {"content": str, "tool_calls": [{"function": {"name", "arguments"}}]}.
Chatbot hanya bergantung pada antarmuka ini, jadi penyedia bisa diganti lewat variabel lingkungan
tanpa menyentuh logika chatbot (lihat `make_llm`).

Setiap kegagalan (jaringan, kuota, anggaran harian habis) dilempar sebagai exception; chatbot
menangkapnya dan jatuh ke aturan kata kunci.
"""
from __future__ import annotations

import json
import logging
import os
import threading
import urllib.error
import urllib.request
from datetime import date

log = logging.getLogger("llm")

DEFAULT_OPENROUTER_MODEL = "deepseek/deepseek-v4.1-flash-1214"
# Parameter sampling yang diteruskan ke OpenRouter bila ada di `options` (nama sama dengan Ollama)
SAMPLING_KEYS = ("temperature", "top_p", "top_k", "presence_penalty")


class LLMUnavailable(RuntimeError):
    """Penyedia tidak bisa dipakai (kunci kosong, anggaran habis, dinonaktifkan)."""


class Ollama:
    def __init__(self, url=None, model=None, timeout=None):
        self.url = (url or os.getenv("OLLAMA_URL", "http://127.0.0.1:11434")).rstrip("/")
        self.model = model or os.getenv("OLLAMA_MODEL", "qwen3.5:4b-q4_K_M")
        self.timeout = float(timeout or os.getenv("OLLAMA_TIMEOUT", "60"))
        keep = os.getenv("OLLAMA_KEEP_ALIVE", "30m")
        self.keep_alive = int(keep) if keep.lstrip("-").isdigit() else keep  # -1 = tetap di VRAM
        # GPU kecil hanya sanggup satu permintaan; sisanya menunggu sebentar lalu memakai aturan kata kunci
        self.queue_wait = float(os.getenv("OLLAMA_QUEUE_WAIT", "20"))
        self._slot = threading.BoundedSemaphore(1)

    provider = "ollama"

    def describe(self) -> dict:
        return {"provider": self.provider, "model": self.model}

    def chat(self, messages: list[dict], tools: list[dict] | None = None, num_predict: int = 160,
             options: dict | None = None) -> dict:
        body = {"model": self.model, "messages": messages, "stream": False, "think": False,
                "keep_alive": self.keep_alive,
                "options": {"temperature": 0, "num_ctx": 4096, "num_predict": num_predict, **(options or {})}}
        if tools:
            body["tools"] = tools
        req = urllib.request.Request(f"{self.url}/api/chat", data=json.dumps(body).encode(),
                                     headers={"Content-Type": "application/json"})
        if not self._slot.acquire(timeout=self.queue_wait):
            raise TimeoutError("model sedang sibuk")
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                return json.load(resp)["message"]
        finally:
            self._slot.release()


class NoLLM:
    """Model dinonaktifkan (LLM_PROVIDER=none): chatbot selalu memakai aturan kata kunci."""
    provider, model = "none", None

    def describe(self) -> dict:
        return {"provider": self.provider, "model": self.model}

    def chat(self, *args, **kwargs):
        raise LLMUnavailable("LLM dinonaktifkan (LLM_PROVIDER=none)")


class OpenRouter:
    """OpenRouter (API kompatibel OpenAI). Kunci hanya dibaca dari OPENROUTER_API_KEY, tidak pernah dicatat.

    Pengaman biaya: jumlah panggilan dan belanja per hari dibatasi (OPENROUTER_DAILY_CALLS,
    OPENROUTER_DAILY_USD). Setelah batas tercapai chatbot kembali ke aturan kata kunci sampai ganti hari.
    """
    provider = "openrouter"

    def __init__(self, api_key=None, model=None, timeout=None, base_url=None):
        self.api_key = api_key or os.getenv("OPENROUTER_API_KEY", "")
        self.model = model or os.getenv("OPENROUTER_MODEL") or DEFAULT_OPENROUTER_MODEL
        self.timeout = float(timeout or os.getenv("OPENROUTER_TIMEOUT", "20"))
        base = (base_url or os.getenv("OPENROUTER_URL", "https://openrouter.ai/api/v1")).rstrip("/")
        self.url = f"{base}/chat/completions"
        # Model cadangan (dipisah koma) bila model utama sedang bermasalah di semua penyedia
        self.fallback_models = [m.strip() for m in os.getenv("OPENROUTER_FALLBACK_MODELS", "").split(",") if m.strip()]
        # "deny": hanya penyedia yang berjanji tidak menyimpan/melatih dari prompt. "allow" bila tidak ada penyedia cocok
        self.data_collection = os.getenv("OPENROUTER_DATA_COLLECTION", "deny")
        self.reasoning = os.getenv("OPENROUTER_REASONING", "off").lower()  # off = tanpa token berpikir (lebih murah/cepat)
        self.app_title = os.getenv("OPENROUTER_APP_TITLE", "")  # opsional, untuk atribusi di dasbor OpenRouter
        self.queue_wait = float(os.getenv("OPENROUTER_QUEUE_WAIT", "10"))
        self._slot = threading.BoundedSemaphore(int(os.getenv("OPENROUTER_CONCURRENCY", "8")))
        self.daily_calls = int(os.getenv("OPENROUTER_DAILY_CALLS", "3000"))
        self.daily_usd = float(os.getenv("OPENROUTER_DAILY_USD", "0.50"))
        self._lock = threading.Lock()
        self._day = date.today()
        self._today = {"calls": 0, "usd": 0.0}
        self.stats = {"calls": 0, "errors": 0, "prompt_tokens": 0, "completion_tokens": 0,
                      "reasoning_tokens": 0, "cost_usd": 0.0}

    def describe(self) -> dict:
        with self._lock:
            return {"provider": self.provider, "model": self.model, "configured": bool(self.api_key),
                    "today": dict(self._today), "total": dict(self.stats)}

    # ---------- anggaran harian ----------
    def _reserve(self):
        with self._lock:
            if date.today() != self._day:
                self._day, self._today = date.today(), {"calls": 0, "usd": 0.0}
            if self._today["calls"] >= self.daily_calls or self._today["usd"] >= self.daily_usd:
                raise LLMUnavailable("batas pemakaian harian OpenRouter tercapai")
            self._today["calls"] += 1

    def _record(self, usage: dict):
        details = usage.get("completion_tokens_details") or {}
        cost = float(usage.get("cost") or 0)
        with self._lock:
            self.stats["calls"] += 1
            self.stats["prompt_tokens"] += int(usage.get("prompt_tokens") or 0)
            self.stats["completion_tokens"] += int(usage.get("completion_tokens") or 0)
            self.stats["reasoning_tokens"] += int(details.get("reasoning_tokens") or 0)
            self.stats["cost_usd"] += cost
            self._today["usd"] += cost

    # ---------- permintaan ----------
    def _body(self, messages, tools, num_predict, options) -> dict:
        body = {"messages": messages, "stream": False, "max_tokens": num_predict, "temperature": 0,
                "usage": {"include": True},  # minta biaya sebenarnya di respons
                # require_parameters: jangan arahkan ke penyedia yang diam-diam mengabaikan `tools`
                "provider": {"require_parameters": True, "data_collection": self.data_collection}}
        if self.fallback_models:
            body["models"] = [self.model, *self.fallback_models]
        else:
            body["model"] = self.model
        for key in SAMPLING_KEYS:
            if options and key in options:
                body[key] = options[key]
        if tools:
            body["tools"] = tools
        if self.reasoning == "off":
            body["reasoning"] = {"enabled": False}
        return body

    @staticmethod
    def _error_text(raw: bytes) -> str:
        try:
            err = json.loads(raw).get("error") or {}
            return str(err.get("message") if isinstance(err, dict) else err)[:300]
        except (ValueError, AttributeError):
            return raw[:200].decode("utf-8", "replace")

    def chat(self, messages: list[dict], tools: list[dict] | None = None, num_predict: int = 160,
             options: dict | None = None) -> dict:
        if not self.api_key:
            raise LLMUnavailable("OPENROUTER_API_KEY belum diisi")
        headers = {"Content-Type": "application/json", "Authorization": f"Bearer {self.api_key}",
                   "User-Agent": "chatbot-client/1.0"}
        if self.app_title:
            headers["X-Title"] = self.app_title
        req = urllib.request.Request(self.url, data=json.dumps(self._body(messages, tools, num_predict, options)).encode(),
                                     headers=headers)
        if not self._slot.acquire(timeout=self.queue_wait):
            raise TimeoutError("terlalu banyak permintaan bersamaan")
        try:
            self._reserve()
            try:
                with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                    data = json.load(resp)
            except urllib.error.HTTPError as e:
                raise RuntimeError(f"OpenRouter HTTP {e.code}: {self._error_text(e.read())}") from None
            except urllib.error.URLError as e:
                raise RuntimeError(f"OpenRouter tidak terjangkau: {e.reason}") from None
        except Exception:
            with self._lock:
                self.stats["errors"] += 1
            raise
        finally:
            self._slot.release()
        if data.get("error"):  # OpenRouter kadang membalas 200 dengan isi error
            with self._lock:
                self.stats["errors"] += 1
            raise RuntimeError(f"OpenRouter: {self._error_text(json.dumps({'error': data['error']}).encode())}")
        self._record(data.get("usage") or {})
        choices = data.get("choices") or []
        if not choices:
            raise RuntimeError("OpenRouter: respons tanpa pilihan jawaban")
        message = choices[0].get("message") or {}
        return {"content": message.get("content") or "", "tool_calls": message.get("tool_calls") or []}


def make_llm():
    """Pilih penyedia dari LLM_PROVIDER (openrouter | ollama | none).

    Kosong: OpenRouter bila OPENROUTER_API_KEY ada, selain itu Ollama (perilaku lama).
    """
    provider = os.getenv("LLM_PROVIDER", "").strip().lower()
    if not provider:
        provider = "openrouter" if os.getenv("OPENROUTER_API_KEY") else "ollama"
    if provider == "openrouter":
        return OpenRouter()
    if provider == "ollama":
        return Ollama()
    if provider == "none":
        return NoLLM()
    raise ValueError(f"LLM_PROVIDER tidak dikenal: {provider!r} (pilih openrouter, ollama, atau none)")
