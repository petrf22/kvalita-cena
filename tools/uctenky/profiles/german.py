"""Německé účtenky — ověřeno na Lidlu a REWE. Čte i rakouské, tam ale zatím bez skutečné účtenky.

Čím se liší od českých:

1. Součet je „Zu zahlen" nebo „SUMME EUR". „Summe" a „Gesamtbetrag" s víc částkami patří do
   rozpisu daně, ne k součtu.
2. Množství stojí na řádku položky jako cena × počet („Mineralwasser 0,29 x 2 0,58 B", Lidl),
   nebo na samostatném řádku POD ní („2 Stk x 8,49", REWE). Ke které položce patří, rozhodne
   výpočet: množství × cena musí dát zaplacenou částku.
3. Za sazbou daně bývá „*" (bez slevy) a za názvem „X01" (zboží cizího prodejce, REWE).
4. Fiskální modul tiskne časy v UTC („2026-08-03T10:15:30.000Z") — za čas nákupu se neberou.

Záloha („Pfand") je řádek s cenou jako každý jiný; vrácené lahve („Leergut") jsou záporné a do
součtu patří, ale nejsou slevou na předchozí zboží.
"""

from __future__ import annotations

import re
from datetime import datetime
from decimal import Decimal

import lines as lines_mod
from normalize import AMOUNT, AMOUNT_RE, CURRENCY_MARK, fold, parse_amount
from profiles import generic
from profiles.base import Footer, Profile, ReceiptHeader

HEADER_LINES = 15
LINE_TOLERANCE = Decimal("0.01")

# Od nejurčitějšího popisku; porovnává se text bez diakritiky (normalize.fold).
_TOTAL_LABELS = (r"zu zahlen", r"gesamtsumme", r"gesamtbetrag", r"summe", r"gesamt", r"total")
_TOTAL_TAIL = rf"\b\D*?(?P<total>{AMOUNT})\s*(?:eur|€)?\s*$"
_ANY_TOTAL_RE = re.compile(rf"^(?:{'|'.join(_TOTAL_LABELS)}){_TOTAL_TAIL}")
_SUBTOTAL_RE = re.compile(r"^zwischensumme\b")

# Německo pět číslic, Rakousko čtyři; někdy s předponou státu („A-1010 Wien").
_POSTAL_CITY_RE = re.compile(r"^(?:[DA]\s?-\s?)?(?P<postal>\d{4,5})\s+(?P<city>[^\W\d_].*)$")
# „KG" je právní forma jen na konci řádku za slovem („Muster & Co. KG"), jinak je to hmotnost.
_HEADER_RE = re.compile(
    r"[a-z.] kg$|\b(?:gmbh|ohg|e\.\s?k\.|tel\b|telefon|steuer|filiale|offnungszeiten|datum|uhrzeit|kasse|bon-?nr|www\.)")
_NOT_NAME_RE = re.compile(r"\b(?:tel\b|telefon|steuer|offnungszeiten|datum|uhrzeit|kasse|bon-?nr|www\.)")

_UTC_RE = re.compile(r"\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?Z\b")
_ISO_RE = re.compile(r"\d{4}-\d{2}-\d{2}T")
_DATE_RE = re.compile(r"^datum\b\D*(?P<day>\d{1,2})\.(?P<month>\d{1,2})\.(?P<year>\d{4}|\d{2})\b")
_CLOCK_RE = re.compile(r"^(?:uhr)?zeit\b\D*(?P<hour>\d{1,2}):(?P<minute>\d{2})")

# „1.234,56" — tečka odděluje tisíce, obecná AMOUNT ji zná jen jako desetinnou.
_THOUSANDS_RE = re.compile(r"(?<![\d.,])(\d{1,3})\.(\d{3},\d{2})(?!\d)")
_PRICE_TAIL = rf"\s+(?P<total>{AMOUNT})\s*{CURRENCY_MARK}(?:\s+(?P<vat>[A-Z]))?\s*\*?\s*$"
_UNIT_COUNT_RE = re.compile(rf"^(?P<name>.*\S)\s+(?P<unit>{AMOUNT})\s*x\s*(?P<qty>\d+){_PRICE_TAIL}", re.IGNORECASE)
_SIMPLE_RE = re.compile(rf"^(?P<name>.*?[^\W\d_].*?){_PRICE_TAIL}")
_QTY_LINE_RE = re.compile(
    rf"^(?:handeingabe\s+e-?bon\s+)?(?P<qty>\d+(?:[.,]\d{{1,3}})?)\s*(?P<uom>stk|stuck|st|kg|g|l)?\.?\s*x\s*"
    rf"(?P<unit>{AMOUNT})\s*(?:eur|€)?\s*(?:/\s*(?P<per>kg|l|stk|st))?\s*$")
