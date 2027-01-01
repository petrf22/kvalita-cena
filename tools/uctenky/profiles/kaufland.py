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
from itertools import takewhile

import lines as lines_mod
from normalize import AMOUNT, AMOUNT_RE, fold
from profiles import generic
from profiles.base import Footer, Profile, ReceiptHeader

CHAIN_SLUG = "kaufland"
NAME = "Kaufland"
HEADER_LINES = 10

_NAME_RE = re.compile(r"^kaufland\b")
_BRANCH_RE = re.compile(r"^prodejna\b")
_COLUMN_HEADER_RE = re.compile(r"^cena\s+(?:czk|kc)$")
_SEPARATOR_RE = re.compile(r"^[*\s]+$")
# Město může být s čárkou („Praha 4, Nusle, Hlavní 5"), ulice s číslem je vždy za poslední.
_ADDRESS_RE = re.compile(r"^(?P<city>\D.*),\s*(?P<street>[^,]*\D\s?\d+[a-zA-Z]?(?:/\d+[a-zA-Z]?)?)$")

_TOTAL_TAIL = rf"\s+(?P<total>{AMOUNT}(?:\s+[A-Z])?)$"
_WEIGHT_RE = re.compile(rf"(?P<qty>\d+[.,]\d+)\s*(?P<uom>kg|l)\s*\*\s*(?P<unit>{AMOUNT}){_TOTAL_TAIL}", re.IGNORECASE)
_PIECES_RE = re.compile(rf"(?<![\d.,])(?P<qty>\d+)\s*(?:ks\s*)?\*\s*(?P<unit>{AMOUNT}){_TOTAL_TAIL}", re.IGNORECASE)
# Datum je u platby kartou jen v bloku terminálu: „Date: 01.10.26 Time: 12:00".
_TERMINAL_DATE_RE = re.compile(r"^date:?\s*(?P<date>\d{1,2}\.\d{1,2}\.\d{2,4})\s+time:?\s*(?P<time>\d{1,2}:\d{2})",
                               re.IGNORECASE)


def _header(raw_lines: list[str]) -> list[str]:
    """Řádky nad první částkou — „Kaufland" i „Prodejna" níž už hlavička nejsou."""
    return list(takewhile(lambda line: not AMOUNT_RE.search(line), raw_lines[:HEADER_LINES]))


def matches(raw_lines: list[str]) -> bool:
    return any(_NAME_RE.match(fold(line)) for line in _header(raw_lines))


def _items_start(raw_lines: list[str]) -> int:
    """Za posledním poznaným řádkem hlavičky; název první položky na dvou řádcích sem nepatří."""
    start = 0
    for index, line in enumerate(_header(raw_lines)):
        folded = fold(line)
        if _COLUMN_HEADER_RE.match(folded):
            return index + 1
        if (_NAME_RE.match(folded) or _BRANCH_RE.match(folded) or _SEPARATOR_RE.match(line)
                or _ADDRESS_RE.match(line)):
            start = index + 1
    return start


def read_header(raw_lines: list[str]) -> ReceiptHeader:
    header = raw_lines[:_items_start(raw_lines)]
    address = next((match for line in header if (match := _ADDRESS_RE.match(line))), None)
    return ReceiptHeader(
        raw_name=NAME,
        chain_slug=CHAIN_SLUG,
        country=generic.COUNTRY,
        street=address["street"].strip() if address else None,
        city=address["city"].strip() if address else None,
        ico=generic.find_ico(raw_lines),
    )


def _purchased_at(footer: list[str]) -> datetime | None:
    for line in footer:
        match = _TERMINAL_DATE_RE.match(line)
        if match:
            return generic.parse_datetime(f"{match['date']} {match['time']}")
    return None


def split_body(raw_lines: list[str]) -> tuple[list[str], Footer]:
    start = _items_start(raw_lines)
    rest = raw_lines[start:]
    body, footer = generic.split_body(rest)
    # Obecný profil by začátek bloku hledal znovu a název položky podobný hlavičce by zahodil.
    body = rest[:generic._header_end(rest) + len(body)]  # noqa: SLF001
    total_index = None if footer.total_index is None else footer.total_index + start
    below = raw_lines[total_index:] if total_index is not None else []
    return body, Footer(purchased_at=footer.purchased_at or _purchased_at(below), printed_total=footer.printed_total,
                        total_index=total_index, rounding=footer.rounding)


def _common_shape(line: str) -> str:
    """„0,600 kg * 59,90 35,94 F" -> tvar, který umí společné skládání („… x 59,90 Kč/kg 35,94 F")."""
    line = _WEIGHT_RE.sub(lambda m: f"{m['qty']} {m['uom']} x {m['unit']} Kč/{m['uom']} {m['total']}", line)
    return _PIECES_RE.sub(lambda m: f"{m['qty']} x {m['unit']} Kč {m['total']}", line)


def parse_items(body: list[str]) -> lines_mod.ParseResult:
    return lines_mod.parse_item_lines([_common_shape(line) for line in body])


PROFILE = Profile(
    name="kaufland",
    currency=generic.CURRENCY,
    matches=matches,
    read_header=read_header,
    split_body=split_body,
    parse_items=parse_items,
)
