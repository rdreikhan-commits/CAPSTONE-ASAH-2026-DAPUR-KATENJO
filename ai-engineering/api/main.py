"""REST API serving model rekomendasi Dapoer Katendjo.

Jalankan:  uvicorn api.main:app --reload   (dari root folder ai/)
Swagger :  http://localhost:8000/docs
"""
import json
import logging
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field, field_validator

log = logging.getLogger("katendjo.api")
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from envfile import load_env  # noqa: E402

load_env(ROOT / ".env")  # harus sebelum pembacaan os.getenv di bawah; variabel yang sudah di-export tidak ditimpa
from chatbot import Chatbot  # noqa: E402
from expense_classifier import load_softmax  # noqa: E402
from financial_narrative import (  # noqa: E402
    FinancialMetrics,
    generate_insights,
    generate_narrative,
    order_by_severity,
)
from llm import make_llm  # noqa: E402
from recommender import load_itemknn  # noqa: E402
from sales import SalesData  # noqa: E402
from upgrade import UpgradeRules, parent_of  # noqa: E402

MODEL_PREFIX = os.getenv("MODEL_PREFIX", str(ROOT / "models" / "recommender_itemknn_v1"))
EXPENSE_MODEL_PATH = os.getenv("EXPENSE_MODEL_PATH", str(ROOT / "models" / "expense_classifier_logreg_v1.json"))
UPGRADE_RULES = os.getenv("UPGRADE_RULES", str(ROOT / "config" / "upgrade_rules.json"))
SALES_DB = os.getenv("SALES_DB", str(ROOT / "work" / "sales.db"))  # dibuat oleh scripts/10_build_sales_db.py
MENU_MAPPING = ROOT / "config" / "menu_mapping.json"
AI_API_KEY = os.getenv("AI_API_KEY")  # bila di-set, backend wajib mengirim header X-API-Key


def require_key(x_api_key: str | None = Header(default=None)):
    if AI_API_KEY and x_api_key != AI_API_KEY:
        raise HTTPException(status_code=401, detail="X-API-Key tidak valid")

app = FastAPI(title="Dapoer Katendjo AI API", version="1.0.0",
              description="Rekomendasi menu 'sering dipesan bersama' berbasis riwayat transaksi Olsera.")

try:
    MODEL, META = load_itemknn(MODEL_PREFIX)
except Exception as e:  # model gagal dimuat -> API tetap hidup, endpoint memberi 503
    MODEL, META, LOAD_ERROR = None, {}, str(e)
else:
    LOAD_ERROR = None

try:
    UPGRADES = UpgradeRules.load(UPGRADE_RULES)
except Exception:  # tanpa file aturan, fitur upgrade nonaktif tapi rekomendasi tetap jalan
    UPGRADES = UpgradeRules([])

try:
    EXPENSE_MODEL, EXPENSE_META = load_softmax(EXPENSE_MODEL_PATH)
except Exception as e:  # model gagal dimuat -> endpoint memberi 503, endpoint lain tetap jalan
    EXPENSE_MODEL, EXPENSE_META, EXPENSE_LOAD_ERROR = None, {}, str(e)
else:
    EXPENSE_LOAD_ERROR = None


class RecommendationRequest(BaseModel):
    cart_items: list[str] = Field(..., max_length=50, description="Nama menu di keranjang (sesuai nama di Olsera)",
                                  examples=[["AYAM GORENG - PEJANTAN", "NASI PUTIH"]])
    limit: int = Field(5, ge=1, le=10)

    @field_validator("cart_items")
    @classmethod
    def clean(cls, v):
        v = [s.strip().upper() for s in v if s and s.strip()]
        if not v:
            raise ValueError("cart_items tidak boleh kosong")
        return v


class RecommendationItem(BaseModel):
    product_name: str
    score: float
    reason: str
    recommendation_type: str  # cross_sell | popular


class UpgradeItem(BaseModel):
    from_item: str
    to_item: str
    extra_price: int
    reason: str


