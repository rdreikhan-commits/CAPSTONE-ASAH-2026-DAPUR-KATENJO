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
            period = build(m)
            if period:  # None = tanggal tidak ada di kalender, mis. 31 november
                found.append((m.start(), period))
            t = t[: m.start()] + " " * len(m.group()) + t[m.end():]  # cegah cocok dua kali

    monday = today - timedelta(days=today.weekday())
    one = timedelta(days=1)

    def day(y: int, m: int, d: int) -> date | None:
        try:
            return date(y, m, d)
        except ValueError:
            return None

    def year_of(month: int, text: str | None) -> int:
        if text:
            return int(text) + (2000 if len(text) == 2 else 0)
        return today.year if month <= today.month else today.year - 1

    def span(first: date | None, last: date | None) -> Period | None:
        if not first or not last or first > last:
            return None
        if first == last:  # satu hari dibandingkan dengan hari yang sama minggu sebelumnya
            return Period(first, last, fmt_date(first), "week")
        return Period(first, last, f"{fmt_date(first)} - {fmt_date(last)}")

    def named_range(m):
        month = MONTHS.index(m[3]) + 1
        y = year_of(month, m[4])
        return span(day(y, month, int(m[1])), day(y, month, int(m[2])))

    def named_day(m):
        month = MONTHS.index(m[2]) + 1
        d = day(year_of(month, m[3]), month, int(m[1]))
        return span(d, d)

    def numeric_day(m):
        month = int(m[2])
        d = day(year_of(month, m[3]), month, int(m[1])) if 1 <= month <= 12 else None
        return span(d, d)

    def day_of_month(m):
        number, which = int(m[1]), m[2] or ""
        back = 1 if ("lalu" in which or "kemar" in which) else 0
        if not which and number > today.day:  # "tanggal 28" di awal bulan = bulan sebelumnya
            back = 1
        d = day(*_shift_month(today, back), number)
        return span(d, d)

    names = "|".join(MONTHS)
    prefix = r"(?:\b(?:tanggal|tgl)\.?\s*)?"
    take(prefix + r"\b(\d{1,2})\s*(?:-|–|sampai|hingga|s\.?d\.?)\s*(?:tanggal\s+)?(\d{1,2})\s+(" + names +
         r")\b(?:\s+(20\d\d))?", named_range)
    take(prefix + r"\b(\d{1,2})\s+(" + names + r")\b(?:\s+(20\d\d))?", named_day)
    take(prefix + r"\b(\d{1,2})/(\d{1,2})(?:/(20\d\d|\d\d))?\b", numeric_day)
    take(r"\b(?:tanggal|tgl)\.?\s*(\d{1,2})\b(?:\s+(bulan (?:ini|lalu|kemarin|kemaren)))?", day_of_month)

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


def mentions_date(text: str) -> bool:
    """Ada sebutan tanggal. Dipakai untuk memberi tahu bila tanggalnya gagal dibaca."""
    return bool(re.search(r"\b(tanggal|tgl)\b|\b\d{1,2}/\d{1,2}\b|\b\d{1,2}\s+(" + "|".join(MONTHS) + r")\b",
                          text.lower()))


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
