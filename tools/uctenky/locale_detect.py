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
from normalize import VAT_PREFIX_COUNTRY, fold
from profiles import generic

DEFAULT_COUNTRY = "CZ"

# Zrcadlí app.i18n.country-currency na backendu (docs/lokalizace.md).
COUNTRY_CURRENCY = {
    "CZ": "CZK", "SK": "EUR", "PL": "PLN", "DE": "EUR", "AT": "EUR", "FR": "EUR", "ES": "EUR",
    "IT": "EUR", "HR": "EUR", "SI": "EUR", "BG": "EUR", "HU": "HUF", "RO": "RON", "GB": "GBP",
    "CH": "CHF", "RS": "RSD",
}
# Měna států, které detekce DIČ pozná navíc. Obchod v nich katalog založit neumí, ale účtenka
# se nesmí vydávat za korunovou — COUNTRY_CURRENCY proto zůstává zrcadlem backendu.
_RECEIPT_CURRENCY = COUNTRY_CURRENCY | {
    "BE": "EUR", "CY": "EUR", "DK": "DKK", "EE": "EUR", "FI": "EUR", "GR": "EUR", "IE": "EUR", "LT": "EUR",
    "LU": "EUR", "LV": "EUR", "MT": "EUR", "NL": "EUR", "PT": "EUR", "SE": "SEK",
}
# Měny jediné země — z nich jde zemi odvodit. EUR platí ve víc zemích, zemi neurčí.
_CURRENCY_COUNTRY = {"CZK": "CZ", "PLN": "PL", "HUF": "HU", "RON": "RO", "RSD": "RS"}

# Jen země s jiným pásmem než Praha; ostatní z _RECEIPT_CURRENCY mají totéž i se změnou času.
# U Portugalska a Španělska pevnina. Zrcadlí ReceiptTimezone na backendu (den kurzu).
_COUNTRY_TIMEZONE = {
    "BG": "Europe/Sofia", "CY": "Asia/Nicosia", "EE": "Europe/Tallinn", "FI": "Europe/Helsinki",
    "GB": "Europe/London", "GR": "Europe/Athens", "IE": "Europe/Dublin", "LT": "Europe/Vilnius",
    "LV": "Europe/Riga", "PT": "Europe/Lisbon", "RO": "Europe/Bucharest",
}

_MARKS = {"kc": "CZK", "czk": "CZK", "eur": "EUR", "€": "EUR", "zl": "PLN", "pln": "PLN"}
_MARK = r"(?P<mark>kc|czk|eur|€|zl|pln)"
_WORD_MARK_RE = re.compile(rf"(?<![a-z]){_MARK}(?![a-z])")
_AMOUNT = r"-?\d[\d ]*[.,]\d{2}"
_TOTAL_RE = re.compile(
    r"^(?:celkem|celkom|k uhrad|na uhradu|k zaplaceni|na zaplatenie|soucet|spolu|suma|summe|gesamt|zu zahlen|do zaplaty|"
    r"razem|total)")
_UNIT_PRICE_RE = re.compile(rf"(?<![a-z]){_MARK}\s*/\s*(?:kg|ks|g|l|ml|mj|szt)\b")
_COLUMN_RE = re.compile(rf"^(?:.*\b(?:cena|cenou)\s*)?{_MARK}$")

# Tvar DIČ za prefixem státu (9 = číslice, X = číslice nebo písmeno, L = písmeno, ostatní
# doslova). Prefix má celá EU, popisek je ale v každém jazyce jiný, proto rozhoduje tvar čísla.
_VAT_SHAPES = {
    "AT": ("U99999999",), "BE": ("9999999999",), "BG": ("9999999999", "999999999"), "CY": ("99999999X",),
    # Česká fyzická osoba má za CZ rodné číslo — bere se z něj jen stát, za IČO se nevydává.
    "CZ": ("99999999", "999999999", "9999999999"),
    "DE": ("999999999",), "EE": ("999999999",), "EL": ("999999999",), "ES": ("X9999999X",),
    "FR": ("XX999999999",), "GB": ("999999999",), "HR": ("99999999999",),
    "IE": ("9999999L", "9999999LL", "9X99999L"), "IT": ("99999999999",),
    "LT": ("999999999999", "999999999"), "LV": ("99999999999",), "NL": ("999999999B99",),
    "PL": ("9999999999",), "PT": ("999999999",), "SE": ("999999999999",), "SK": ("9999999999",),
}
# Tak krátké číslo může být i kód zboží nebo dokladu — platí jen vedle daňového popisku.
_SHORT_VAT_SHAPES = {
    "DK": ("99999999",), "FI": ("99999999",), "HU": ("99999999",), "LU": ("99999999",), "MT": ("99999999",),
    "SI": ("99999999",), "RO": ("9999999999", "999999999", "99999999", "9999999", "999999"),
}
_VAT_LABEL_RE = re.compile(
    r"(?<![a-z])(?:vat|tva|p\.? ?iva|partita iva|iva|btw|mwst|ust|uid|moms|alv|pdv|ddv|pvm|pvn|kmkr|nif|cif|cui"
    r"|nip|dic|ic dph|adoszam|afm)(?![a-z])")