class RecommendationResponse(BaseModel):
    model_config = {"protected_namespaces": ()}

    recommendations: list[RecommendationItem]
    upgrades: list[UpgradeItem]
    unknown_items: list[str]
    fallback_used: bool
    model_version: str


@app.get("/health")
def health():
    return {"status": "ok" if MODEL else "model_unavailable", "model_version": META.get("model_version"),
            "upgrade_rules": len(UPGRADES.by_from), "error": LOAD_ERROR,
            "expense_model_version": EXPENSE_META.get("model_version"), "expense_error": EXPENSE_LOAD_ERROR,
            "sales_db": Path(SALES_DB).exists(),  # False = chatbot pemilik menjawab 503
            "llm": LLM.describe()}  # tanpa kunci; berisi penyedia, model, dan pemakaian hari ini


class ExpenseClassifyRequest(BaseModel):
    desc: str = Field(..., min_length=3, max_length=200,
                      description="Deskripsi pengeluaran, mis. 'Beli ayam boiler 10kg (tunai)'",
                      examples=["Restock ayam boiler 10kg (tunai)"])

    @field_validator("desc")
    @classmethod
    def clean(cls, v):
        v = v.strip()
        if not v:
            raise ValueError("desc tidak boleh kosong")
        return v


class AccountGuess(BaseModel):
    no_rek: str
    nama_rek: str
    probability: float


class ExpenseClassifyResponse(BaseModel):
    model_config = {"protected_namespaces": ()}

    no_rek: str
    nama_rek: str
    jenis: str
    confidence: float
    top3: list[AccountGuess]
    model_version: str


EXPENSE_ACCOUNTS = json.loads((ROOT / "config" / "expense_accounts.json").read_text(encoding="utf-8"))["akun"]
NAMA_TO_NOREK = {a["nama_rek"]: a["no_rek"] for a in EXPENSE_ACCOUNTS}
NAMA_TO_JENIS = {a["nama_rek"]: a["jenis"] for a in EXPENSE_ACCOUNTS}


@app.post("/api/v1/expense/classify", response_model=ExpenseClassifyResponse, dependencies=[Depends(require_key)])
def classify_expense(req: ExpenseClassifyRequest):
    if EXPENSE_MODEL is None:
        raise HTTPException(status_code=503, detail="Model klasifikasi pengeluaran belum tersedia")
    proba = EXPENSE_MODEL.predict_proba(req.desc)
    ranked = sorted(proba.items(), key=lambda kv: -kv[1])
    top = ranked[0]
    return ExpenseClassifyResponse(
        no_rek=NAMA_TO_NOREK.get(top[0], ""), nama_rek=top[0], jenis=NAMA_TO_JENIS.get(top[0], ""),
        confidence=round(top[1], 4),
        top3=[AccountGuess(no_rek=NAMA_TO_NOREK.get(n, ""), nama_rek=n, probability=round(p, 4))
              for n, p in ranked[:3]],
        model_version=EXPENSE_META["model_version"],
    )


class FinancialMetricsRequest(BaseModel):
    period_label: str = Field(..., min_length=1, max_length=40, examples=["Bulanan"])
    net_revenue: float
    gross_profit: float
    gross_margin_pct: float
    net_profit: float
    net_margin_pct: float
    total_cash_opex: float
    net_operating_cash_flow: float
    opex_by_category: dict[str, float] = Field(default_factory=dict)
    low_stock_count: int = Field(default=0, ge=0)
    low_stock_names: list[str] = Field(default_factory=list, max_length=50)
    top_seller_name: str | None = None
    top_seller_qty: int | None = None


class InsightItem(BaseModel):
    id: str
    severity: Literal["good", "warning", "info"]
    text: str


class FinancialNarrativeResponse(BaseModel):
    narrative: str
    insights: list[InsightItem]
    generated_at: str


