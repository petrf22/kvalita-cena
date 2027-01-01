"""Obecný profil pro řetězce, které zatím vlastní profil nemají.

Účtenky českých obchodů mají společnou kostru: nahoře název a adresa provozovny s IČ/DIČ,
uprostřed položky, pak řádek s celkovou částkou („Celkem", „K úhradě", „Součet") a pod ním
patička s platbou. Obecný profil se opírá jen o tuhle kostru — skládání řádků je stejné jako
u vlastních profilů (lines.py). Když něco nesedí, pozná se to na kontrolním součtu
a uživatel řádky stejně potvrzuje jeden po druhém.

Z patičky se stejně jako u vlastních profilů bere JEN datum, čas a celková částka
(docs/soukromi.md, „Účtenky") — číslo karty ani věrnostní údaje dál nejdou. Jedinou výjimkou
je adresa prodejny v profilu coop.
"""

from __future__ import annotations

import re
from datetime import datetime
from decimal import Decimal
from zoneinfo import ZoneInfo

from normalize import AMOUNT, AMOUNT_RE, CURRENCY_MARK, VAT_PREFIX_COUNTRY, fold, is_valid_ico, parse_amount
from profiles.base import Footer, Profile, ReceiptHeader

COUNTRY = "CZ"
CURRENCY = "CZK"
TIMEZONE = ZoneInfo("Europe/Prague")
HEADER_LINES = 10

_POSTAL_CITY_RE = re.compile(r"^(?P<postal>\d{3}\s?\d{2})\s+(?P<city>\D.*)$")
_ICO_RE = re.compile(r"\b(?:IČO?|ICO?)\s*[:.]?\s*(?P<ico>\d{8})\b", re.IGNORECASE)
# IČO pod popiskem, který OCR zkomolilo: „ICU", „IC0", „JČO", „1ČO". Bere se jen s platnou
# kontrolní číslicí (normalize.is_valid_ico) a nesmí to být konec slova („DIČ: 12345678").
_ICO_OCR_RE = re.compile(r"(?<![^\W\d_])[IJl1|][ČčCc][OoUuQ0D]?\s*[:.]?\s*(?P<ico>\d{8})\b")
# DIČ a jeho obdoby v dalších jazycích: VAT No./Number/ID, USt-IdNr. (DE), UID (AT), IČ DPH
# (SK), NIP (PL). Prefix před číslem je kód státu (normalize.VAT_PREFIX_COUNTRY). U české
# právnické osoby je DIČ = „CZ" + IČO; u fyzické osoby je za CZ rodné číslo (9-10 číslic),
# a to se nikam dál neposílá (docs/soukromi.md).
_VAT_ID_RE = re.compile(
    r"\b(?P<label>DI[ČC]|I[ČC]\s*DPH|VAT(?:\s*(?:Reg\.?\s*)?(?:No\.?|Number|ID))?"
    r"|USt\.?\s*-?\s*Id\.?\s*-?\s*Nr\.?|UID(?:\s*-?\s*Nr\.?)?|NIP)"
    r"\s*[:.]?\s*(?P<prefix>[A-Z]{2})?\s*(?P<number>U?\d[\dA-Z]{1,13})\b",
    re.IGNORECASE,
)
# Nejkratší DIČ v EU má 7 číslic (Irsko: 1234567X). Kratší „číslo" je gramáž nebo cena —
# „NIP 250ML 49,90 A" je položka, ne daňový identifikátor, a nesmí posunout konec hlavičky.
_VAT_MIN_DIGITS = 7


def _vat_matches(line: str) -> list[re.Match]:
    return [match for match in _VAT_ID_RE.finditer(line)
            if sum(char.isdigit() for char in match["number"]) >= _VAT_MIN_DIGITS]
