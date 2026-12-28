"""Očista syrového OCR textu a práce s částkami (kroky 1-2 normalizace).

Záměrně obsahuje JEN deterministická pravidla (regexy). „Vylepšení" textu jazykovým
modelem se neosvědčilo — druhý průchod přes qwen2.5:14b-instruct nad výstupem OCR
z účtenky Penny (06.09.2026) zahodil celý řádek s množstvím:

    3.000 ks x 36.90 Kč /ks              ->   Balsýr bloček 47% 200g   110.70 Kč
    Balsýr bloček 47% 200g C 110.70

Zůstalo 110,70, což je zaplaceno za TŘI kusy; cena z regálu je 36,90/ks. Importér
krmený takovým textem uloží trojnásobek. Týž model při jiném běhu přejmenoval zboží
(GRAN MORAV.STR.100G -> „GRAN MAROKSKÝ STR."), což je horší — tichá halucinace, kterou
kontrolní součet nezachytí. Model proto dělá výhradně obrázek -> text, nic dál.
"""

from __future__ import annotations

import re
import unicodedata
from decimal import Decimal

# Nula se z OCR často vrací jako písmeno O — opravuje se VÝHRADNĚ uvnitř tokenu, který má
# jinak tvar částky. Plošná záměna přes celý řádek by mrzačila názvy zboží.
_D = "[0-9Oo]"

# 986,20 | 1 369,20 | 1526,70 | -79,00 | 986.20 (mezera i nedělitelná mezera jako oddělovač
# tisíců, ale i bez něj — pokladna, která mezeru netiskne, by jinak z 1526,70 dala jen 526,70)
AMOUNT = rf"-?(?:{_D}{{1,3}}(?:[  ]{_D}{{3}})+|{_D}+)[.,]{_D}{{2}}"
AMOUNT_RE = re.compile(AMOUNT)

# Nepovinná značka měny za částkou (do regexů s re.IGNORECASE). Kterou měnu účtenka má,
# rozhoduje locale_detect.py, tady jen nesmí překážet.
CURRENCY_MARK = r"(?:Kč|Kc|CZK|€|EUR)?"

# Jednotková cena na řádku s množstvím („1.000 ks x 49:90 Kč /ks") — OCR tam čte desetinnou
# tečku i jako dvojtečku. Jen tam: řádek je ukotvený množstvím, „x" a „/jednotka", takže
# dvojtečka nemůže být čas. Obecná AMOUNT dvojtečku nepřipouští, jinak by čas „13:07"
# z hlavičky vypadal jako částka.
UNIT_AMOUNT = AMOUNT.replace("[.,]", "[.,:]")

_ZERO_LIKE = str.maketrans({"O": "0", "o": "0"})


def parse_amount(text: str) -> Decimal:
    """Částka z účtenky na Decimal. Desetinná čárka i dvojtečka (UNIT_AMOUNT), mezera v tisících,
    O místo nuly."""
    cleaned = (text.translate(_ZERO_LIKE).replace(" ", "").replace(" ", "").replace(",", ".")
               .replace(":", "."))
    return Decimal(cleaned)


def format_amount(value: Decimal) -> str:
    """Peněžní hodnota do JSONu jako řetězec — přes float by se cestou rozbila."""
    return f"{value:.2f}"


_GTIN_LENGTHS = {8, 12, 13, 14}


def is_valid_ico(code: str) -> bool:
    """České IČO s platnou kontrolní číslicí (váhy 8..2, modulo 11).

    Pojistka pro IČO pod popiskem, který OCR zkomolilo („ICU: 64945880"): bez platné
    kontrolní číslice se takový řádek za IČO nepovažuje.
    """
    if not code.isdigit() or len(code) != 8:
        return False
    weighted = sum(int(digit) * weight for digit, weight in zip(code[:7], range(8, 1, -1)))
    return (11 - weighted % 11) % 10 == int(code[7])


# Prefix DIČ / VAT ID -> kód státu (ISO 3166-1). Řecko má ve VIES prefix EL, ne GR.
VAT_PREFIX_COUNTRY = {code: code for code in (
    "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "HR", "HU", "IE", "IT", "LT",
    "LU", "LV", "MT", "NL", "PL", "PT", "RO", "SE", "SI", "SK", "GB")} | {"EL": "GR"}


def is_valid_gtin(code: str) -> bool:
    """EAN-8/UPC-A/EAN-13/GTIN-14 s platnou kontrolní číslicí (GS1, váhy 3-1 zprava).

    OCR čte čárové kódy pod položkou s chybou v jedné číslici (5997321796297 místo
    5997321736297) a server kontroluje jen formát. Kontrolní číslice zachytí každou záměnu
    jedné číslice, a tak se dál pošle jen kód, který jí projde — chybně přečtený EAN by
    jinak spároval úplně jiné zboží.
    """
    if not code.isdigit() or len(code) not in _GTIN_LENGTHS:
        return False
    digits = [int(char) for char in code]
    weighted = sum(digit * (3 if index % 2 == 0 else 1) for index, digit in enumerate(reversed(digits[:-1])))
    return (10 - weighted % 10) % 10 == digits[-1]


