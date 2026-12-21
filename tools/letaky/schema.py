"""Validace a očištění výstupu vision modelu (docs/letaky.md, „Zásady").

Model vrací JSON jedné stránky. Nevalidní stránka se zahodí a zkusí znovu, nesmyslná položka
se zahodí. Nic se nedomýšlí — moderátor chybějící položku doplní ručně. Server hodnoty
kontroluje znovu, tady jde o to neposílat smetí.
"""

from __future__ import annotations

import re
from datetime import date, timedelta

UOMS = {"G", "KG", "ML", "L"}
KINDS = {"PROMO", "CLUB_CARD", "MULTIBUY"}
MAX_PRICE = 100000
NBSP = chr(0xA0)


def _num(value) -> float | None:
    if value is None or isinstance(value, bool):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str):
        text = value.strip().replace(NBSP, "").replace(" ", "")
        text = re.sub(r"(Kč|Kc|CZK|EUR|€|zł|PLN|,-)$", "", text, flags=re.I)
        text = text.replace(",", ".")
        if text.endswith("."):
            text = text[:-1]
        try:
            return float(text)
        except ValueError:
            return None
    return None


def _date(value) -> str | None:
    if not isinstance(value, str):
        return None
    try:
        return date.fromisoformat(value.strip()[:10]).isoformat()
    except ValueError:
        return None


def _unit01(value) -> float | None:
    number = _num(value)
    if number is None:
        return None
    # Některé modely vrací procenta nebo promile místo 0–1.
    if 1 < number <= 100:
        number /= 100
    elif 100 < number <= 1000:
        number /= 1000
    return number if 0 <= number <= 1 else None


def _text(value, limit: int) -> str | None:
    if not isinstance(value, str):
        return None
    text = " ".join(value.split())
    return text[:limit] if text else None


def clean_item(raw: dict, page: int) -> tuple[dict | None, str | None]:
    """(položka pro server, důvod zahození)."""
    if not isinstance(raw, dict):
        return None, "položka není objekt"
    name = _text(raw.get("nazev"), 200)
    text = _text(raw.get("text"), 1000)
    if not name and not text:
        return None, "bez názvu"
    price = _num(raw.get("cena"))
    if price is not None and not 0 < price < MAX_PRICE:
        price = None
    regular = _num(raw.get("bezna_cena"))
    if regular is not None and (not 0 < regular < MAX_PRICE or (price is not None and regular <= price)):
        regular = None
    kind = str(raw.get("druh") or "PROMO").upper()
    kind = kind if kind in KINDS else "PROMO"
    qty = _num(raw.get("multibuy_ks"))
    total = _num(raw.get("multibuy_cena"))
    if kind == "MULTIBUY" and not (qty and 2 <= qty <= 99 and total and 0 < total < MAX_PRICE):
        kind, qty, total = "PROMO", None, None
    elif kind != "MULTIBUY":
        qty, total = None, None
    if price is None and kind != "MULTIBUY":
        return None, f"bez ceny: {name or text}"
    uom = str(raw.get("gramaz_jednotka") or "").upper() or None
    value = _num(raw.get("gramaz_hodnota"))
    if uom not in UOMS or value is None or value <= 0 or raw.get("vahove"):
        uom, value = None, None  # váhové zboží gramáž nemá
    box = [_unit01(raw.get(k)) for k in ("x", "y", "w", "h")]
    if any(v is None for v in box) or box[2] <= 0 or box[3] <= 0:
        box = [None] * 4
    variable = bool(raw.get("vahove"))
    per = str(raw.get("za") or "").strip().lower().rstrip(".")
    basis = ("PER_L" if per in {"l", "litr", "liter"} else "PER_KG") if variable else None
    confidence = _unit01(raw.get("jistota"))
    return {
        "page": page,
        "x": box[0], "y": box[1], "w": box[2], "h": box[3],
        "rawText": text,
        "name": name,
        "brand": _text(raw.get("znacka"), 120),
        "netContentValue": value,
        "netContentUom": uom,
        "variableWeight": variable,
        "quantityBasis": basis,
        "price": price,
        "regularPrice": regular,
        "priceKind": kind,
        "multibuyQty": int(qty) if qty else None,
        "multibuyTotal": total,
        "validFrom": _date(raw.get("platnost_od")),
        "validTo": _date(raw.get("platnost_do")),
        "confidence": confidence,
    }, None


def clean_page(data: dict, page: int) -> tuple[dict, list[dict], list[str]]:
    """(hlavička stránky, položky, důvody zahozených položek). ValueError = nevalidní stránka."""
    if not isinstance(data, dict) or not isinstance(data.get("polozky"), list):
        raise ValueError("odpověď nemá seznam polozky")
    header_raw = data.get("stranka") if isinstance(data.get("stranka"), dict) else {}
    header = {
        "chain": _text(header_raw.get("retezec"), 120),
        "title": _text(header_raw.get("titulek"), 200),
        "validFrom": _date(header_raw.get("platnost_od")),
        "validTo": _date(header_raw.get("platnost_do")),
    }
    items, dropped = [], []
    for raw in data["polozky"]:
        item, reason = clean_item(raw, page)
        if item:
            items.append(item)
        else:
            dropped.append(reason or "?")
    return header, items, dropped


def plausible_validity(valid_from: str | None, valid_to: str | None, today: date) -> tuple[str | None, str | None]:
    """Platnost letáku, jen když dává smysl: od ≤ do, nejvýš 60 dní, ne víc než rok od dneška
    (model občas splete rok). Jinak nic — doplní ji moderátor."""
    if not valid_from or not valid_to:
        return None, None
    start, end = date.fromisoformat(valid_from), date.fromisoformat(valid_to)
    if start > end or (end - start) > timedelta(days=60) or abs((start - today).days) > 365:
        return None, None
    return valid_from, valid_to
