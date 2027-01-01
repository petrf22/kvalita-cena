"""Profil účtenky Kaufland (CZ), ověřeno na účtence z 2026-10.

Tvar účtenky:

    Kaufland česká republika v.o.s.
    Prodejna: Vzorové Hradiště
    Vzorové Hradiště, Vzorová 12          <- město, ulice (bez PSČ); IČO se netiskne
    ******
    Cena CZK                             <- hlavička sloupce
    Jablka Evelina (kg)
    0,600 kg * 59,90 35,94 F             <- množství * cena za kg, BEZ „Kč/kg"
    Rohlík 43g 3 * 2,90 8,70 F
    Součet 257,14

Proč vlastní profil: obecný nenajde konec hlavičky (chybí PSČ i IČO) a pošle ji jako zboží.
Množství se navíc násobí hvězdičkou, kterou společné skládání (lines.py) nezná — váhové zboží by
se zapsalo za zaplacených 35,94 místo 59,90 za kg a kontrolní součet by to nepoznal.

Slovenský Kaufland tiskne jinak a v eurech, čte ho profiles/slovak.py.
"""

from __future__ import annotations

import re
from datetime import datetime
from decimal import Decimal
from itertools import takewhile

import lines as lines_mod
import normalize
from normalize import AMOUNT, AMOUNT_RE, fold, parse_amount
from profiles import generic
from profiles.base import Footer, Profile, ReceiptHeader

CHAIN_SLUG = "kaufland"
NAME = "Kaufland"
HEADER_LINES = 10
LINE_TOLERANCE = Decimal("0.01")

# Firma, ne zboží vlastní značky („KAUFLAND TASKA" jako první položka jiného obchodu).
_COMPANY_RE = re.compile(r"^kaufland\b.*(?:\bceska\b|\bv\.? ?o\.? ?s\b)")
_NAME_RE = re.compile(r"^kaufland\b")
_BRANCH_RE = re.compile(r"^prodejna\b")
_COLUMN_HEADER_RE = re.compile(r"^cena\s+(?:czk|kc)$")
_SEPARATOR_RE = re.compile(r"^[*\s]+$")
# Město může být s čárkou („Praha 4, Nusle, Hlavní 5"), ulice s číslem je vždy za poslední.
_ADDRESS_RE = re.compile(r"^(?P<city>\D.*),\s*(?P<street>[^,]*\D\s?\d+[a-zA-Z]?(?:/\d+[a-zA-Z]?)?)$")

# OCR občas mezeru před číslem domu vynechá; server i klienti ji v adrese vyžadují (splitAddress).
_GLUED_NUMBER_RE = re.compile(r"(?<=[^\s\d/])(?=\d+[a-zA-Z]?(?:/\d+[a-zA-Z]?)?$)")

_ITEM_PRICE_RE = re.compile(rf"(?P<total>{AMOUNT})\s+[A-Z]$")
# Hvězdičku čte OCR i jako „×", to normalize.clean_line převádí na „x".
_TOTAL_TAIL = rf"\s+(?P<total>{AMOUNT}(?:\s+[A-Z])?)$"
_WEIGHT_RE = re.compile(rf"(?P<qty>\d+[.,]\d+)\s*(?P<uom>kg|l)\s*[*x]\s*(?P<unit>{AMOUNT}){_TOTAL_TAIL}", re.IGNORECASE)
_PIECES_RE = re.compile(rf"(?<![\d.,])(?P<qty>\d+)\s*(?:ks\s*)?[*x]\s*(?P<unit>{AMOUNT}){_TOTAL_TAIL}", re.IGNORECASE)
# Datum je u platby kartou jen v bloku terminálu: „Date: 01.10.26 Time: 12:00".
_TERMINAL_DATE_RE = re.compile(r"^date:?\s*(?P<date>\d{1,2}\.\d{1,2}\.\d{2,4})\s+time:?\s*(?P<time>\d{1,2}:\d{2})",
                               re.IGNORECASE)


def _header(raw_lines: list[str]) -> list[str]:
    """Řádky nad první částkou — „Kaufland" i „Prodejna" níž už hlavička nejsou."""
    return list(takewhile(lambda line: not AMOUNT_RE.search(line), raw_lines[:HEADER_LINES]))


def matches(raw_lines: list[str]) -> bool:
    header = [fold(line) for line in _header(raw_lines)]
    return any(_COMPANY_RE.search(line) for line in header) or any(
        _NAME_RE.match(line) and _BRANCH_RE.match(below) for line, below in zip(header, header[1:]))


def _items_start(raw_lines: list[str]) -> int:
    """Za posledním poznaným řádkem hlavičky; název první položky na dvou řádcích sem nepatří."""
    start, closed = 0, False
    for index, line in enumerate(_header(raw_lines)):
        folded = fold(line)
        if _COLUMN_HEADER_RE.match(folded):
            return index + 1
        if closed:
            continue
        separator, address = bool(_SEPARATOR_RE.match(line)), bool(_ADDRESS_RE.match(line))
        if separator or address or _NAME_RE.match(folded) or _BRANCH_RE.match(folded):
            start = index + 1
        closed = separator
    return start


