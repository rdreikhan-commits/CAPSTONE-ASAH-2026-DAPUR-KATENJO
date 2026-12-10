"""Uji unit generate_insights/generate_narrative (src/financial_narrative.py)."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from financial_narrative import (  # noqa: E402
    FinancialMetrics,
    generate_insights,
    generate_narrative,
    order_by_severity,
)

BASE = dict(
    period_label="Bulanan",
    net_revenue=10_000_000,
    gross_profit=6_500_000,
    gross_margin_pct=65.0,
    net_profit=1_200_000,
    net_margin_pct=12.0,
    total_cash_opex=3_000_000,
    net_operating_cash_flow=1_500_000,
)


def by_id(insights):
    return {i.id: i for i in insights}


def test_healthy_business_all_good_or_info():
    m = FinancialMetrics(**BASE, top_seller_name="Kopi Susu Gula Aren", top_seller_qty=42)
    insights = generate_insights(m)
    ids = by_id(insights)
    assert ids["net_profit"].severity == "good"
    assert ids["gross_margin"].severity == "good"
    assert ids["cash_flow"].severity == "good"
    assert ids["low_stock"].severity == "good"
    assert ids["top_seller"].severity == "info"
    assert "Kopi Susu Gula Aren" in ids["top_seller"].text
    assert "42" in ids["top_seller"].text


def test_loss_making_period_flags_warning():
    m = FinancialMetrics(**{**BASE, "net_profit": -800_000, "net_margin_pct": -8.0})
    ids = by_id(generate_insights(m))
    assert ids["net_profit"].severity == "warning"
    assert "rugi" in ids["net_profit"].text.lower()


def test_low_gross_margin_flags_warning_vs_watch_band():
    low = FinancialMetrics(**{**BASE, "gross_margin_pct": 30.0})
    watch = FinancialMetrics(**{**BASE, "gross_margin_pct": 50.0})
    assert by_id(generate_insights(low))["gross_margin"].severity == "warning"
    assert by_id(generate_insights(watch))["gross_margin"].severity == "info"


def test_zero_revenue_skips_margin_insight():
    m = FinancialMetrics(**{**BASE, "net_revenue": 0, "gross_margin_pct": 0})
    ids = by_id(generate_insights(m))
    assert "gross_margin" not in ids


def test_biggest_opex_category_picks_max_and_correct_pct():
    m = FinancialMetrics(**BASE, opex_by_category={"Operasional & Utilitas": 2_000_000,
                                                     "Kemasan & Perlengkapan": 1_000_000})
    text = by_id(generate_insights(m))["biggest_opex"].text
    assert "Operasional & Utilitas" in text
    assert "66.7%" in text or "66.6%" in text


def test_empty_opex_by_category_skips_insight():
    m = FinancialMetrics(**BASE, opex_by_category={})
    assert "biggest_opex" not in by_id(generate_insights(m))


def test_negative_cash_flow_flags_warning():
    m = FinancialMetrics(**{**BASE, "net_operating_cash_flow": -300_000})
    ids = by_id(generate_insights(m))
    assert ids["cash_flow"].severity == "warning"
    assert "negatif" in ids["cash_flow"].text.lower()


def test_low_stock_lists_top_three_and_counts_rest():
    m = FinancialMetrics(**BASE, low_stock_count=5,
                          low_stock_names=["Ayam", "Gula", "Minyak", "Tepung", "Susu"])
    text = by_id(generate_insights(m))["low_stock"].text
    assert "Ayam, Gula, Minyak" in text
    assert "2 bahan lainnya" in text


def test_no_low_stock_is_good():
    m = FinancialMetrics(**BASE, low_stock_count=0, low_stock_names=[])
    assert by_id(generate_insights(m))["low_stock"].severity == "good"


def test_no_top_seller_skips_insight():
    m = FinancialMetrics(**BASE, top_seller_name=None)
    assert "top_seller" not in by_id(generate_insights(m))


def test_narrative_is_space_joined_insight_texts_in_order():
    m = FinancialMetrics(**BASE, top_seller_name="Kopi Susu Gula Aren", top_seller_qty=10)
    insights = generate_insights(m)
    narrative = generate_narrative(insights)
    assert narrative == " ".join(i.text for i in insights)
    assert narrative.startswith(insights[0].text)


def test_order_by_severity_puts_warning_first_then_info_then_good():
    m = FinancialMetrics(**{
        **BASE,
        "net_profit": -800_000,
        "net_margin_pct": -8.0,
    }, opex_by_category={"Operasional & Utilitas": 2_000_000},
       top_seller_name="Kopi Susu Gula Aren", top_seller_qty=10)
    insights = order_by_severity(generate_insights(m))
    severities = [i.severity for i in insights]
    assert severities.index("warning") < severities.index("info")
    assert severities.index("info") < severities.index("good")


def test_order_by_severity_is_stable_within_same_severity():
    m = FinancialMetrics(**BASE, top_seller_name="Kopi Susu Gula Aren", top_seller_qty=10)
    original = generate_insights(m)
    ordered = order_by_severity(original)
    good_ids_original = [i.id for i in original if i.severity == "good"]
    good_ids_ordered = [i.id for i in ordered if i.severity == "good"]
    assert good_ids_original == good_ids_ordered
