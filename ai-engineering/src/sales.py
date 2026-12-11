"""Analisis penjualan untuk chatbot pemilik.

Setiap fungsi mengembalikan teks Indonesia siap tampil. Seluruh angka dihitung di sini,
tidak pernah oleh model bahasa.
"""
from __future__ import annotations

import re
import sqlite3
from contextlib import closing
from datetime import date, timedelta

from parsing import DRINK_GROUPS, Period, fmt_date, month_period

# Bukan menu: rokok titipan, jasa/sewa, kemasan, tambahan, dan baris "CUSTOM" tanpa nama.
# Tetap dihitung di omzet, hanya tidak ikut peringkat menu.
NON_MENU_ITEMS = ("CUSTOM", "ES", "ES BATU", "CIKI", "KARAOKE", "EKSTEN JAM", "CHARGE", "SEWA BUFFET",
                  "KANTONG", "PLASTIK", "BOX", "BOX KONI GARUT")


def menu_only(column: str = "") -> str:
    """Klausa SQL untuk membuang baris non-menu."""
    names = ", ".join(f"'{n}'" for n in NON_MENU_ITEMS)
    return (f"{column}grp != 'KONSINYASI' AND {column}item NOT IN ({names}) "
            f"AND {column}item NOT LIKE 'ADDITIONAL%'")


NOT_MENU = menu_only()
# kata pertanyaan yang tidak pernah dianggap nama menu
NOT_MENU_WORDS = set(
    "penjualan jual terjual dijual omzet pendapatan ringkasan ringkas performa data info total jumlah porsi "
    "berapa banyak laku laris order transaksi pelanggan belanja rata menu item makanan minuman kategori "
    "bulan minggu hari tahun tanggal tgl jam lalu ini kemarin kemaren terakhir belakang sampai hingga dari "
    "januari februari maret april mei juni juli agustus september oktober november desember "
    "yang dan di ke untuk dengan sama atau apa apakah gimana bagaimana kalau kalo terus coba tolong dong "
    "saya aku kita kami sudah udah ada saran bandingkan banding dibanding naik turun cek lihat nya sih ya "
    "per es".split())
BIG_ORDER = 960_000  # sekitar persentil 99 nilai order (katering/rombongan)
WEEKDAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu"]


def rp(value: float) -> str:
    sign = "-" if value < 0 else ""
    return f"{sign}Rp{abs(round(value)):,}".replace(",", ".")


def num(value: float) -> str:
    return f"{round(value):,}".replace(",", ".")


def change(now: float, before: float) -> str:
    if before <= 0:
        return "tidak ada pembanding"
    pct = (now - before) / before * 100
    word = "naik" if pct > 0.05 else "turun" if pct < -0.05 else "tetap"
    return f"{word} {abs(pct):.1f}%".replace(".", ",") if word != "tetap" else "tetap"