_COMPANY_LINE_RE = re.compile(
    r"\b(IČO?|DIČ|ICO?|s\.\s?r\.\s?o\.|a\.\s?s\.|spol\.|soud|spis\.?\s*zn|zaps[aá]n|datum|čas|cas\s*:|"
    r"pokladn|provozovna|filiálka|tel\.?|www\.)",
    re.IGNORECASE,
)
# I bez diakritiky: pokladna s anglickým překladem tiskne „Soucet s DPH/VAT 301,00" a pod ním
# daňový rozpis — nepoznaný součet by z něj i z rozpisu udělal zboží.
_TOTAL_RE = re.compile(
    rf"^(?:celkem(?:\s+k\s+[uú]hrad[eě])?|k\s+[uú]hrad[eě]|k\s+zaplacen[ií]|sou[cč]et|suma|total)\b(?P<label>\D*)"
    rf"(?P<total>{AMOUNT})\s*{CURRENCY_MARK}\s*$",
    re.IGNORECASE,
)
# „Soucet bez DPH 53,57", „Celkem DPH 6,43", „Celkem základ daně" — dílčí částka, ne celková.
# DPH v popisku celkové částky stojí jen jako „s DPH", „vč. DPH" nebo s „incl.".
_PARTIAL_LABEL_RE = re.compile(r"\b(?:bez|zaklad\w*)\b")
_VAT_INCLUDED_RE = re.compile(r"\b(?:s|vc|vcetne|vratane)\b\.?\s*dph|\bincl")
# Mezisoučet, dílčí součet a zaokrouhlení NAD celkovou částkou (Penny) — nejsou to položky, blok položek
# jimi končí. Zaokrouhlení se ale do kontrolního součtu připočte (Footer.rounding).
_SUBTOTAL_RE = re.compile(r"^(?:mezisou[čc]et|sou[cč]et|zaokrouhlen[ií])\b", re.IGNORECASE)
_ROUNDING_RE = re.compile(rf"^zaokrouhlen[ií]\b\D*?(?P<amount>{AMOUNT})\s*{CURRENCY_MARK}\s*$", re.IGNORECASE)
# Datum a čas na dvou řádcích (Penny): „Datum: 20.09.2026" a pod ním „Čas: 08:22:39".
_DATE_ONLY_RE = re.compile(r"\b(?P<day>\d{1,2})[./](?P<month>\d{1,2})[./](?P<year>\d{4}|\d{2})\b")
_TIME_ONLY_RE = re.compile(r"^(?:[čc]as\b\s*:?\s*)?(?P<hour>\d{1,2}):(?P<minute>\d{2})(?::\d{2})?\b", re.IGNORECASE)
# 30.09.2026 18:42(:05) | 30.09.26 18:42 | 30/09/26 18:42 | 2026-09-30 18:42 | 16:03:58 17.10.2026
# (čas před datem tiskne pokladna farmářské prodejny, profil pocet-cena)
# | Datum: 05.09.2026 Čas: 11:29:08 (Penny v hlavičce; u platby hotově je to jediné datum).
# Vzory se zkouší v tomhle pořadí, takže poslední jen doplní shodu tam, kde dřív žádná nebyla.
_DATETIME_RES = (
    re.compile(r"\b(?P<day>\d{1,2})[./](?P<month>\d{1,2})[./](?P<year>\d{2}|\d{4})\s+(?:[čČcC]as\s*:?\s*)?"
               r"(?P<hour>\d{1,2}):(?P<minute>\d{2})"),
    re.compile(r"\b(?P<year>\d{4})-(?P<month>\d{2})-(?P<day>\d{2})[ T](?P<hour>\d{2}):(?P<minute>\d{2})"),
    re.compile(r"\b(?P<hour>\d{1,2}):(?P<minute>\d{2})(?::\d{2})?\s+"
               r"(?P<day>\d{1,2})[./](?P<month>\d{1,2})[./](?P<year>\d{4}|\d{2})\b"),
    # 13-12-2026 14:54:45 (slovenský Kaufland)
    re.compile(r"\b(?P<day>\d{1,2})-(?P<month>\d{1,2})-(?P<year>\d{4})\s+(?P<hour>\d{1,2}):(?P<minute>\d{2})"),
    # 2026.12.15. 14:57 | 2026. 12. 15. 14:57 (Maďarsko)
    re.compile(r"\b(?P<year>\d{4})\.\s?(?P<month>\d{1,2})\.\s?(?P<day>\d{1,2})\.?\s+(?P<hour>\d{1,2}):(?P<minute>\d{2})"),
)