# Popisky jediného státu — číslo pod nimi bývá i bez prefixu.
_NATIONAL_ID_RES = (
    ("HR", re.compile(r"(?<![a-z])oib\s*:?\s*\d{11}(?!\d)")),
    ("IT", re.compile(r"(?<![a-z])(?:p\.? ?iva|partita iva)\s*:?\s*\d{11}(?!\d)")),
    ("PL", re.compile(r"(?<![a-z])nip\s*:?\s*\d{3}-?\d{3}-?\d{2}-?\d{2}(?!\d)")),
    ("CH", re.compile(r"(?<![a-z])che-?\d{3}\.?\d{3}\.?\d{3}(?!\d)")),
)


def _vat_re(shapes: dict[str, tuple[str, ...]], separated: bool) -> re.Pattern:
    """`separated` snese mezery, tečky a pomlčky uvnitř čísla („BE 0123.456.789")."""
    gap = r"[ .\-]?" if separated else ""
    chars = {"9": r"\d", "X": r"[\dA-Z]", "L": "[A-Z]"}
    numbers = [prefix + gap + gap.join(chars.get(char, char) for char in shape)
               for prefix, variants in shapes.items() for shape in variants]
    return re.compile(rf"(?<![A-Za-z0-9])(?:{'|'.join(numbers)})(?![A-Za-z0-9])")


_VAT_RE = _vat_re(_VAT_SHAPES, separated=False)
_LABELLED_VAT_RE = _vat_re(_VAT_SHAPES | _SHORT_VAT_SHAPES, separated=True)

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
# „Kaufland česká republika v.o.s." — DIČ na účtence není a slova „Brutto", „Netto" by ji jinak
# vydala za německou. Jen název firmy nahoře; níž může jít o zemi původu zboží.
_CZECH_COMPANY_RE = re.compile(r"(?<![a-z])ceska republika,?\s+(?:v\.? ?o\.? ?s|s\.? ?r\.? ?o|a\.? ?s)(?![a-z])")
_COMPANY_LINES = 5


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


def _vat_shape_country(lines: list[str], folded: list[str], printed: set[str]) -> str | None:
    """Stát z DIČ pod jakýmkoli popiskem nebo bez něj. Stát, jehož měna odporuje té vytištěné,
    se nebere — může to být DIČ dodavatele nebo kód zboží."""
    for line, plain in zip(lines, folded):
        labelled = _VAT_LABEL_RE.search(plain)
        match = (_LABELLED_VAT_RE if labelled else _VAT_RE).search(line)
        country = VAT_PREFIX_COUNTRY[match[0][:2]] if match else next(
            (code for code, pattern in _NATIONAL_ID_RES if pattern.search(plain)), None)
        if country and (not printed or _RECEIPT_CURRENCY[country] in printed):
            return country
    return None


def _is_slovak(folded: list[str], printed: set[str], currency: str | None) -> bool:
    """Slovenská účtenka, u které stát neurčilo DIČ pod čitelným popiskem (generic.find_vat_country).

    Popisek „IČO" mají jen Česko a Slovensko; rozhodne mezi nimi PSČ (slovenské začíná 0, 8 nebo
    9, české 1-7), a když se nepřečetlo, eura u peněžního údaje (`currency`) — „Kurz 1 EUR = 25,00"
    tiskne i česká pokladna. Koruny kdekoli Slovensko vylučují.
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
    return currency == "EUR"


@dataclass(frozen=True)
class Known:
    """Co se o účtence zjistilo dřív z celého tisku. Uložený text nemá patičku (DIČ, daň), takže
    při novém rozpoznání by se z něj stát, měna ani jazyk už poznat nemusely."""

    country: str | None = None
    # Jen měna doložená tiskem, ne odhad.
    currency: str | None = None
    language: str | None = None


def with_known(found: ReceiptLocale, known: Known | None) -> ReceiptLocale:
    """Doplní, co text neprozradil; co v něm je, má přednost."""
    if known is None:
        return found
    country = found.country or known.country
    if found.currency_printed:
        return ReceiptLocale(country, found.currency, True)
    if known.currency:
        return ReceiptLocale(country, known.currency, True)
    return ReceiptLocale(country, _RECEIPT_CURRENCY.get(country, found.currency), False)


def detect(texts: list[str]) -> ReceiptLocale:
    """`texts` je SYROVÉ OCR — normalize.clean_lines hlavičku sloupce („EUR") zahazuje."""
    lines = [clean for text in texts for line in text.splitlines() if (clean := normalize.clean_line(line))]
    country = generic.find_vat_country(lines) or generic.find_vat_country(lines, whole=True)
    folded = [fold(line) for line in lines]

    printed = {_MARKS[match["mark"]] for line in folded for match in _WORD_MARK_RE.finditer(line)}
    country = country or _vat_shape_country(lines, folded, printed)
    currency = next((mark for line in folded if (mark := _price_mark(line))), None)
    if country is None and printed <= {"CZK"} and any(
            _CZECH_COMPANY_RE.search(line) for line in folded[:_COMPANY_LINES]):
        country = "CZ"
    if country is None and _is_slovak(folded, printed, currency):
        country = "SK"
    domestic = _RECEIPT_CURRENCY.get(country)
    if domestic in printed:
        return ReceiptLocale(country, domestic, True)
    if currency:
        return ReceiptLocale(country or _CURRENCY_COUNTRY.get(currency), currency, True)
    return ReceiptLocale(country, domestic or COUNTRY_CURRENCY[DEFAULT_COUNTRY], False)