class SalesData:
    def __init__(self, path: str):
        self.path = path
        first, last = self._q("SELECT MIN(day), MAX(day) FROM sales")[0]
        self.first, self.last = date.fromisoformat(first), date.fromisoformat(last)
        self._items = None

    @property
    def items(self) -> list[str]:
        if self._items is None:
            self._items = [r[0] for r in self._q(f"SELECT item FROM sales WHERE {NOT_MENU} "
                                                 "GROUP BY item HAVING SUM(qty) > 0")]
        return self._items

    def menu_words(self, text: str) -> list[str]:
        """Kata di `text` yang menunjuk satu menu (semuanya ada pada minimal satu nama item)."""
        picked, matches = [], [set(i.lower().replace("-", " ").split()) for i in self.items]
        for word in re.findall(r"[a-z0-9]+", text.lower()):
            if word in NOT_MENU_WORDS or word.isdigit() or word in picked:
                continue
            narrowed = [m for m in matches if word in m]
            if narrowed:
                picked.append(word)
                matches = narrowed
        return picked

    def _q(self, sql: str, params=()):
        # koneksi read-only per query: aman dipakai antar thread FastAPI
        with closing(sqlite3.connect(f"file:{self.path}?mode=ro", uri=True)) as con:
            return con.execute(sql, params).fetchall()

    # ---------- periode ----------
    def default_period(self) -> Period:
        return Period(self.last - timedelta(days=29), self.last,
                      f"30 hari terakhir (data s.d. {fmt_date(self.last)})")

    def clip(self, p: Period) -> Period | None:
        """Potong periode ke rentang data; None bila tidak beririsan."""
        start, end = max(p.start, self.first), min(p.end, self.last)
        if start > end:
            return None
        label = p.label
        if (start, end) != (p.start, p.end):
            label += f" (data {fmt_date(start)} - {fmt_date(end)})"
        return Period(start, end, label, p.kind)

    def previous(self, p: Period) -> Period | None:
        """Periode pembanding sepanjang periode `p` (yang sudah di-clip)."""
        if p.kind == "month":
            prev_end = p.start.replace(day=1) - timedelta(days=1)
            prev = month_period(prev_end.year, prev_end.month)
            full = (p.end + timedelta(days=1)).day == 1
            if not full:  # bulan berjalan: bandingkan jumlah hari yang sama
                end = prev.start.replace(day=min(p.end.day, prev.end.day))
                prev = Period(prev.start, end, f"1-{end.day} {prev.label}", "month")
        else:
            days = (p.end - p.start).days + 1
            # minggu dibandingkan dengan hari yang sama minggu sebelumnya
            end = p.end - timedelta(days=7) if p.kind == "week" else p.start - timedelta(days=1)
            start = end - timedelta(days=days - 1)
            prev = Period(start, end, fmt_date(start) if start == end else f"{fmt_date(start)} - {fmt_date(end)}")
        return prev if prev.start >= self.first else None

    def no_data(self, p: Period) -> str:
        return (f"Belum ada data penjualan untuk {p.label}. "
                f"Data tersedia {fmt_date(self.first)} - {fmt_date(self.last)}.")

    def _range(self, p: Period):
        return (p.start.isoformat(), p.end.isoformat())

    def _totals(self, p: Period):
        revenue, orders, qty, costed = self._q(
            "SELECT COALESCE(SUM(amount),0), COUNT(DISTINCT CASE WHEN qty>0 THEN order_no END), "
            "COALESCE(SUM(qty),0), COALESCE(SUM(CASE WHEN cost!=0 THEN amount END),0) "
            "FROM sales WHERE day BETWEEN ? AND ?", self._range(p))[0]
        return {"revenue": revenue, "orders": orders, "qty": qty, "costed": costed}

    # ---------- alat ----------
    def summary(self, p: Period, compare: Period | None = None) -> str:
        now = self._totals(p)
        prev = compare or self.previous(p)
        before = self._totals(prev) if prev else None
        avg = now["revenue"] / max(now["orders"], 1)

        def vs(key, value, base):
            return f" ({change(value, base[key])})" if base else ""

        lines = [f"Ringkasan penjualan {p.label}:",
                 f"- Omzet bersih: {rp(now['revenue'])}{vs('revenue', now['revenue'], before)}",
                 f"- Jumlah order: {num(now['orders'])}{vs('orders', now['orders'], before)}",
                 f"- Porsi/item terjual: {num(now['qty'])}{vs('qty', now['qty'], before)}",
                 f"- Rata-rata per order: {rp(avg)}"]
        if before:
            lines.append(f"Pembanding {prev.label}: omzet {rp(before['revenue'])}, {num(before['orders'])} order.")
        big_n, big_sum = self._q(
            "SELECT COUNT(*), COALESCE(SUM(total),0) FROM (SELECT SUM(amount) total FROM sales "
            "WHERE day BETWEEN ? AND ? GROUP BY order_no) WHERE total > ?", (*self._range(p), BIG_ORDER))[0]
        if big_n:
            lines.append(f"Termasuk {big_n} order besar (di atas {rp(BIG_ORDER)}) senilai {rp(big_sum)}.")
        covered = now["costed"] / now["revenue"] if now["revenue"] > 0 else 0
        if covered < 0.95:
            lines.append(f"Laba tidak dihitung: HPP di Olsera baru terisi untuk {covered:.0%} omzet.")
        return "\n".join(lines)

    def _by_item(self, p: Period, category=None, regular_only=False) -> dict[str, tuple[float, float]]:
        sql = f"SELECT item, SUM(qty), SUM(amount) FROM sales WHERE day BETWEEN ? AND ? AND {NOT_MENU}"
        params = list(self._range(p))
        if regular_only:  # tanpa order katering/rombongan
            sql += (" AND order_no NOT IN (SELECT order_no FROM sales GROUP BY order_no "
                    f"HAVING SUM(amount) > {BIG_ORDER})")
        if category:
            groups = category[1]
            if groups is None:  # makanan = selain minuman
                sql += f" AND grp NOT IN ({','.join('?' * len(DRINK_GROUPS))})"
                params += DRINK_GROUPS
            else:
                sql += f" AND grp IN ({','.join('?' * len(groups))})"
                params += groups
        return {i: (q, a) for i, q, a in self._q(sql + " GROUP BY item", params)}

    def top_items(self, p: Period, category=None, by_revenue=False, worst=False, limit=5) -> str:
        sold = self._by_item(p, category)
        unsold = []
        if worst:
            # menu yang masih dijual = terjual dalam 90 hari sebelum akhir periode
            active = self._by_item(Period(p.end - timedelta(days=89), p.end, ""), category)
            unsold = sorted((i for i, (q, _) in active.items() if q > 0 and sold.get(i, (0, 0))[0] <= 0),
                            key=lambda i: (-active[i][0], i))
        key = 1 if by_revenue else 0
        rows = sorted(((i, v) for i, v in sold.items() if v[key] > 0),
                      key=lambda kv: (kv[1][key], kv[0]), reverse=not worst)
        label = f" kategori {category[0]}" if category else ""
        title = "Menu paling sepi" if worst else "Menu terlaris"
        if not rows:
            return f"Tidak ada penjualan{label} pada {p.label}."
        head = f"{title}{label} {p.label} (urut {'omzet' if by_revenue else 'jumlah terjual'}):"
        lines = [head] + [f"{n}. {item.title()} - {num(q)} terjual, {rp(a)}"
                          for n, (item, (q, a)) in enumerate(rows[:limit], 1)]
        if unsold:
            names = ", ".join(i.title() for i in unsold[:limit])
            lines.append(f"Selain itu {len(unsold)} menu yang terjual dalam 90 hari terakhir tidak laku "
                         f"sama sekali di periode ini, di antaranya: {names}.")
        return "\n".join(lines)

    def item_sales(self, p: Period, words=None, category=None, compare: Period | None = None, limit=8) -> str:
        """Penjualan satu menu (semua variannya) atau satu kategori."""
        def pick(period):
            sold = self._by_item(period, None if words else category)
            if words:
                sold = {i: v for i, v in sold.items() if set(words) <= set(i.lower().replace("-", " ").split())}
            return sold

        label = " ".join(words).title() if words else f"kategori {category[0]}"
        now = pick(p)
        qty, amount = sum(q for q, _ in now.values()), sum(a for _, a in now.values())
        prev = compare or self.previous(p)
        before = pick(prev) if prev else None
        lines = [f"Penjualan {label} {p.label}:"]
        if qty <= 0:
            lines.append("- Tidak ada yang terjual pada periode ini.")
        else:
            lines.append(f"- Total: {num(qty)} porsi, {rp(amount)}")
            rows = sorted(((i, v) for i, v in now.items() if v[0] > 0), key=lambda kv: (-kv[1][0], kv[0]))
            if len(rows) > 1:
                lines += [f"- {i.title()}: {num(q)} porsi, {rp(a)}" for i, (q, a) in rows[:limit]]
                if len(rows) > limit:
                    lines.append(f"- dan {len(rows) - limit} menu lain.")
        if before is not None:
            old = sum(q for q, _ in before.values())
            lines.append(f"Pembanding {prev.label}: {num(old)} porsi ({change(qty, old)}).")
        return "\n".join(lines)

    def trend(self, p: Period, category=None, limit=5) -> str:
        prev = self.previous(p)
        if not prev:
            return f"Tidak ada periode pembanding sebelum {p.label} di data."
        now, before = self._by_item(p, category, True), self._by_item(prev, category, True)
        diff = sorted(((i, before.get(i, (0, 0))[0], now.get(i, (0, 0))[0]) for i in {*now, *before}),
                      key=lambda r: (r[2] - r[1], r[0]))
        down = [r for r in diff if r[2] < r[1]][:limit]
        up = [r for r in reversed(diff) if r[2] > r[1]][:limit]
        row = lambda r: f"- {r[0].title()}: {num(r[1])} -> {num(r[2])} porsi"
        return "\n".join([f"Perubahan {p.label} dibanding {prev.label} (tanpa order katering):", "Naik:", *map(row, up),
                          "Turun:", *map(row, down)])

    def busy_times(self, p: Period) -> str:
        rows = self._q("SELECT day, hour, COUNT(DISTINCT order_no) FROM sales "
                       "WHERE day BETWEEN ? AND ? AND qty>0 GROUP BY day, hour", self._range(p))
        if not rows:
            return self.no_data(p)
        hours, per_day = {}, {}
        for day, hour, n in rows:
            hours[hour] = hours.get(hour, 0) + n
            per_day[day] = per_day.get(day, 0) + n
        weekdays = {}
        for day, n in per_day.items():
            weekdays.setdefault(date.fromisoformat(day).weekday(), []).append(n)
        avg = sorted(((sum(v) / len(v), WEEKDAYS[k]) for k, v in weekdays.items()), reverse=True)
        top = sorted(hours.items(), key=lambda kv: -kv[1])[:3]
        return "\n".join([f"Waktu ramai {p.label}:",
                          "Jam teramai: " + ", ".join(f"{h:02d}.00 ({num(n)} order)" for h, n in top),
                          "Rata-rata order per hari: " + ", ".join(f"{d} {num(a)}" for a, d in avg)])

    def pairs(self, p: Period, menu: str = "", limit=5) -> str:
        base = ("FROM sales a JOIN sales b ON a.order_no=b.order_no AND a.item<b.item "
                "WHERE a.day BETWEEN ? AND ? AND a.qty>0 AND b.qty>0 "
                "AND a.item!='NASI PUTIH' AND b.item!='NASI PUTIH' "
                f"AND {menu_only('a.')} AND {menu_only('b.')}")
        params = list(self._range(p))
        words = menu.upper().split()
        if words:
            like_a = " AND ".join("a.item LIKE ?" for _ in words)
            like_b = like_a.replace("a.item", "b.item")
            base += f" AND (({like_a}) OR ({like_b}))"
            params += [f"%{w}%" for w in words] * 2
        rows = self._q(f"SELECT a.item, b.item, COUNT(DISTINCT a.order_no) n {base} "
                       f"GROUP BY a.item, b.item ORDER BY n DESC, a.item LIMIT {int(limit)}", params)
        about = f" dengan {menu}" if words else ""
        if not rows:
            return f"Tidak ditemukan pasangan menu{about} pada {p.label}."
        return "\n".join([f"Menu yang sering dipesan bersama{about} ({p.label}, di luar nasi putih):"]
                         + [f"- {a.title()} + {b.title()}: {num(n)} order" for a, b, n in rows])
