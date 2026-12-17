"""Uji klien OpenRouter dan pemilih penyedia tanpa jaringan: urlopen diganti tiruan."""
import io
import json
import sys
import urllib.error
from datetime import date, timedelta
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
import llm as llm_mod  # noqa: E402
from chatbot import CUSTOMER_TOOLS, Chatbot, safe_chat, select_tool  # noqa: E402
from llm import LLMUnavailable, NoLLM, Ollama, OpenRouter, make_llm  # noqa: E402

KEY = "sk-or-v1-RAHASIA-JANGAN-BOCOR"


class FakeResponse:
    def __init__(self, payload):
        self.raw = json.dumps(payload).encode()

    def read(self, *a):
        return self.raw

    def __enter__(self):
        return self

    def __exit__(self, *a):
        return False


def reply(content="", tool_calls=None, usage=None):
    return {"choices": [{"message": {"content": content, "tool_calls": tool_calls}}],
            "usage": usage or {"prompt_tokens": 1000, "completion_tokens": 20, "cost": 0.00003}}


@pytest.fixture
def sent(monkeypatch):
    """Tangkap permintaan keluar; atur balasannya lewat sent.respond."""
    box = type("Box", (), {})()
    box.requests, box.respond = [], lambda req: reply("ok")

    def fake_urlopen(req, timeout=None):
        box.requests.append(req)
        out = box.respond(req)
        if isinstance(out, Exception):
            raise out
        return FakeResponse(out)

    monkeypatch.setattr(llm_mod.urllib.request, "urlopen", fake_urlopen)
    box.body = lambda i=-1: json.loads(box.requests[i].data)
    return box


def client(**kw):
    return OpenRouter(api_key=KEY, **kw)


def test_request_shape_for_tool_choice(sent):
    sent.respond = lambda r: reply(tool_calls=[{"id": "c1", "type": "function", "function": {
        "name": "lihat_promo", "arguments": "{}"}}])
    llm = client()
    msg = llm.chat([{"role": "user", "content": "ada diskon?"}], CUSTOMER_TOOLS, num_predict=160)
    body, req = sent.body(), sent.requests[0]
    assert body["model"] == "deepseek/deepseek-v4.1-flash-1214" and "models" not in body
    assert body["max_tokens"] == 160 and body["temperature"] == 0 and body["tools"] == CUSTOMER_TOOLS
    assert body["reasoning"] == {"enabled": False}          # tanpa token berpikir
    assert body["provider"] == {"require_parameters": True, "data_collection": "deny"}
    assert body["usage"] == {"include": True}
    assert req.get_header("Authorization") == f"Bearer {KEY}"
    assert req.get_header("X-title") is None                # nama proyek tidak dikirim bila tidak diminta
    assert msg["tool_calls"][0]["function"]["name"] == "lihat_promo"


def test_arguments_as_json_string_work_with_select_tool(sent):
    sent.respond = lambda r: reply(tool_calls=[{"function": {
        "name": "cari_menu", "arguments": json.dumps({"kata_kunci": "kopi"})}}])
    assert select_tool(client(), "customer", "ada kopi?", []) == ("cari_menu", {"kata_kunci": "kopi"})


def test_sampling_options_are_forwarded_and_unknown_ones_dropped(sent):
    client().chat([{"role": "user", "content": "hai"}],
                  options={"temperature": 0.6, "top_p": 0.9, "top_k": 20, "presence_penalty": 0.5, "num_ctx": 4096})
    body = sent.body()
    assert (body["temperature"], body["top_p"], body["top_k"], body["presence_penalty"]) == (0.6, 0.9, 20, 0.5)
    assert "num_ctx" not in body and "tools" not in body


def test_env_controls_model_fallbacks_privacy_and_reasoning(sent, monkeypatch):
    monkeypatch.setenv("OPENROUTER_MODEL", "qwen/qwen3.7-flash")
    monkeypatch.setenv("OPENROUTER_FALLBACK_MODELS", "qwen/qwen4-35b-a3b, deepseek/deepseek-v4-flash")
    monkeypatch.setenv("OPENROUTER_DATA_COLLECTION", "allow")
    monkeypatch.setenv("OPENROUTER_REASONING", "on")
    monkeypatch.setenv("OPENROUTER_APP_TITLE", "Judul Opsional")
    client().chat([{"role": "user", "content": "hai"}])
    body = sent.body()
    assert body["models"] == ["qwen/qwen3.7-flash", "qwen/qwen4-35b-a3b", "deepseek/deepseek-v4-flash"]
    assert "model" not in body and "reasoning" not in body
    assert body["provider"]["data_collection"] == "allow"
    assert sent.requests[0].get_header("X-title") == "Judul Opsional"


def test_usage_and_cost_are_tracked(sent):
    sent.respond = lambda r: reply("hai", usage={"prompt_tokens": 1200, "completion_tokens": 30, "cost": 0.0001,
                                                  "completion_tokens_details": {"reasoning_tokens": 5}})
    llm = client()
    llm.chat([{"role": "user", "content": "a"}])
    llm.chat([{"role": "user", "content": "b"}])
    s = llm.describe()
    assert s["total"]["calls"] == 2 and s["total"]["prompt_tokens"] == 2400 and s["total"]["reasoning_tokens"] == 10
    assert s["total"]["cost_usd"] == pytest.approx(0.0002) and s["today"]["calls"] == 2
    assert KEY not in json.dumps(s) and s["configured"] is True


