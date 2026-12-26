"""Slovenské účtenky — ověřeno na Kauflandu a na pokladně malých obchodů („Názov Množstvo Celkom").

Od českých se liší hlavně třemi věcmi:

1. Nahoře je SÍDLO firmy, prodejna až pod ním — za řádkem „Prevádzka:", nebo jako druhá
   adresa „ulice, PSČ mesto". Sídlo se jako adresa prodejny brát nesmí.
2. Součet je „NA ÚHRADU" nebo „CELKOM". „SPOLU" tiskne Kaufland až v rozpisu DPH (základ
   a daň), takže je na řadě poslední; „Celkom" bez částky je hlavička sloupce.
3. Množství se násobí hvězdičkou a pokladny mají opačné pořadí:
       0,662 KG * 1,69   1,12 E      množství × cena (Kaufland)
       2.50 *   0.774 KG   1.94 B    cena × množství (malé obchody)

Datum bez pásma se čte jako Europe/Prague — Bratislava má totéž pásmo i přechody.
"""

from __future__ import annotations

import re
from decimal import Decimal

import lines as lines_mod
from normalize import AMOUNT, AMOUNT_RE, CURRENCY_MARK, fold, parse_amount
from profiles import generic
from profiles.base import Footer, Profile, ReceiptHeader

HEADER_LINES = 20
# 0,526 kg × 1,69 se zaokrouhluje na celé centy.
LINE_TOLERANCE = Decimal("0.01")

# Od nejurčitějšího popisku; porovnává se text bez diakritiky (normalize.fold).
_TOTAL_LABELS = (r"na uhradu", r"k uhrade", r"na zaplatenie", r"celkom", r"spolu", r"suma")
_TOTAL_TAIL = rf"\b\D*?(?P<total>{AMOUNT})\s*(?:eur|€)?\s*$"
_ANY_TOTAL_RE = re.compile(rf"^(?:{'|'.join(_TOTAL_LABELS)}|medzisucet){_TOTAL_TAIL}")
_ROUNDING_RE = re.compile(rf"^zaokruhlenie\b\D*?(?P<amount>{AMOUNT})\s*(?:eur|€)?\s*$")

_COLUMN_HEADER_RE = re.compile(r"^nazov\s+mnozstvo\s+(?:cena\s+)?celkom")
_REGISTER_LINE_RE = re.compile(
    r"^(?:prevadzka|datum|kod pokladnice|poradove cislo|vystavil|pokladn|doklad|kp\s*:)|\bc\.\s*bloku\b")
_BRANCH_RE = re.compile(r"^prevadzka\s*:?\s*$")
_POSTAL_CITY_RE = re.compile(r"^(?P<postal>\d{3}\s?\d{2})\s+(?P<city>\D.*)$")
_INLINE_ADDRESS_RE = re.compile(r"^(?P<street>.+?),\s*(?P<postal>\d{3}\s?\d{2})\s+(?P<city>\D.*)$")

_UOM = r"(?P<uom>kg|ks|g|ml|l)"
_QTY = r"(?P<qty>\d+(?:[.,]\d{1,3})?)"
_PRICE_TAIL = rf"\s+(?P<total>{AMOUNT})\s*{CURRENCY_MARK}(?:\s+(?P<vat>[A-Z]))?\s*$"
_QTY_PRICE_RE = re.compile(rf"^(?P<name>.*?)\s*\b{_QTY}\s*{_UOM}\s*[*x]\s*(?P<unit>{AMOUNT}){_PRICE_TAIL}", re.IGNORECASE)
_PRICE_QTY_RE = re.compile(rf"^(?P<name>.*?)\s*(?P<unit>{AMOUNT})\s*[*x]\s*{_QTY}\s*{_UOM}{_PRICE_TAIL}", re.IGNORECASE)
_PIECES_RE = re.compile(rf"^(?P<name>.*?)\s*(?<![\d.,])(?P<qty>\d+)(?:[.,]0+)?\s*ks{_PRICE_TAIL}", re.IGNORECASE)
_DISCOUNT_RE = re.compile(rf"^(?P<name>.+?)(?:\s+\d+\s*[*x])?\s+(?P<total>-{AMOUNT.removeprefix('-?')})(?:\s+(?P<vat>[A-Z]))?\s*$")
_SIMPLE_RE = re.compile(rf"^(?P<name>.*?\D.*?){_PRICE_TAIL}")


def matches(raw_lines: list[str]) -> bool:
    """Obecný profil země — o použití rozhoduje stát účtenky (profiles.detect)."""
    return True


def _is_header_line(line: str) -> bool:
    folded = fold(line)
    return bool(generic._is_company_line(line) or _POSTAL_CITY_RE.match(line)  # noqa: SLF001
                or _INLINE_ADDRESS_RE.match(line) or _REGISTER_LINE_RE.search(folded)
                or _COLUMN_HEADER_RE.match(folded) or generic.parse_datetime(line))


def _items_start(raw_lines: list[str]) -> int:
    start = 0
    for index, line in enumerate(raw_lines[:HEADER_LINES]):
        if _COLUMN_HEADER_RE.match(fold(line)):
            return index + 1
        if _is_header_line(line):
            start = index + 1
        elif AMOUNT_RE.search(line):
            break
    return start