_CONCESSION_RE = re.compile(r"\s+X\d{2}$")
_RETURN_RE = re.compile(r"\b(?:leergut|pfandruck|pfandbon)")


def matches(raw_lines: list[str]) -> bool:
    """Obecný profil země — o použití rozhoduje stát účtenky (profiles.detect)."""
    return True


def _plain_amounts(line: str) -> str:
    return _THOUSANDS_RE.sub(r"\1\2", line)


def _is_header_line(line: str) -> bool:
    return bool(_POSTAL_CITY_RE.match(line) or _HEADER_RE.search(fold(line))
                or generic._vat_matches(line) or generic.parse_datetime(line))  # noqa: SLF001


def _items_start(raw_lines: list[str]) -> int:
    start = 0
    for index, line in enumerate(raw_lines[:HEADER_LINES]):
        if _is_header_line(line):
            start = index + 1
        elif AMOUNT_RE.search(line):
            break
    return start


def read_header(raw_lines: list[str]) -> ReceiptHeader:
    header = raw_lines[:_items_start(raw_lines)] or raw_lines[:1]
    city_index = next((i for i, line in enumerate(header) if _POSTAL_CITY_RE.match(line)), None)
    street, postal, city, street_index = None, None, None, None
    if city_index is not None:
        match = _POSTAL_CITY_RE.match(header[city_index])
        postal, city = match["postal"], match["city"].strip()
        before = header[city_index - 1] if city_index > 0 else ""
        if generic._STREET_RE.search(before) and not generic._vat_matches(before):  # noqa: SLF001
            street, street_index = before, city_index - 1
    raw_name = next((line for i, line in enumerate(header)
                     if i not in (city_index, street_index) and not generic._vat_matches(line)  # noqa: SLF001
                     and not _NOT_NAME_RE.search(fold(line))), None)
    return ReceiptHeader(raw_name=raw_name, country="DE", street=street, postal_code=postal, city=city)


def _purchased_at(lines: list[str]) -> datetime | None:
    """Čas z tisku pokladny; ISO časy fiskálního modulu až nakonec a nikdy v UTC."""
    printed = [line for line in lines if not _ISO_RE.search(line)]
    found = next((at for line in printed if (at := generic.parse_datetime(line))), None)
    if found:
        return found
    folded = [fold(line) for line in printed]
    for index, line in enumerate(folded[:-1]):
        date, clock = _DATE_RE.match(line), _CLOCK_RE.match(folded[index + 1])
        if date and clock:
            found = generic.parse_datetime(
                f"{date['day']}.{date['month']}.{date['year']} {clock['hour']}:{clock['minute']}")
            if found:
                return found
    return next((at for line in lines if _ISO_RE.search(line) and not _UTC_RE.search(line)
                 and (at := generic.parse_datetime(line))), None)


def split_body(raw_lines: list[str]) -> tuple[list[str], Footer]:
    start = _items_start(raw_lines)
    folded = [fold(_plain_amounts(line)) for line in raw_lines]
    total_index, printed_total = None, None
    for label in _TOTAL_LABELS:
        pattern = re.compile(rf"^{label}{_TOTAL_TAIL}")
        found = next(((i, m) for i in range(start, len(folded)) if (m := pattern.match(folded[i]))), None)
        if found:
            total_index, printed_total = found[0], parse_amount(found[1]["total"])
            break

    end = total_index if total_index is not None else len(raw_lines)
    body_end = next((i for i in range(start, end) if _ANY_TOTAL_RE.match(folded[i])), end)
    # Mezisoučet stojí i uprostřed položek (pod ním kupony), blok proto nekončí, jen vypadne.
    body = [raw_lines[i] for i in range(start, body_end) if not _SUBTOTAL_RE.match(folded[i])]
    # Patička první: v hlavičce bývá otevírací doba.
    purchased_at = _purchased_at(raw_lines[end:]) or _purchased_at(raw_lines[:start])
    return body, Footer(purchased_at=purchased_at, printed_total=printed_total, total_index=total_index)