def test_http_error_is_readable_and_never_leaks_the_key(sent):
    body = io.BytesIO(json.dumps({"error": {"message": "Insufficient credits"}}).encode())
    sent.respond = lambda r: urllib.error.HTTPError(r.full_url, 402, "Payment Required", {}, body)
    llm = client()
    with pytest.raises(RuntimeError) as exc:
        llm.chat([{"role": "user", "content": "hai"}])
    assert "402" in str(exc.value) and "Insufficient credits" in str(exc.value) and KEY not in str(exc.value)
    assert llm.stats["errors"] == 1


def test_error_object_inside_200_response_is_an_error(sent):
    sent.respond = lambda r: {"error": {"message": "Provider returned error", "code": 502}}
    with pytest.raises(RuntimeError, match="Provider returned error"):
        client().chat([{"role": "user", "content": "hai"}])


def test_network_failure_is_an_error(sent):
    sent.respond = lambda r: urllib.error.URLError("koneksi putus")
    with pytest.raises(RuntimeError, match="tidak terjangkau"):
        client().chat([{"role": "user", "content": "hai"}])


def test_missing_key_makes_no_request(sent, monkeypatch):
    monkeypatch.delenv("OPENROUTER_API_KEY", raising=False)
    with pytest.raises(LLMUnavailable, match="OPENROUTER_API_KEY"):
        OpenRouter().chat([{"role": "user", "content": "hai"}])
    assert sent.requests == []


def test_daily_call_budget_stops_requests_then_resets_next_day(sent, monkeypatch):
    monkeypatch.setenv("OPENROUTER_DAILY_CALLS", "2")
    llm = client()
    llm.chat([{"role": "user", "content": "1"}])
    llm.chat([{"role": "user", "content": "2"}])
    with pytest.raises(LLMUnavailable, match="batas pemakaian harian"):
        llm.chat([{"role": "user", "content": "3"}])
    assert len(sent.requests) == 2
    llm._day = date.today() - timedelta(days=1)  # ganti hari
    llm.chat([{"role": "user", "content": "4"}])
    assert len(sent.requests) == 3


def test_daily_spend_budget(sent, monkeypatch):
    monkeypatch.setenv("OPENROUTER_DAILY_USD", "0.0001")
    sent.respond = lambda r: reply("ok", usage={"prompt_tokens": 1, "completion_tokens": 1, "cost": 0.0002})
    llm = client()
    llm.chat([{"role": "user", "content": "1"}])
    with pytest.raises(LLMUnavailable):
        llm.chat([{"role": "user", "content": "2"}])


def test_chatbot_falls_back_to_keywords_when_budget_is_gone(sent, monkeypatch):
    monkeypatch.setenv("OPENROUTER_DAILY_CALLS", "0")
    catalog = {"menus": [], "promos": [{"code": "HEMAT", "title": "Hemat", "type": "FIXED", "value": 5000,
                                        "minSpend": 25000, "active": True}], "outlet": {}}
    r = Chatbot(client()).customer("ada promo apa?", [], catalog, [])
    assert r["source"] == "keyword" and "HEMAT" in r["reply"] and sent.requests == []


def test_provider_selection(monkeypatch):
    for k in ("LLM_PROVIDER", "OPENROUTER_API_KEY"):
        monkeypatch.delenv(k, raising=False)
    assert isinstance(make_llm(), Ollama)                         # perilaku lama bila tidak ada kunci
    monkeypatch.setenv("OPENROUTER_API_KEY", KEY)
    assert isinstance(make_llm(), OpenRouter)                     # kunci ada -> cloud
    monkeypatch.setenv("LLM_PROVIDER", "ollama")
    assert isinstance(make_llm(), Ollama)                         # pilihan eksplisit menang
    monkeypatch.setenv("LLM_PROVIDER", "none")
    off = make_llm()
    assert isinstance(off, NoLLM) and off.describe()["provider"] == "none"
    with pytest.raises(LLMUnavailable):
        off.chat([])
    monkeypatch.setenv("LLM_PROVIDER", "gemini")
    with pytest.raises(ValueError, match="tidak dikenal"):
        make_llm()


# ---------- aturan obrolan: pertanyaan umum boleh, data usaha tidak ----------
@pytest.mark.parametrize("text", [
    "Ibu kota Jepang itu Tokyo, Kak.",
    "Indonesia merdeka tahun 1945, Kak, tepatnya 17 Agustus.",
    "Dua ditambah dua itu 4, Kak.",
    "Air mendidih di suhu 100 derajat Celsius, Kak.",
])
def test_general_knowledge_with_numbers_is_allowed(text):
    assert safe_chat(text) == text


@pytest.mark.parametrize("text", [
    "Es teh kami cuma Rp5.000, Kak.",
    "Harga es teh 5rb saja, Kak.",
    "Cuma lima ribu rupiah kok, Kak.",
    "Kami buka jam 9 pagi sampai 10 malam, Kak.",
    "Ada diskon 20% hari ini, Kak.",
    "Omzet kemarin naik 15 persen, Kak.",
    "Promo ini berlaku untuk 3 pembelian, Kak.",
    "Pesananmu sedang diproses, Kak.",
    "你好，Kak!",
])
def test_business_claims_prices_actions_and_cjk_are_dropped(text):
    assert safe_chat(text) is None


def test_menu_names_the_user_did_not_say_are_dropped():
    assert safe_chat("Cobain Es Teh Manis kami ya, Kak.", ["Es Teh Manis"]) is None
    assert safe_chat("Cobain yang segar-segar ya, Kak.", ["Es Teh Manis"])


def test_replies_longer_than_the_limit_are_cut_at_a_sentence():
    text = "Kalimat pertama yang cukup jelas, Kak. " + "Kata " * 120
    out = safe_chat(text)
    assert out == "Kalimat pertama yang cukup jelas, Kak." and len(out) <= 480