@app.post("/api/v1/finance/narrative", response_model=FinancialNarrativeResponse,
          dependencies=[Depends(require_key)])
def finance_narrative(req: FinancialMetricsRequest):
    metrics = FinancialMetrics(**req.model_dump())
    insights = order_by_severity(generate_insights(metrics))
    narrative = generate_narrative(insights)
    return FinancialNarrativeResponse(
        narrative=narrative,
        insights=[InsightItem(id=i.id, severity=i.severity, text=i.text) for i in insights],
        generated_at=datetime.now(timezone.utc).isoformat(),
    )


@app.post("/api/v1/recommendations", response_model=RecommendationResponse, dependencies=[Depends(require_key)])
def recommend(req: RecommendationRequest):
    if MODEL is None:
        raise HTTPException(status_code=503, detail="Model rekomendasi belum tersedia")
    unknown = [i for i in req.cart_items if i not in MODEL.idx_]
    # Varian lain dari menu yang sudah ada di keranjang (mis. GUDEG - PORSI saat ada GUDEG - RAMES)
    # bukan cross-sell; perubahan ukuran/jenis hanya lewat aturan upgrade yang disetujui.
    cart_parents = {parent_of(i) for i in req.cart_items}
    recs = [r for r in MODEL.recommend(req.cart_items, req.limit + 10)
            if parent_of(r.item) not in cart_parents][: req.limit]
    return RecommendationResponse(
        recommendations=[RecommendationItem(product_name=r.item, score=r.score, reason=r.reason,
                                            recommendation_type=r.type) for r in recs],
        upgrades=[UpgradeItem(**u.__dict__) for u in UPGRADES.suggest(req.cart_items)],
        unknown_items=unknown,
        fallback_used=any(r.type == "popular" for r in recs),
        model_version=META["model_version"],
    )


# ================= Chatbot (model bahasa lewat llm.py) =================
LLM = make_llm()  # OpenRouter bila OPENROUTER_API_KEY ada, selain itu Ollama; LLM_PROVIDER=none mematikan
try:
    MAPPING = json.loads(MENU_MAPPING.read_text(encoding="utf-8"))["mapping"]
except Exception:  # tanpa pemetaan, chatbot tetap jalan tanpa rekomendasi
    MAPPING = []


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(..., max_length=4000)


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=300)
    history: list[ChatTurn] = Field(default_factory=list, max_length=10)

    def turns(self):
        return [t.model_dump() for t in self.history]


class CustomerChatRequest(ChatRequest):
    catalog: dict = Field(..., description="menus, promos, outlet, memberRules dari backend aplikasi")
    cart: list[str] = Field(default_factory=list, max_length=50, description="id menu di keranjang")


class OwnerChatRequest(ChatRequest):
    promos: list[dict] = Field(default_factory=list)


@app.post("/api/v1/chat/customer", dependencies=[Depends(require_key)])
def chat_customer(req: CustomerChatRequest):
    bot = Chatbot(LLM, recommender=MODEL, mapping=MAPPING)  # sengaja tanpa data penjualan
    return bot.customer(req.message, req.turns(), req.catalog, req.cart)


SALES_DB_MISSING = ("Data penjualan Olsera tidak tersedia di server ini, jadi asisten pemilik belum bisa menjawab. "
                    "Fitur ini hanya bisa dipakai di server lokal tempat data penjualan disimpan.")


@app.post("/api/v1/chat/owner", dependencies=[Depends(require_key)])
def chat_owner(req: OwnerChatRequest):
    if not Path(SALES_DB).exists():
        # Pesan ini ditampilkan ke pemilik di layar chat; petunjuk teknis cukup di log server.
        log.warning("chat pemilik ditolak: %s tidak ada (bangun dengan scripts/10_build_sales_db.py)", SALES_DB)
        raise HTTPException(status_code=503, detail=SALES_DB_MISSING)
    return Chatbot(LLM, sales=SalesData(SALES_DB)).owner(req.message, req.turns(), req.promos)
