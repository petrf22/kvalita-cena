"""Země a měna účtenky z jejího textu — bez nápovědy zvenku.

Rozhoduje jen to, co je na papíře. Samotné „EUR" kdekoli na účtence NESTAČÍ: česká pokladna
umí pod součtem v korunách vytisknout i přepočet na eura. Měna se proto bere jen ze značky
u peněžního údaje — celková částka, cena za jednotku („Kč/kg") nebo hlavička cenového
sloupce — a platí první v pořadí tisku (přepočet stojí až pod součtem). Když je známá země
a její měna je na účtence kdekoli vytištěná, má přednost.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from zoneinfo import ZoneInfo

import normalize
from normalize import fold
from profiles import generic

DEFAULT_COUNTRY = "CZ"

# Zrcadlí app.i18n.country-currency na backendu (docs/lokalizace.md).
COUNTRY_CURRENCY = {
    "CZ": "CZK", "SK": "EUR", "PL": "PLN", "DE": "EUR", "AT": "EUR", "FR": "EUR", "ES": "EUR",
    "IT": "EUR", "HR": "EUR", "SI": "EUR", "BG": "EUR", "HU": "HUF", "RO": "RON", "GB": "GBP",
    "CH": "CHF", "RS": "RSD",
}
# Měny jediné země — z nich jde zemi odvodit. EUR platí ve víc zemích, zemi neurčí.
_CURRENCY_COUNTRY = {"CZK": "CZ", "PLN": "PL", "HUF": "HU", "RON": "RO", "RSD": "RS"}

# Jen země s jiným pásmem než Praha; ostatní z COUNTRY_CURRENCY mají totéž i se změnou času.
_COUNTRY_TIMEZONE = {"GB": "Europe/London", "RO": "Europe/Bucharest", "BG": "Europe/Sofia"}

_MARKS = {"kc": "CZK", "czk": "CZK", "eur": "EUR", "€": "EUR", "zl": "PLN", "pln": "PLN"}
_MARK = r"(?P<mark>kc|czk|eur|€|zl|pln)"
_WORD_MARK_RE = re.compile(rf"(?<![a-z]){_MARK}(?![a-z])")
_AMOUNT = r"-?\d[\d ]*[.,]\d{2}"
_TOTAL_RE = re.compile(
    r"^(?:celkem|celkom|k uhrad|na uhradu|k zaplaceni|na zaplatenie|soucet|spolu|suma|summe|zu zahlen|do zaplaty|"
    r"razem|total)")
_UNIT_PRICE_RE = re.compile(rf"(?<![a-z]){_MARK}\s*/\s*(?:kg|ks|g|l|ml|mj|szt)\b")
_COLUMN_RE = re.compile(rf"^(?:.*\b(?:cena|cenou)\s*)?{_MARK}$")

# Slova, která tiskne jen slovenská pokladna (text bez diakritiky). „Spolu" a „celkom" sem
# nepatří — jsou to popisky součtu, ne důkaz státu.
_SLOVAK_RE = re.compile(
    r"(?<![a-z])(?:ic dph|e-?kasa|prevadzka|dakujeme|kod pokladnice|dkp\s*:|okp\s*:)(?![a-z])")
# Slovenské IČ DPH pod popiskem, který OCR zkomolilo („lČ DPH", „IČ. DPH") nebo úplně chybí.
# Číslo má vždy 10 číslic; IBAN („SK31 1200 0000…") neprojde.
_SK_VAT_RE = re.compile(r"(?<![a-z0-9])sk ?\d{4} ?\d{3} ?\d{3}(?![\da-z])")
_ICO_LABEL_RE = re.compile(r"(?<![a-z])ico\s*[:.]?\s*\d{8}(?!\d)")
_POSTAL_CITY_RE = re.compile(r"(?:^|,\s*)(?P<postal>\d{3} ?\d{2})\s+[a-z]")
_ADDRESS_LINES = 20


@dataclass(frozen=True)
class ReceiptLocale:
    """`country` je None, když ji účtenka neprozradí. `currency_printed` False = jen odvozená
    ze země, nebo (bez jediného vodítka) předpoklad české účtenky."""

    country: str | None
    currency: str
    currency_printed: bool

    @property
    def timezone(self) -> ZoneInfo:
        """Pásmo obchodu — účtenka tiskne místní čas bez pásma."""
        return ZoneInfo(_COUNTRY_TIMEZONE.get(self.country, "Europe/Prague"))


def _price_mark(line: str) -> str | None:
    """Měna vytištěná u peněžního údaje na (složeném) řádku."""
    unit = _UNIT_PRICE_RE.search(line)
    if unit:
        return _MARKS[unit["mark"]]
    if _TOTAL_RE.match(line) and re.search(_AMOUNT, line):
        mark = _WORD_MARK_RE.search(line)
        return _MARKS[mark["mark"]] if mark else None
    column = _COLUMN_RE.match(line.strip(" \t-_=.·•~"))
    return _MARKS[column["mark"]] if column else None


def _is_slovak(folded: list[str], printed: set[str]) -> bool:
    """Slovenská účtenka, u které stát neurčilo DIČ pod čitelným popiskem (generic.find_vat_country).

    Popisek „IČO" mají jen Česko a Slovensko; rozhodne mezi nimi PSČ (slovenské začíná 0, 8 nebo
    9, české 1-7), a když se nepřečetlo, vytištěná eura. Koruny kdekoli Slovensko vylučují.
    """
    if "CZK" in printed:
        return False
    if any(_SK_VAT_RE.search(line) or _SLOVAK_RE.search(line) for line in folded):
        return True
    if not any(_ICO_LABEL_RE.search(line) for line in folded):
        return False
    postals = [match["postal"] for line in folded[:_ADDRESS_LINES] if (match := _POSTAL_CITY_RE.search(line))]
    if postals:
        return all(postal[0] in "089" for postal in postals)
    return "EUR" in printed


def detect(texts: list[str]) -> ReceiptLocale:
    """`texts` je SYROVÉ OCR — normalize.clean_lines hlavičku sloupce („EUR") zahazuje."""
    lines = [clean for text in texts for line in text.splitlines() if (clean := normalize.clean_line(line))]
    country = generic.find_vat_country(lines) or generic.find_vat_country(lines, whole=True)
    folded = [fold(line) for line in lines]

    printed = {_MARKS[match["mark"]] for line in folded for match in _WORD_MARK_RE.finditer(line)}
    if country is None and _is_slovak(folded, printed):
        country = "SK"
    domestic = COUNTRY_CURRENCY.get(country)
    if domestic in printed:
        return ReceiptLocale(country, domestic, True)
    currency = next((mark for line in folded if (mark := _price_mark(line))), None)
    if currency:
        return ReceiptLocale(country or _CURRENCY_COUNTRY.get(currency), currency, True)
    return ReceiptLocale(country, domestic or COUNTRY_CURRENCY[DEFAULT_COUNTRY], False)