def fold(line: str) -> str:
    """Malá písmena bez diakritiky — OCR ji ztrácí („NA UHRADU")."""
    text = unicodedata.normalize("NFD", line.lower())
    return "".join(char for char in text if not unicodedata.combining(char))


def clean_line(line: str) -> str:
    """Sjednotí mezery a znaky, které OCR střídá (× vs x, nedělitelné mezery, uvozovky)."""
    text = unicodedata.normalize("NFC", line)
    text = text.replace(" ", " ").replace(" ", " ").replace(" ", " ")
    text = text.replace("×", "x").replace("✕", "x")
    text = re.sub(r"\s+", " ", text)
    return text.strip()


# Oddělovací linky z tisku (---- . . . . ====) nenesou žádný údaj.
_SEPARATOR_RE = re.compile(r"^[\s\-_=.·•~]*$")
# Hlavička cenového sloupce.
_COLUMN_HEADER_RE = re.compile(r"^(Kč|KČ|Kc|CZK|EUR|€)$", re.IGNORECASE)


def is_noise(line: str) -> bool:
    """Řádek bez užitečného obsahu — oddělovač nebo hlavička sloupce.

    Albert tiskne hlavičku sloupce do oddělovací linky (`-------Kč---`), OCR ji pak čte
    jako `Kc---`, proto se hlavička hledá až po odříznutí znaků oddělovače.
    """
    if _SEPARATOR_RE.match(line):
        return True
    return bool(_COLUMN_HEADER_RE.match(line.strip(" \t-_=.·•~")))


# Maskované číslo platební/věrnostní karty (**** 1234, XXXXXXXXXXXX1234, ####1234) — pojistka pro
# syrový text, kdyby se patička nedala oddělit podle řádku s celkovou částkou.
_MASKED_NUMBER_RE = re.compile(r"[*xX#]{4,}[\s-]*\d{2,}|\*{2,}\s*\d{4}")


def is_sensitive(line: str) -> bool:
    """Řádek s maskovaným číslem karty — do textu pro server nepatří (docs/soukromi.md)."""
    return bool(_MASKED_NUMBER_RE.search(line))


# Údaje platebního terminálu a fiskálního modulu — do řádků zboží nepatří nikde.
_TERMINAL_RE = re.compile(
    r"\b(?:terminal|autori[sz]|autcod|approved|approval|contactless|kontaktlos|bezkontakt|zahlung erfolgt|"
    r"kundenbeleg|k-u-n-d-e-n|a0{5,}\d+)"
    r"|\b(?:t-?id|tid|mid|ta-?nr|vu-?n(?:r|ummer)|trace|aid|emv|arqc|author|auth|tse)(?![a-z])"
    r"|\b(?:pan|fik|bkp|pkp|okp)\s*:")
# Platba, součet a daň. Platí až od první částky: „hotovost" umí stát i v záhlaví dokladu.
_PAYMENT_RE = re.compile(
    r"\b(?:platebni|platobn|hotovost|rekapitul|zaklad dane|dph\s*%|zu zahlen|gesamt|kreditkarte|kartenzahlung|"
    r"girocard|bezahlung|ruckgeld|mwst|mastercard|karta platnicza|do zaplaty|sprzedaz opodatk)"
    r"|\b(?:platba|hotove|kartou|vraceno|celkem|celkom|spolu|summe|gegeben|geg|steuer|betrag|gotowka|reszta|ptu|"
    r"maestro|visa|subtotal|total|cash|change|tva|especes|contanti|efectivo)(?![a-z])")


def without_payment_footer(body: list[str]) -> list[str]:
    """Blok položek bez patičky, když se nenašel součet, který by ho ukončil.

    Údaje o platbě kartou nesmí na server ani jako „nerozpoznaný řádek" (docs/soukromi.md).
    Radši se ztratí konec položek účtenky, která stejně neprojde kontrolou součtu.
    """
    amount_seen = False
    for index, line in enumerate(body):
        plain = fold(line)
        amount_seen = amount_seen or bool(AMOUNT_RE.search(line))
        if _TERMINAL_RE.search(plain) or (amount_seen and _PAYMENT_RE.search(plain)):
            return body[:index]
    return body


def clean_lines(text: str) -> list[str]:
    """Syrový OCR text na očištěné řádky bez prázdných a bez oddělovačů."""
    return [c for line in text.splitlines() if (c := clean_line(line)) and not is_noise(c)]