# Celý řádek je datum s časem, za ním smí být jen jedno označení pokladny nebo dokladu.
_DATETIME_LINE_RE = re.compile(
    r"^\d{1,2}[./]\d{1,2}[./](?:\d{4}|\d{2})\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s+[A-Z]*\d+)?$", re.IGNORECASE)


def matches(raw_lines: list[str]) -> bool:
    return True


def _header_end(raw_lines: list[str]) -> int:
    """Index prvního řádku bloku položek: za posledním řádkem adresy/IČ v hlavičce."""
    end = 0
    for index, line in enumerate(raw_lines[:HEADER_LINES]):
        if AMOUNT_RE.search(line) and not _is_company_line(line):
            break
        if _POSTAL_CITY_RE.match(line) or _is_company_line(line):
            end = index + 1
    return end


def _is_company_line(line: str) -> bool:
    return bool(_COMPANY_LINE_RE.search(line) or _ICO_OCR_RE.search(line) or _vat_matches(line))


def _vat_ids(raw_lines: list[str], whole: bool = False) -> list[tuple[str, str | None, str]]:
    """(popisek, prefix státu velkými písmeny nebo None, číslo) z hlavičky, s `whole` z celé účtenky."""
    found = []
    for line in raw_lines if whole else raw_lines[:HEADER_LINES + 5]:
        for match in _vat_matches(line):
            prefix = match["prefix"].upper() if match["prefix"] else None
            found.append((match["label"], prefix, match["number"]))
    return found


def find_ico(raw_lines: list[str]) -> str | None:
    """IČO z hlavičky: popisek IČO, pak IČO pod zkomoleným popiskem, nakonec české DIČ."""
    lines = raw_lines[:HEADER_LINES + 5]
    for line in lines:
        match = _ICO_RE.search(line)
        if match:
            return match["ico"]
    for line in lines:
        for match in _ICO_OCR_RE.finditer(line):
            if is_valid_ico(match["ico"]):
                return match["ico"]
    for label, prefix, number in _vat_ids(raw_lines):
        # Bez prefixu jen pod českým popiskem DIČ — „NIP: 52602509" IČO není.
        czech = prefix == "CZ" or (prefix is None and label.upper().startswith("DI"))
        if czech and len(number) == 8 and number.isdigit():
            return number
    return None


def find_vat_country(raw_lines: list[str], whole: bool = False) -> str | None:
    """Stát provozovatele podle prefixu DIČ / VAT ID („CZ64945880" -> CZ).

    `whole` hledá i pod položkami — německý Lidl tiskne USt-IdNr. až v patičce.
    """
    for _, prefix, _ in _vat_ids(raw_lines, whole):
        if prefix in VAT_PREFIX_COUNTRY:
            return VAT_PREFIX_COUNTRY[prefix]
    return None


# Řádky hlavičky, které nejsou název obchodu, ani když je horní okraj účtenky useknutý
# a název chybí: identifikátory, zápis v obchodním rejstříku („MĚST. SOUD PRAHA C/42812"),
# kontakt a údaje pokladny. „s.r.o." sem nepatří — to v názvu je.
_NOT_NAME_RE = re.compile(
    r"\b(?:tel\.?|www\.|datum|čas|cas\s*:|pokladn|e-?mail|soud|spis\.?\s*zn|zaps[aá]n|rejst[řr]ík)"
    r"|\b[A-Z]{1,2}\s*/\s*\d{3,}\b",
    re.IGNORECASE,
)


# Ulice s číslem domu na konci („Hlavní 12", „Nádražní 1520/3a").
_STREET_RE = re.compile(r"\D\s\d+[a-zA-Z]?(?:/\d+[a-zA-Z]?)?$")


def store_name(header: list[str]) -> str | None:
    """První řádek hlavičky, který je název — ne IČO/DIČ, adresa ani kontakt.

    Když je horní okraj účtenky useknutý, název chybí úplně; pak je lepší žádný název než
    „ICU: 64945880" nebo ulice — obchod se dál dá najít podle IČO a adresy.
    """
    for index, line in enumerate(header):
        if (_ICO_RE.search(line) or _ICO_OCR_RE.search(line) or _vat_matches(line)
                or _POSTAL_CITY_RE.match(line) or _NOT_NAME_RE.search(line)):
            continue
        before_city = index + 1 < len(header) and _POSTAL_CITY_RE.match(header[index + 1])
        if before_city and _STREET_RE.search(line):
            continue
        return line
    return None


