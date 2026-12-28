"""Německé účtenky — ověřeno na Lidlu a REWE. Čte i rakouské, tam ale zatím bez skutečné účtenky.

Čím se liší od českých:

1. Součet je „Zu zahlen" nebo „SUMME EUR". „Summe" a „Gesamtbetrag" s víc částkami patří do
   rozpisu daně, ne k součtu.
2. Množství stojí na řádku položky jako cena × počet („Mineralwasser 0,29 x 2 0,58 B", Lidl)
   i počet × cena, nebo na samostatném řádku POD ní („2 Stk x 8,49", REWE). Ke které položce patří, rozhodne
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
import normalize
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
# Slova mají konec, aby „KASSELER" nebyla „Kasse".
_HEADER_RE = re.compile(
    r"[a-z.] kg$|\be\.\s?k\.|\bwww\."
    r"|\b(?:gmbh|ohg|tel|telefon|steuer(?:-?\s?nr|nummer)?|filiale|offnungszeiten|datum|uhrzeit|kasse|bon-?nr)(?![a-z])")
_NOT_NAME_RE = re.compile(
    r"\bwww\.|\b(?:tel|telefon|steuer(?:-?\s?nr|nummer)?|filiale|offnungszeiten|datum|uhrzeit|kasse|bon-?nr)(?![a-z])")
_BRANCH_RE = re.compile(r"^filiale(?![a-z])")
_OPENING_RE = re.compile(r"\d{1,2}[.:]\d{2}\s*(?:uhr)?\s*-\s*\d{1,2}[.:]\d{2}")

_UTC_RE = re.compile(r"\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?Z\b")
_ISO_RE = re.compile(r"\d{4}-\d{2}-\d{2}T")
_DATE_RE = re.compile(r"^datum\b\D*(?P<day>\d{1,2})\.(?P<month>\d{1,2})\.(?P<year>\d{4}|\d{2})\b")
_CLOCK_RE = re.compile(r"^(?:uhr)?zeit\b\D*(?P<hour>\d{1,2}):(?P<minute>\d{2})")

# „1.234,56" — tečka odděluje tisíce, obecná AMOUNT ji zná jen jako desetinnou.
_THOUSANDS_RE = re.compile(r"(?<![\d.,])(\d{1,3})\.(\d{3},\d{2})(?!\d)")
_PRICE_TAIL = rf"\s+(?P<total>{AMOUNT})\s*{CURRENCY_MARK}(?:\s+(?P<vat>[A-Z]))?\s*\*?\s*$"
_NAME = r"^(?:(?P<name>.*\S)\s+)?"
_UOM = r"stk|stuck|stück|st|kg|g|ml|l"
_PER = r"(?:\s*/\s*(?P<per>kg|g|ml|l|stk|st))?"
# „0,29 x 2 0,58 B" a „2 x 0,50 EUR 1,00 B" / „0,662 kg x 1,69 EUR/kg 1,12 B" (název i nad řádkem).
_UNIT_COUNT_RE = re.compile(rf"{_NAME}(?P<unit>{AMOUNT})\s*x\s*(?P<qty>\d+){_PRICE_TAIL}", re.IGNORECASE)
_COUNT_UNIT_RE = re.compile(
    rf"{_NAME}(?P<qty>\d+(?:[.,]\d{{1,3}})?)\s*(?P<uom>{_UOM})?\.?\s*x\s*(?P<unit>{AMOUNT})\s*{CURRENCY_MARK}{_PER}"
    rf"{_PRICE_TAIL}", re.IGNORECASE)
_SIMPLE_RE = re.compile(rf"^(?P<name>.*?[^\W\d_].*?){_PRICE_TAIL}")
_QTY_LINE_RE = re.compile(
    rf"^(?:handeingabe\s+e-?bon\s+)?(?P<qty>\d+(?:[.,]\d{{1,3}})?)\s*(?P<uom>{_UOM})?\.?\s*x\s*"
    rf"(?P<unit>{AMOUNT})\s*{CURRENCY_MARK}{_PER}\s*$", re.IGNORECASE)
_CONCESSION_RE = re.compile(r"\s+X\d{2}$")
_RETURN_RE = re.compile(r"leergut|pfand")


def matches(raw_lines: list[str]) -> bool:
    """Obecný profil země — o použití rozhoduje stát účtenky (profiles.detect)."""
    return True


def _plain_amounts(line: str) -> str:
    return _THOUSANDS_RE.sub(r"\1\2", line)


def _is_priced(line: str) -> bool:
    """Řádek ve tvaru položky nebo množství — adresou ani údajem hlavičky není, i když tak začíná
    („4011 BANANEN 1,12 B")."""
    line = _plain_amounts(line)
    return not _OPENING_RE.search(fold(line)) and any(
        pattern.match(line) for pattern in (_UNIT_COUNT_RE, _COUNT_UNIT_RE, _SIMPLE_RE, _QTY_LINE_RE))


def _is_quantity(line: str) -> bool:
    match = _QTY_LINE_RE.match(line) or _COUNT_UNIT_RE.match(line) or _UNIT_COUNT_RE.match(line)
    return bool(match and not match.groupdict().get("name"))


def _is_header_line(line: str) -> bool:
    folded = fold(line)
    return bool(_POSTAL_CITY_RE.match(line) or _HEADER_RE.search(folded) or _OPENING_RE.search(folded)
                or generic._vat_matches(line) or generic.parse_datetime(line))  # noqa: SLF001


def _is_named_above_quantity(raw_lines: list[str], index: int) -> bool:
    """„4011 BANANEN" nad řádkem s množstvím vypadá jako PSČ a město; adresu prozradí ulice nad ní."""
    if index + 1 >= len(raw_lines) or not _is_quantity(_plain_amounts(raw_lines[index + 1])):
        return False
    after_street = index > 0 and generic._STREET_RE.search(raw_lines[index - 1])  # noqa: SLF001
    return bool(_POSTAL_CITY_RE.match(raw_lines[index])) and not after_street


def _items_start(raw_lines: list[str]) -> int:
    start = 0
    for index, line in enumerate(raw_lines[:HEADER_LINES]):
        if _is_priced(line) or _is_named_above_quantity(raw_lines, index):
            break
        if _is_header_line(line):
            start = index + 1
        elif AMOUNT_RE.search(line):
            break
    return start


def _address(header: list[str], city_index: int) -> tuple[str | None, str, str]:
    match = _POSTAL_CITY_RE.match(header[city_index])
    before = header[city_index - 1] if city_index > 0 else ""
    is_street = generic._STREET_RE.search(before) and not generic._vat_matches(before) \
        and not _NOT_NAME_RE.search(fold(before))  # noqa: SLF001
    return before if is_street else None, match["postal"], match["city"].strip()


def read_header(raw_lines: list[str]) -> ReceiptHeader:
    header = raw_lines[:_items_start(raw_lines)]
    if not header and raw_lines and not _is_priced(raw_lines[0]) and not _is_named_above_quantity(raw_lines, 0):
        header = raw_lines[:1]
    cities = [index for index, line in enumerate(header) if _POSTAL_CITY_RE.match(line)]
    branch = next((index for index, line in enumerate(header) if _BRANCH_RE.match(fold(line))), None)
    # Pod „Filiale" je prodejna, druhá adresa je sídlo společné všem pobočkám. Bez druhé adresy
    # je „Filiale 321" jen číslo prodejny a platí ta jediná.
    city_index = next((index for index in cities if branch is not None and index > branch), None)
    if city_index is None:
        city_index = cities[0] if cities else None
    street, postal, city, headquarters = None, None, None, None
    if city_index is not None:
        street, postal, city = _address(header, city_index)
        if branch is not None and city_index > branch:
            others = [_address(header, index)[1] for index in cities if index != city_index]
            headquarters = next((other for other in others if other != postal), None)
    skipped = {index for index in cities} | {index - 1 for index in cities if _address(header, index)[0]}
    raw_name = next((line for index, line in enumerate(header)
                     if index not in skipped and not generic._vat_matches(line)  # noqa: SLF001
                     and not _NOT_NAME_RE.search(fold(line)) and not _OPENING_RE.search(fold(line))), None)
    return ReceiptHeader(raw_name=raw_name, country="DE", street=street, postal_code=postal, city=city,
                         headquarters_postal_code=headquarters)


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
    # Součet stojí nad platbou; pod ní je „Gesamtbetrag" z rozpisu daně a údaje terminálu.
    payment = normalize.payment_start(raw_lines[start:])
    limit = len(raw_lines) if payment is None else start + payment
    total_index, printed_total = None, None
    for label in _TOTAL_LABELS:
        pattern = re.compile(rf"^{label}{_TOTAL_TAIL}")
        found = next(((i, m) for i in range(start, limit) if (m := pattern.match(folded[i]))), None)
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


_PIECE_UNITS = {"stk", "stuck", "st"}


def _quantity(match: re.Match) -> tuple[Decimal, str, Decimal, str | None] | None:
    """(množství, základ, cena za jednotku, poznámka); None, když si jednotky odporují."""
    quantity, unit = lines_mod.parse_amount_or_number(match["qty"]), parse_amount(match["unit"])
    groups = match.groupdict()
    uom, per = fold(groups.get("uom") or ""), fold(groups.get("per") or "")
    if not uom and not per and quantity != quantity.to_integral_value():
        # Desetinný počet kusů neexistuje — váha bez vytištěné jednotky (stejně profil pocet-cena).
        return quantity, lines_mod.PER_KG, unit, "množství bez jednotky — bere se jako kg"
    uom = uom or per
    if not uom or uom in _PIECE_UNITS:
        return None if per and per not in _PIECE_UNITS else (quantity, lines_mod.PACKAGE, unit, None)
    per = per or ("l" if uom in ("l", "ml") else "kg")
    if per in _PIECE_UNITS or (uom in ("l", "ml")) != (per in ("l", "ml")):
        return None
    # Cena za kg/l, nikdy zaplacená částka (docs/ai.md).
    return lines_mod._weight_basis(uom, per, quantity, unit)  # noqa: SLF001


def _apply(line: lines_mod.ParsedLine, quantity: tuple[Decimal, str, Decimal, str | None] | None) -> bool:
    """Přiřadí množství položce, když výpočet dá její zaplacenou částku."""
    if quantity is None:
        return False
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
    pending_qty: tuple[tuple | None, str] | None = None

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
        quantity_line = _QTY_LINE_RE.match(raw)
        if quantity_line:
            quantity = _quantity(quantity_line)
            last = result.lines[-1] if result.lines else None
            if pending_name or last is None or last.kind != lines_mod.ITEM or not _apply(last, quantity):
                pending_qty = (quantity, raw)
            continue

        inline = _UNIT_COUNT_RE.match(raw) or _COUNT_UNIT_RE.match(raw)
        if inline:
            # Název smí stát i na řádku nad množstvím.
            label = inline["name"] or pending_name
            total = parse_amount(inline["total"])
            candidate = lines_mod.ParsedLine(0, lines_mod.ITEM, label or raw, line_total=total, quantity=Decimal(1),
                                             quantity_basis=lines_mod.PACKAGE, unit_price=total, vat_code=inline["vat"])
            if total > 0 and _apply(candidate, _quantity(inline)):
                if label is pending_name:
                    pending_name = None
                flush()
                candidate.raw_label = _CONCESSION_RE.sub("", candidate.raw_label.strip())
                candidate.line_no = len(result.lines) + 1
                result.lines.append(candidate)
                continue
            result.warnings.append(f"množství × cena neodpovídá zaplacené částce: {raw!r}")

        found = _SIMPLE_RE.match(raw)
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
