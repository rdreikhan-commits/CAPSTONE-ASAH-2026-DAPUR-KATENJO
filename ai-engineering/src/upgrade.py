"""Saran upgrade varian berbasis aturan.

Sumber aturan: config/upgrade_rules.json, dibangun dari config/upgrade_candidates.csv
hanya untuk baris dengan approved == "ya".
"""
from __future__ import annotations

import json
from dataclasses import dataclass


def parent_of(item: str) -> str:
    """'GUDEG NANGKA - RAMES' -> 'GUDEG NANGKA'."""
    return item.split(" - ")[0].strip()


@dataclass
class Upgrade:
    from_item: str
    to_item: str
    extra_price: int
    reason: str


class UpgradeRules:
    def __init__(self, rules: list[dict], meta: dict | None = None):
        self.meta = meta or {}
        self.by_from = {r["from_item"]: r for r in rules}

    @classmethod
    def load(cls, path: str) -> "UpgradeRules":
        d = json.load(open(path, encoding="utf-8"))
        return cls(d["rules"], d.get("meta"))

    def suggest(self, cart: list[str], limit: int = 2) -> list[Upgrade]:
        cart_set = set(cart)
        out = []
        for item in dict.fromkeys(cart):           # urutan keranjang, tanpa duplikat
            r = self.by_from.get(item)
            if not r or r["to_item"] in cart_set:
                continue
            target_variant = r["to_item"].split(" - ", 1)[-1].title()
            reason = f"Tambah Rp{r['extra_price']:,}".replace(",", ".") + f" untuk {target_variant}"
            if r.get("share_to"):
                reason += f" (dipilih {r['share_to']:.0%} pemesan menu ini)"
            out.append(Upgrade(item, r["to_item"], r["extra_price"], reason))
        out.sort(key=lambda u: -self.by_from[u.from_item].get("order_from", 0))
        return out[:limit]
