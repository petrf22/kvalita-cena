"""Profil účtenky Billa (CZ).

Tvar hlavičky:

    BILLA, SPOL. S R.O., MODLETICE 67    <- firma a ulice SÍDLA
    251 01 ŘÍČANY U PRAHY                <- PSČ a město SÍDLA
    FIL VZOROV, HLAVNÍ 12                <- prodejna: město, ulice (bez PSČ)
    DIČ: CZ00685976 IČ: 00685976         <- stejné pro všechny prodejny

Proč vlastní profil: obecný vzal sídlo jako adresu prodejny a řádek „FIL" jako název. Sídlo
i IČO sdílí všechny Billy, takže server považoval účtenky z různých prodejen za stejnou
hlavičku a nabízel tu, kterou vlastník potvrdil u jiné (ReceiptRepository
.findConfirmedStoreForHeader). Sídlo se proto jako adresa neposílá NIKDY — když řádek „FIL"
OCR nepřečte, je lepší žádná adresa než cizí.

Položky a patičku čte obecný profil.
"""

from __future__ import annotations

import re

from profiles import generic
from profiles.base import Profile, ReceiptHeader

CHAIN_SLUG = "billa"
NAME = "BILLA"
ICO = "00685976"
HEADER_LINES = 8

_NAME_RE = re.compile(r"^BILLA\b(?:\s*$|\s*,)", re.IGNORECASE)
# Město může být s čárkou („PRAHA 4, NUSLE"), ulice je vždy za poslední.
_BRANCH_RE = re.compile(r"^FIL(?:I[ÁA]LKA)?\b[.:]?\s*(?P<city>\D.*),\s*(?P<street>[^,]+)$", re.IGNORECASE)


def matches(raw_lines: list[str]) -> bool:
    """Název jen na začátku řádku hlavičky — „BILLA …" je i značka zboží v položkách."""
    return any(_NAME_RE.match(line) for line in raw_lines[:HEADER_LINES]) or generic.find_ico(raw_lines) == ICO


def read_header(raw_lines: list[str]) -> ReceiptHeader:
    branch = next((match for line in raw_lines[:HEADER_LINES] if (match := _BRANCH_RE.match(line))), None)
    return ReceiptHeader(
        raw_name=NAME,
        chain_slug=CHAIN_SLUG,
        country=generic.COUNTRY,
        street=branch["street"].strip() if branch else None,
        city=branch["city"].strip() if branch else None,
        ico=generic.find_ico(raw_lines),
    )


PROFILE = Profile(
    name="billa",
    currency=generic.CURRENCY,
    matches=matches,
    read_header=read_header,
    split_body=generic.split_body,
)
