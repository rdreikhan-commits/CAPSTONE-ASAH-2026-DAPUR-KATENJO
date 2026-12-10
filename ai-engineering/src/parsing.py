"""Membaca periode, kategori, dan budget dari pertanyaan berbahasa Indonesia.

Sengaja dikerjakan kode, bukan model: model 2B sering salah menghitung tanggal.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date, timedelta

MONTHS = ["januari", "februari", "maret", "april", "mei", "juni", "juli", "agustus",
          "september", "oktober", "november", "desember"]
MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"]


@dataclass(frozen=True)
class Period:
    start: date
    end: date          # inklusif
    label: str
    kind: str = "range"  # "month"/"week" dibandingkan dengan bulan/hari kalender yang setara


def fmt_date(d: date) -> str:
    return f"{d.day} {MONTH_SHORT[d.month - 1]} {d.year}"


def _month_end(y: int, m: int) -> date:
    return date(y + (m == 12), m % 12 + 1, 1) - timedelta(days=1)


def month_period(y: int, m: int) -> Period:
    return Period(date(y, m, 1), _month_end(y, m), f"{MONTHS[m - 1].title()} {y}", "month")


def _shift_month(d: date, back: int) -> tuple[int, int]:
    idx = d.year * 12 + d.month - 1 - back
    return idx // 12, idx % 12 + 1


def parse_periods(text: str, today: date) -> list[Period]:
    """Semua periode yang disebut, urut sesuai kemunculan di kalimat."""
    t = text.lower()
    found: list[tuple[int, Period]] = []

    def take(pattern, build):
        nonlocal t
        for m in list(re.finditer(pattern, t)):
            found.append((m.start(), build(m)))
            t = t[: m.start()] + " " * len(m.group()) + t[m.end():]  # cegah cocok dua kali

    monday = today - timedelta(days=today.weekday())
    one = timedelta(days=1)

    take(r"\b(\d{1,3})\s*hari(\s+(terakhir|ke\s?belakang))?\b",
         lambda m: Period(today - timedelta(days=max(int(m[1]), 1) - 1), today, f"{m[1]} hari terakhir"))
    take(r"\b(\d{1,2})\s*bulan\s+(terakhir|ke\s?belakang)\b",
         lambda m: Period(date(*_shift_month(today, max(int(m[1]), 1) - 1), 1), today, f"{m[1]} bulan terakhir"))
    take(r"\bhari ini\b", lambda m: Period(today, today, "hari ini"))
    take(r"\bminggu (lalu|kemarin|kemaren)\b",
         lambda m: Period(monday - timedelta(days=7), monday - one, "minggu lalu", "week"))
    take(r"\b(minggu ini|seminggu( terakhir)?)\b", lambda m: Period(monday, today, "minggu ini", "week"))
    take(r"\bbulan (lalu|kemarin|kemaren)\b", lambda m: month_period(*_shift_month(today, 1)))
    take(r"\bbulan ini\b", lambda m: month_period(today.year, today.month))
    take(r"\b(kemarin|kemaren)\b", lambda m: Period(today - one, today - one, "kemarin"))
    take(r"\btahun ini\b", lambda m: Period(date(today.year, 1, 1), today, f"tahun {today.year}"))

    def named(m):
        num = MONTHS.index(m[1]) + 1
        year = int(m[2]) if m[2] else (today.year if num <= today.month else today.year - 1)
        return month_period(year, num)

    take(r"\b(" + "|".join(MONTHS) + r")\b(?:\s+(20\d\d))?", named)
    return [p for _, p in sorted(found, key=lambda x: x[0])]


# kata di pertanyaan -> (label, grup Olsera); None = semua grup selain minuman
DRINK_GROUPS = ("COFFEE", "JUICE", "TEA", "MILK BASE", "MOCKTAIL", "READY TO DRINK", "RTD")
SALES_CATEGORIES = [
    (r"\bkopi\b|\bcoffee\b", "kopi", ("COFFEE",)),
    (r"\bjus\b|\bjuice\b", "jus", ("JUICE",)),
    (r"\bteh\b|\btea\b", "teh", ("TEA",)),
    (r"\bminuman\b", "minuman", DRINK_GROUPS),
    (r"\bpaket\b", "paket", ("PAKET",)),
    (r"\bdessert\b|\bcemilan\b|\bcamilan\b", "cemilan/dessert", ("DESSERT", "LIGHT MEALS", "GORENGAN")),
    (r"\bmakanan\b", "makanan", None),
]


def parse_sales_category(text: str):
    t = text.lower()
    for pattern, label, groups in SALES_CATEGORIES:
        if re.search(pattern, t):
            return label, groups
    return None


def parse_budget(text: str) -> int | None:
    """'di bawah 15 ribu', 'maks Rp15.000', 'budget 20k' -> rupiah."""
    m = re.search(r"(?:di\s?bawah|dibawah|maks\w*|max|budget|bujet|kurang dari|under|gak lebih dari)"
                  r"\D{0,12}?(\d[\d.]*)\s*(ribu|rb|k)?\b", text.lower())
    if not m:
        return None
    value = int(m[1].replace(".", ""))
    return value * 1000 if m[2] or value < 1000 else value
