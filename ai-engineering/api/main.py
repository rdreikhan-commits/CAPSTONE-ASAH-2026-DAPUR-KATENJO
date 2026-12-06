"""REST API serving model rekomendasi Dapoer Katendjo.

Jalankan:  uvicorn api.main:app --reload   (dari root folder ai/)
Swagger :  http://localhost:8000/docs
"""
import os
import sys
from pathlib import Path

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field, field_validator

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from recommender import load_itemknn  # noqa: E402
from upgrade import UpgradeRules, parent_of  # noqa: E402

MODEL_PREFIX = os.getenv("MODEL_PREFIX", str(ROOT / "models" / "recommender_itemknn_v1"))
UPGRADE_RULES = os.getenv("UPGRADE_RULES", str(ROOT / "config" / "upgrade_rules.json"))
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
    recommendations: list[RecommendationItem]
    upgrades: list[UpgradeItem]
    unknown_items: list[str]
    fallback_used: bool
    model_version: str


@app.get("/health")
def health():
    return {"status": "ok" if MODEL else "model_unavailable", "model_version": META.get("model_version"),
            "upgrade_rules": len(UPGRADES.by_from), "error": LOAD_ERROR}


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