def read_header(raw_lines: list[str]) -> ReceiptHeader:
    end = _header_end(raw_lines)
    header = raw_lines[:end] if end else raw_lines[:1]
    raw_name = store_name(header)
    street, postal, city = None, None, None
    for index, line in enumerate(header):
        match = _POSTAL_CITY_RE.match(line)
        if match:
            postal, city = match["postal"], match["city"].strip()
            if index > 0 and not _is_company_line(header[index - 1]) and header[index - 1] != raw_name:
                street = header[index - 1]
            break
    return ReceiptHeader(raw_name=raw_name, country=COUNTRY, street=street, postal_code=postal,
                         city=city, ico=find_ico(raw_lines))


def parse_datetime(line: str) -> datetime | None:
    for pattern in _DATETIME_RES:
        match = pattern.search(line)
        if not match:
            continue
        year = int(match["year"])
        year = 2000 + year if year < 100 else year
        try:
            return datetime(year, int(match["month"]), int(match["day"]),
                            int(match["hour"]), int(match["minute"]), tzinfo=TIMEZONE)
        except ValueError:
            continue
    return None


def parse_split_datetime(lines: list[str]) -> datetime | None:
    """Datum na jednom řádku a čas hned na dalším („Datum: 20.09.2026" / „Čas: 08:22:39")."""
    for index, line in enumerate(lines[:-1]):
        date = _DATE_ONLY_RE.search(line)
        time = _TIME_ONLY_RE.match(lines[index + 1])
        if not date or not time:
            continue
        year = int(date["year"])
        try:
            return datetime(2000 + year if year < 100 else year, int(date["month"]), int(date["day"]),
                            int(time["hour"]), int(time["minute"]), tzinfo=TIMEZONE)
        except ValueError:
            continue
    return None


def _match_total(line: str) -> re.Match | None:
    """Řádek s celkovou částkou, ne se základem daně ani samotnou daní."""
    match = _TOTAL_RE.match(line)
    if match is None:
        return None
    label = fold(match["label"])
    if _PARTIAL_LABEL_RE.search(label) or ("dph" in label and not _VAT_INCLUDED_RE.search(label)):
        return None
    return match


def is_datetime_line(line: str) -> bool:
    """„08.12.2026 15:37:28 K129018" pod hlavičkou — datum a číslo pokladny, ne zboží."""
    return bool(_DATETIME_LINE_RE.match(line))


def items_start(raw_lines: list[str]) -> int:
    """Index prvního řádku položek: za hlavičkou a za datem, které stojí hned pod ní."""
    start = _header_end(raw_lines)
    while start < len(raw_lines) and is_datetime_line(raw_lines[start]):
        start += 1
    return start


def split_body(raw_lines: list[str]) -> tuple[list[str], Footer]:
    start = items_start(raw_lines)
    end, printed_total = len(raw_lines), None
    for index in range(start, len(raw_lines)):
        total = _match_total(raw_lines[index])
        if total:
            end, printed_total = index, parse_amount(total["total"])
            break

    body_end, rounding = end, Decimal(0)
    if printed_total is not None:
        for index in range(start, end):
            if _SUBTOTAL_RE.match(raw_lines[index]) or _TOTAL_RE.match(raw_lines[index]):
                body_end = min(body_end, index)
                rounded = _ROUNDING_RE.match(raw_lines[index])
                if rounded:
                    rounding += parse_amount(rounded["amount"])

    purchased_at = None
    # Datum bývá v patičce; některé pokladny ho tisknou do hlavičky.
    outside = [*raw_lines[end:], *raw_lines[:start]]
    for line in outside:
        purchased_at = parse_datetime(line)
        if purchased_at:
            break
    if purchased_at is None:
        purchased_at = parse_split_datetime(raw_lines[end:]) or parse_split_datetime(raw_lines[:start])
    return raw_lines[start:body_end], Footer(purchased_at=purchased_at, printed_total=printed_total,
                                             total_index=end if printed_total is not None else None,
                                             rounding=rounding)


PROFILE = Profile(
    name="obecny",
    currency=CURRENCY,
    matches=matches,
    read_header=read_header,
    split_body=split_body,
)