def _quantity(match: re.Match) -> tuple[Decimal, str, Decimal, str | None]:
    """(množství, základ, cena za jednotku, poznámka) ze samostatného řádku s množstvím."""
    quantity, unit = lines_mod.parse_amount_or_number(match["qty"]), parse_amount(match["unit"])
    uom = match["uom"] or ""
    if uom in ("kg", "g", "l"):
        # Cena za kg/l, nikdy zaplacená částka (docs/ai.md).
        return lines_mod._weight_basis(uom, "l" if uom == "l" else "kg", quantity, unit)  # noqa: SLF001
    return quantity, lines_mod.PACKAGE, unit, None


def _apply(line: lines_mod.ParsedLine, quantity: tuple[Decimal, str, Decimal, str | None]) -> bool:
    """Přiřadí množství položce, když výpočet dá její zaplacenou částku."""
    amount, basis, unit, note = quantity
    if line.quantity != 1 or line.quantity_basis != lines_mod.PACKAGE \
            or abs(amount * unit - line.line_total) > LINE_TOLERANCE:
        return False
    line.quantity, line.quantity_basis, line.unit_price, line.note = amount, basis, unit, note
    return True


def parse_items(body: list[str]) -> lines_mod.ParseResult:
    result = lines_mod.ParseResult()
    pending_name: str | None = None
    # (množství, syrový řádek), které neodpovídá položce nad ním — zkusí se ta pod ním.
    pending_qty: tuple[tuple, str] | None = None

    def append(kind: str, label: str, **values) -> lines_mod.ParsedLine:
        line = lines_mod.ParsedLine(len(result.lines) + 1, kind, label, **values)
        result.lines.append(line)
        return line

    def flush() -> None:
        nonlocal pending_name, pending_qty
        if pending_name:
            append(lines_mod.UNKNOWN, pending_name)
            result.warnings.append(f"nerozpoznaný tvar řádku: {pending_name!r}")
        if pending_qty:
            result.warnings.append(f"množství nepatří k žádné položce: {pending_qty[1]!r}")
        pending_name = pending_qty = None

    for raw in map(_plain_amounts, body):
        quantity_line = _QTY_LINE_RE.match(fold(raw))
        if quantity_line:
            quantity = _quantity(quantity_line)
            last = result.lines[-1] if result.lines else None
            if pending_name or last is None or last.kind != lines_mod.ITEM or not _apply(last, quantity):
                pending_qty = (quantity, raw)
            continue

        inline = _UNIT_COUNT_RE.match(raw)
        found = inline or _SIMPLE_RE.match(raw)
        if found is None:
            flush()
            pending_name = raw
            continue

        name, total = _CONCESSION_RE.sub("", found["name"].strip()), parse_amount(found["total"])
        if total < 0:
            flush()
            returned = _RETURN_RE.search(fold(name))
            target = None if returned else next(
                (line.line_no for line in reversed(result.lines) if line.kind == lines_mod.ITEM), None)
            append(lines_mod.DISCOUNT, name, line_total=total, vat_code=found["vat"], applies_to_line_no=target)
            continue

        if pending_name:
            quantity_above, pending_qty = pending_qty, None
            flush()
            pending_qty = quantity_above
        item = append(lines_mod.ITEM, name, line_total=total, quantity=Decimal(1),
                      quantity_basis=lines_mod.PACKAGE, unit_price=total, vat_code=found["vat"])
        if inline and not _apply(item, (Decimal(inline["qty"]), lines_mod.PACKAGE, parse_amount(inline["unit"]), None)):
            result.warnings.append(f"množství × cena neodpovídá zaplacené částce: {raw!r}")
        if pending_qty and _apply(item, pending_qty[0]):
            pending_qty = None
        flush()
    flush()
    return result


PROFILE = Profile(
    name="obecny-de",
    currency="EUR",
    country="DE",
    matches=matches,
    read_header=read_header,
    split_body=split_body,
    parse_items=parse_items,
)