def _branch_address(header: list[str]) -> tuple[str | None, str | None, str | None]:
    """Adresa PRODEJNY (ulice, PSČ, město); sídlo jen tehdy, když jiná na účtence není."""
    branch = next((index for index, line in enumerate(header) if _BRANCH_RE.match(fold(line))), None)
    block = header[branch + 1:] if branch is not None else header
    for index, line in enumerate(block):
        match = _POSTAL_CITY_RE.match(line)
        if match:
            before = block[index - 1] if index > 0 else None
            street = before if before and not generic._is_company_line(before) else None  # noqa: SLF001
            return street, match["postal"], match["city"].strip()
    inline = [(index, match) for index, line in enumerate(block) if (match := _INLINE_ADDRESS_RE.match(line))]
    if not inline:
        return None, None, None
    index, match = inline[-1]
    city = match["city"].strip()
    # „05201 Spišská" / „Nová Ves" — dlouhé město se zalomí. Řádek s pomlčkou je městská část.
    following = block[index + 1] if index + 1 < len(block) else ""
    if following and not following.startswith("-") and not _is_header_line(following) \
            and not any(char.isdigit() for char in following):
        city = f"{city} {following}"
    return match["street"].strip(), match["postal"], city


def read_header(raw_lines: list[str]) -> ReceiptHeader:
    header = raw_lines[:_items_start(raw_lines)]
    street, postal, city = _branch_address(header)
    return ReceiptHeader(raw_name=generic.store_name(header), country="SK", street=street,
                         postal_code=postal, city=city, ico=generic.find_ico(raw_lines))


def split_body(raw_lines: list[str]) -> tuple[list[str], Footer]:
    start = _items_start(raw_lines)
    folded = [fold(line) for line in raw_lines]
    total_index, printed_total = None, None
    for label in _TOTAL_LABELS:
        pattern = re.compile(rf"^{label}{_TOTAL_TAIL}")
        for index in range(start, len(raw_lines)):
            total = pattern.match(folded[index])
            if total:
                total_index, printed_total = index, parse_amount(total["total"])
                break
        if total_index is not None:
            break

    end = total_index if total_index is not None else len(raw_lines)
    body_end, rounding = end, Decimal(0)
    for index in range(start, end):
        rounded = _ROUNDING_RE.match(folded[index])
        if rounded or _ANY_TOTAL_RE.match(folded[index]):
            body_end = min(body_end, index)
        if rounded:
            rounding += parse_amount(rounded["amount"])

    # Hlavička první: v patičce bývá i čas z platebního terminálu.
    purchased_at = next((found for line in [*raw_lines[:start], *raw_lines[end:]]
                         if (found := generic.parse_datetime(line))), None)
    return raw_lines[start:body_end], Footer(purchased_at=purchased_at, printed_total=printed_total,
                                             total_index=total_index, rounding=rounding)


def parse_items(body: list[str]) -> lines_mod.ParseResult:
    result = lines_mod.ParseResult()
    pending: str | None = None

    def unknown(text: str) -> None:
        result.lines.append(lines_mod.ParsedLine(len(result.lines) + 1, lines_mod.UNKNOWN, text))
        result.warnings.append(f"nerozpoznaný tvar řádku: {text!r}")

    for raw in body:
        discount = _DISCOUNT_RE.match(raw)
        priced = None if discount else (_QTY_PRICE_RE.match(raw) or _PRICE_QTY_RE.match(raw))
        pieces = None if discount or priced else _PIECES_RE.match(raw)
        simple = None if discount or priced or pieces else _SIMPLE_RE.match(raw)
        found = discount or priced or pieces or simple
        if found is None:
            if pending:
                unknown(pending)
            pending = raw
            continue

        total = parse_amount(found["total"])
        if discount:
            if pending:
                unknown(pending)
                pending = None
            target = next((line.line_no for line in reversed(result.lines) if line.kind == lines_mod.ITEM), None)
            result.lines.append(lines_mod.ParsedLine(len(result.lines) + 1, lines_mod.DISCOUNT, discount["name"].strip(),
                                                     line_total=total, vat_code=found["vat"], applies_to_line_no=target))
            continue

        name = found["name"].strip()
        if pending and name:
            unknown(pending)
        label, pending = name or pending or raw, None
        quantity, basis, unit, note = Decimal(1), lines_mod.PACKAGE, total, None
        if priced:
            quantity, unit = lines_mod.parse_amount_or_number(found["qty"]), parse_amount(found["unit"])
            uom = found["uom"].lower()
            if uom != "ks":
                # Cena za kg/l, nikdy zaplacená částka (docs/ai.md) — „* 1,69" je vždy za kg.
                per = "kg" if uom in ("kg", "g") else "l"
                quantity, basis, unit, note = lines_mod._weight_basis(uom, per, quantity, unit)  # noqa: SLF001
            if abs(quantity * unit - total) > LINE_TOLERANCE:
                result.warnings.append(f"množství × cena neodpovídá zaplacené částce: {raw!r}")
        elif pieces:
            quantity = Decimal(pieces["qty"])
            if quantity > 1:
                unit = (total / quantity).quantize(Decimal("0.01"))
        result.lines.append(lines_mod.ParsedLine(
            len(result.lines) + 1, lines_mod.ITEM, label, line_total=total, quantity=quantity,
            quantity_basis=basis, unit_price=unit, vat_code=found["vat"], note=note))
    if pending:
        unknown(pending)
    return result


PROFILE = Profile(
    name="obecny-sk",
    currency="EUR",
    country="SK",
    matches=matches,
    read_header=read_header,
    split_body=split_body,
    parse_items=parse_items,
)