def read_header(raw_lines: list[str]) -> ReceiptHeader:
    header = raw_lines[:_items_start(raw_lines)]
    address = next((match for line in header if (match := _ADDRESS_RE.match(line))), None)
    return ReceiptHeader(
        raw_name=NAME,
        chain_slug=CHAIN_SLUG,
        country=generic.COUNTRY,
        street=_GLUED_NUMBER_RE.sub(" ", address["street"].strip()) if address else None,
        city=address["city"].strip() if address else None,
        ico=generic.find_ico(raw_lines),
    )


def _purchased_at(footer: list[str]) -> datetime | None:
    found = next((date for line in footer if (date := generic.parse_datetime(line))), None)
    if found is None:
        found = generic.parse_split_datetime(footer)
    if found is None:
        terminal = next((match for line in footer if (match := _TERMINAL_DATE_RE.match(line))), None)
        found = generic.parse_datetime(f"{terminal['date']} {terminal['time']}") if terminal else None
    return found


def _is_item_row(lines: list[str], index: int) -> bool:
    """Název s cenou a sazbou DPH, nebo samotný název, pod kterým stojí jeho množství a cena."""
    if _ITEM_PRICE_RE.search(lines[index]):
        return True
    below = lines[index + 1] if index + 1 < len(lines) else ""
    return not AMOUNT_RE.search(lines[index]) and bool(_WEIGHT_RE.match(below) or _PIECES_RE.match(below))


def _payment_start(lines: list[str]) -> int:
    """Začátek platby. Řádek zboží („Hotové jídlo 99,90 F", i s cenou až pod názvem) jí není, i když
    jeho název zní jako platba — zůstane z něj jen částka."""
    masked = [(amount[0] if (amount := AMOUNT_RE.search(line)) else "") if _is_item_row(lines, index) else line
              for index, line in enumerate(lines)]
    payment = normalize.payment_start(masked)
    return len(lines) if payment is None else payment


def split_body(raw_lines: list[str]) -> tuple[list[str], Footer]:
    start = _items_start(raw_lines)
    rest = raw_lines[start:]
    # Součet stojí nad platbou. Částka z bloku terminálu se za něj vydávat nesmí: patička by pak
    # platila za položky a údaje o kartě by odešly na server (docs/soukromi.md).
    rest = rest[:_payment_start(rest)]
    body, footer = generic.split_body(rest)
    # Obecný profil by začátek bloku hledal znovu a název položky podobný hlavičce by zahodil.
    body = [line for line in rest[:generic.items_start(rest) + len(body)] if not generic.is_datetime_line(line)]
    end = len(rest) if footer.total_index is None else footer.total_index
    return body, Footer(purchased_at=_purchased_at([*raw_lines[start + end:], *raw_lines[:start]]),
                        printed_total=footer.printed_total,
                        total_index=None if footer.total_index is None else start + end, rounding=footer.rounding)


def _agrees(match: re.Match[str]) -> bool:
    total = AMOUNT_RE.search(match["total"])
    quantity = lines_mod.parse_amount_or_number(match["qty"])
    return abs(quantity * parse_amount(match["unit"]) - parse_amount(total[0])) <= LINE_TOLERANCE


def _common_shape(line: str) -> tuple[str, str | None]:
    """„0,600 kg * 59,90 35,94 F" -> tvar pro společné skládání („… x 59,90 Kč/kg 35,94 F") a varování."""
    warning = f"množství × cena neodpovídá zaplacené částce: {line!r}"
    weight = _WEIGHT_RE.search(line)
    if weight:
        # Vážené zboží je za kg i při nesouladu: řádek pak jako podezřelý označí i server
        # (ReceiptLineChecks), za zaplacenou částku by prošel bez povšimnutí.
        shaped = f"{weight['qty']} {weight['uom']} x {weight['unit']} Kč/{weight['uom']} {weight['total']}"
        return line[:weight.start()] + shaped, None if _agrees(weight) else warning
    pieces = _PIECES_RE.search(line)
    if pieces is None:
        return line, None
    if _agrees(pieces):
        return line[:pieces.start()] + f"{pieces['qty']} x {pieces['unit']} Kč {pieces['total']}", None
    # „PIVO 6 * 0,50 99,90 F" je velikost balení, ne šest kusů po 0,50 — zůstane v názvu. Hvězdička
    # místo „x", které by společné skládání za množství vzalo.
    return line[:pieces.start()] + f"{pieces['qty']} * {pieces['unit']} {pieces['total']}", warning


def parse_items(body: list[str]) -> lines_mod.ParseResult:
    shaped = [_common_shape(line) for line in body]
    result = lines_mod.parse_item_lines([line for line, _ in shaped])
    result.warnings.extend(warning for _, warning in shaped if warning)
    return result


PROFILE = Profile(
    name="kaufland",
    currency=generic.CURRENCY,
    matches=matches,
    read_header=read_header,
    split_body=split_body,
    parse_items=parse_items,
)
