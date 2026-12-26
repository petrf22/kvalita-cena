"""Společný tvar profilu řetězce."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from decimal import Decimal
from typing import Callable


@dataclass(frozen=True)
class ReceiptHeader:
    """Údaje z hlavičky, podle kterých se hledá provozovna v katalogu."""

    raw_name: str | None = None
    chain_slug: str | None = None
    country: str | None = None
    street: str | None = None
    postal_code: str | None = None
    city: str | None = None
    # IČO provozovatele — u řetězce stejné pro všechny pobočky, rozhodne až adresa (server).
    ico: str | None = None
    # PSČ sídla, které řetězec tiskne místo adresy prodejny. Server podle něj při novém
    # rozpoznání zahodí adresu sídla uloženou starší verzí profilu.
    headquarters_postal_code: str | None = None


@dataclass(frozen=True)
class Footer:
    """Jediné, co se z patičky bere. Zbytek se zahazuje — viz docs/soukromi.md.

    Výjimka: adresu prodejny z bloku terminálu čte profil coop v read_header, ne tady.
    """

    purchased_at: datetime | None = None
    printed_total: Decimal | None = None
    # Index řádku s celkovou částkou (začátek patičky); None, když se nenašel. Podle něj
    # parse.server_text ořízne syrový text, ať patička nedorazí na server ani tudy.
    total_index: int | None = None
    # Zaokrouhlení vytištěné NAD celkovou částkou (Penny: Mezisoučet → Zaokrouhlení → Celkem).
    # Není to položka, ale do kontrolního součtu patří — u hotovosti až ±0,50 Kč.
    rounding: Decimal = Decimal(0)


@dataclass(frozen=True)
class Profile:
    name: str
    currency: str
    matches: Callable[[list[str]], bool]
    read_header: Callable[[list[str]], ReceiptHeader]
    # Vrátí (řádky bloku položek, patička).
    split_body: Callable[[list[str]], tuple[list[str], Footer]]
    # Vlastní rozbor bloku položek (vrací lines.ParseResult). Jen pro účtenky, jejichž
    # položky společné skládání (lines.parse_item_lines) neumí — typicky číslované položky
    # s EAN na druhém řádku. None = společné skládání.
    parse_items: Callable[[list[str]], object] | None = None
    # Profil se použije jen pro účtenky z téhle země (profiles.detect) — stejný řetězec tiskne
    # v každé zemi jinak a v jiné měně.
    country: str = "CZ"
