"""Ringkasan keuangan naratif + insight bundling.

Beda dari recommender/expense_classifier: di sini TIDAK ada model yang dilatih.
Angka keuangan (pendapatan, margin, HPP, arus kas) sudah dihitung persis oleh
`computeFinancialStatements` di frontend (src/lib/accounting.ts) -- itu business
logic akuntansi yang harus akurat 100%, bukan sesuatu yang pantas didekati
secara statistik/LLM (resiko salah angka/halusinasi tidak bisa diterima untuk
laporan keuangan). Yang dikerjakan di sini murni data-to-text generation:
deteksi insight berbasis aturan dari angka yang sudah pasti benar, lalu
digabung ("bundling") jadi satu ringkasan naratif Bahasa Indonesia yang enak
dibaca pemilik usaha.

Lihat README bagian 13 untuk alasan desain lebih lengkap dan keterbatasannya.
"""
from __future__ import annotations

from dataclasses import dataclass, field

# Acuan umum margin kotor usaha F&B (rule of thumb industri, BUKAN diturunkan
# dari riwayat Dapoer Katendjo sendiri -- ledger aplikasi masih terlalu baru
# untuk menghitung ambang spesifik outlet ini).
GROSS_MARGIN_HEALTHY = 60.0
GROSS_MARGIN_WATCH = 45.0


def _rupiah(n: float) -> str:
    n = round(n)
    sign = "-Rp " if n < 0 else "Rp "
    return sign + f"{abs(int(n)):,}".replace(",", ".")


@dataclass
class Insight:
    id: str
    severity: str  # "good" | "warning" | "info"
    text: str


@dataclass
class FinancialMetrics:
    period_label: str
    net_revenue: float
    gross_profit: float
    gross_margin_pct: float
    net_profit: float
    net_margin_pct: float
    total_cash_opex: float
    net_operating_cash_flow: float
    opex_by_category: dict[str, float] = field(default_factory=dict)
    low_stock_count: int = 0
    low_stock_names: list[str] = field(default_factory=list)
    top_seller_name: str | None = None
    top_seller_qty: int | None = None


def generate_insights(m: FinancialMetrics) -> list[Insight]:
    insights: list[Insight] = []
    period = m.period_label.lower()

    if m.net_profit >= 0:
        insights.append(Insight(
            "net_profit", "good",
            f"Bisnis mencatat laba bersih {_rupiah(m.net_profit)} "
            f"({m.net_margin_pct}% dari penjualan) periode {period}.",
        ))
    else:
        insights.append(Insight(
            "net_profit", "warning",
            f"Bisnis mengalami rugi bersih {_rupiah(abs(m.net_profit))} periode {period} "
            f"-- perlu ditinjau segera.",
        ))

    if m.net_revenue > 0:
        if m.gross_margin_pct >= GROSS_MARGIN_HEALTHY:
            insights.append(Insight(
                "gross_margin", "good",
                f"Margin kotor {m.gross_margin_pct}% tergolong sehat untuk usaha F&B "
                f"(acuan umum {GROSS_MARGIN_HEALTHY:.0f}-70%).",
            ))
        elif m.gross_margin_pct >= GROSS_MARGIN_WATCH:
            insights.append(Insight(
                "gross_margin", "info",
                f"Margin kotor {m.gross_margin_pct}% masih di bawah acuan umum F&B "
                f"({GROSS_MARGIN_HEALTHY:.0f}-70%), ada ruang efisiensi HPP bahan baku.",
            ))
        else:
            insights.append(Insight(
                "gross_margin", "warning",
                f"Margin kotor {m.gross_margin_pct}% cukup rendah -- HPP bahan baku "
                f"menekan profitabilitas, perlu dicek harga jual atau porsi.",
            ))

    if m.opex_by_category and m.total_cash_opex > 0:
        cat, amount = max(m.opex_by_category.items(), key=lambda kv: kv[1])
        pct = round(amount / m.total_cash_opex * 100, 1)
        insights.append(Insight(
            "biggest_opex", "info",
            f"Beban operasional terbesar adalah \"{cat}\" sebesar {_rupiah(amount)} "
            f"({pct}% dari total beban operasional periode {period}).",
        ))

    if m.net_operating_cash_flow < 0:
        insights.append(Insight(
            "cash_flow", "warning",
            f"Arus kas operasional negatif sebesar {_rupiah(abs(m.net_operating_cash_flow))} "
            f"-- kas keluar lebih besar dari kas masuk periode {period}.",
        ))
    else:
        insights.append(Insight(
            "cash_flow", "good",
            f"Arus kas operasional positif sebesar {_rupiah(m.net_operating_cash_flow)} periode {period}.",
        ))

    if m.low_stock_count > 0:
        names = m.low_stock_names[:3]
        names_text = ", ".join(names)
        sisa = m.low_stock_count - len(names)
        if sisa > 0:
            names_text += f", dan {sisa} bahan lainnya"
        insights.append(Insight(
            "low_stock", "warning",
            f"{m.low_stock_count} bahan baku sudah di bawah ambang batas stok, termasuk "
            f"{names_text}. Segera restock.",
        ))
    else:
        insights.append(Insight(
            "low_stock", "good",
            "Seluruh bahan baku masih di atas ambang batas minimum stok.",
        ))

    if m.top_seller_name:
        qty_text = f" (terjual {m.top_seller_qty}x)" if m.top_seller_qty is not None else ""
        insights.append(Insight(
            "top_seller", "info",
            f"Menu terlaris saat ini: {m.top_seller_name}{qty_text}.",
        ))

    return insights


_SEVERITY_ORDER = {"warning": 0, "info": 1, "good": 2}


def order_by_severity(insights: list[Insight]) -> list[Insight]:
    """Urutkan insight: warning (paling mendesak) lebih dulu, lalu info, lalu good.

    Urutan asli dari generate_insights() mengikuti alur cerita laporan keuangan
    (laba -> margin -> beban -> arus kas -> stok -> menu terlaris), yang cocok
    untuk nalar unit test per-insight tapi bisa menyembunyikan warning di akhir
    paragraf. Sort ini stabil (urutan relatif dalam severity yang sama tetap
    terjaga) sehingga dipakai sebelum narasi/daftar insight ditampilkan ke pemilik.
    """
    return sorted(insights, key=lambda i: _SEVERITY_ORDER.get(i.severity, 99))


def generate_narrative(insights: list[Insight]) -> str:
    return " ".join(i.text for i in insights)
