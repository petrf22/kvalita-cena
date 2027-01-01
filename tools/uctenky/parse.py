"""Normalizace OCR textu účtenky na strukturovaný dokument (krok 6).

Čistě deterministická — žádný jazykový model (proč, viz normalize.py). Vstupem je text
jedné nebo víc částí účtenky (dlouhá účtenka se fotí po kusech s překryvem), výstupem
dokument, ze kterého worker složí výsledek pro server.
"""

from __future__ import annotations

from dataclasses import replace
from decimal import Decimal
from difflib import SequenceMatcher

import languages
import lines as lines_mod
import locale_detect
import normalize
import profiles
from profiles import generic
from profiles.base import Footer

# Tolerance kontrolního součtu. Na reálných účtenkách sedí na haléř; nenulová je jen
# proto, aby jeden zaokrouhlovací řádek neshodil celý import.
TOTAL_TOLERANCE = Decimal("0.02")
# Kolik řádků se smí opakovat na hranici dvou částí (překryv ~40 % snímku).
MAX_OVERLAP = 40
# Podobnost dvou čtení téhož řádku v překryvu (difflib ratio), viz _same_line.
LINE_SIMILARITY = 0.8
# Kolik řádků překryvu se musí shodovat celé, když je řádek na okraji snímku useknutý.
MIN_CUT_OVERLAP = 2


def merge_segments(texts: list[str]) -> list[str]:
    """Očištěné řádky všech částí za sebou, bez řádků zopakovaných v překryvu.

    Mobil ukládá díl účtenky, až když se posune o ~60 % výšky, takže konec jednoho dílu
    je začátek dalšího. Bez odstranění překryvu by se položky na hranici započítaly
    dvakrát a kontrolní součet by nesedl.
    """
    merged: list[str] = []
    for text in texts:
        current = normalize.clean_lines(text)
        overlap, replace_last = _overlap(merged, current)
        if replace_last:
            # Spodní okraj předchozího dílu řádek usekl, nový díl ho má celý.
            merged.pop()
            overlap -= 1
        merged.extend(current[overlap:])
    return merged


def _overlap(merged: list[str], current: list[str]) -> tuple[int, bool]:
    """Kolik řádků ze začátku `current` už je v `merged` a zda nahradit poslední řádek `merged`.

    Okraj snímku umí řádek na hranici useknout („SLEVA -35,00" se v dalším dílu přečte jen
    jako „SLEVA") a přesná shoda celého okna by pak překryv nenašla vůbec — položky na hranici
    by se započítaly dvakrát (ověřeno na Bille). Useknutý proto smí být jen řádek na samém
    okraji: první řádek nového dílu (horní okraj snímku) nebo poslední řádek předchozího
    (spodní okraj). Zbytek okna se musí shodovat jako dřív a takových řádků musí být aspoň
    MIN_CUT_OVERLAP, ať se useknutý řádek nespáruje s náhodnou shodou jednoho řádku.
    """
    for size in range(min(len(merged), len(current), MAX_OVERLAP), 0, -1):
        pairs = list(zip(merged[-size:], current[:size]))
        same = [_same_line(a, b) for a, b in pairs]
        if all(same):
            return size, False
        if sum(same) < MIN_CUT_OVERLAP:
            continue
        first_cut = not same[0] and _cut_line(pairs[0][1], pairs[0][0])
        last_cut = not same[-1] and _cut_line(pairs[-1][0], pairs[-1][1])
        inner_same = all(same[1:-1])
        if inner_same and (same[0] or first_cut) and (same[-1] or last_cut):
            return size, last_cut
    return 0, False


def _same_line(a: str, b: str) -> bool:
    """Tentýž řádek přečtený OCR podruhé — v překryvu se čte z jiného snímku a liší se v pár
    znacích („ŘÍCANY" × „R1CANY"). Přesná shoda by překryv nenašla a položky na hranici by se
    započítaly dvakrát (ověřeno na Bille: 1526,70 místo 779,30). Částky ale musí sedět přesně
    — dva různé řádky se stejným názvem a jinou cenou spojit nesmí."""
    if a == b:
        return True
    if normalize.AMOUNT_RE.findall(a) != normalize.AMOUNT_RE.findall(b):
        return False
    return SequenceMatcher(None, a, b).ratio() >= LINE_SIMILARITY


def _cut_line(fragment: str, full: str) -> bool:
    """`fragment` je řádek `full` useknutý okrajem snímku — chybí mu část částek, nic víc.

    Částky, které ve fragmentu zůstaly, musí v plném řádku být (jiná cena = jiný řádek, stejně
    jako u _same_line) a aspoň jedna musí chybět, jinak by to byl obyčejný nesedící řádek.
    Text bez částek se porovná stejně tolerantně jako dva čtení téhož řádku.
    """
    fragment_amounts = normalize.AMOUNT_RE.findall(fragment)
    full_amounts = normalize.AMOUNT_RE.findall(full)
    remaining = list(full_amounts)
    for amount in fragment_amounts:
        if amount not in remaining:
            return False
        remaining.remove(amount)
    if not remaining:
        return False
    fragment_text = normalize.AMOUNT_RE.sub("", fragment).strip()
    full_text = normalize.AMOUNT_RE.sub("", full).strip()
    if not fragment_text:
        return False
    return SequenceMatcher(None, fragment_text, full_text).ratio() >= LINE_SIMILARITY


def _profile_for(raw_lines: list[str], profile_name: str | None,
                 locale: locale_detect.ReceiptLocale | None = None,
                 language: str | None = None):
    if profile_name:
        profile = profiles.by_name(profile_name)
    else:
        locale = locale or locale_detect.detect(["\n".join(raw_lines)])
        profile = profiles.detect(raw_lines, _profile_country(locale, language or languages.detect(raw_lines, locale.country)))
    if profile is None:
        raise ValueError("neznámý profil: " + str(profile_name))
    return profile


_LANGUAGE_PROFILE = {"de": "DE"}


def _profile_country(locale: locale_detect.ReceiptLocale, language: str | None) -> str:
    """Země, jejíž profily účtenku čtou. Stát neznámý nebo bez profilu zastoupí jazyk účtenky
    (německy tiskne i Švýcarsko), jinak česká; v eurech česká být nemůže."""
    if locale.country and profiles.has_country(locale.country):
        return locale.country
    by_language = _LANGUAGE_PROFILE.get(language or "")
    if by_language and (locale.country or locale.currency != "CZK" or not locale.currency_printed):
        return by_language
    if locale.country:
        return locale.country
    return "SK" if locale.currency == "EUR" else locale_detect.DEFAULT_COUNTRY


def _locale(texts: list[str], raw_lines: list[str],
            known: locale_detect.Known | None) -> tuple[locale_detect.ReceiptLocale, str | None]:
    """Stát s měnou a jazyk účtenky; `known` doplní, co z uloženého textu už poznat nejde."""
    locale = locale_detect.with_known(locale_detect.detect(texts), known)
    language = languages.detect(raw_lines, locale.country) or (known.language if known else None)
    if language is None and locale.country is None and locale.currency == "CZK" and languages.may_be_czech(raw_lines):
        # Bez jediného vodítka se účtenka čte českým profilem a v korunách; jazyk k tomu patří taky,
        # jinak by česká účtenka bez čitelného DIČ přišla o slovník i opravu názvů.
        language = "cs"
    return locale, language


def _split_body(profile, raw_lines: list[str]) -> tuple[list[str], Footer]:
    """Blok položek bez platby a patička; součet z bloku terminálu se za součet účtenky nebere.

    Když OCR skutečný součet vynechá, najde profil „Total 257,14" až u platby kartou. Řádky nad ním
    by pak prošly jako zboží i s TID a autorizačním kódem (docs/soukromi.md). Účtenka se proto přečte
    znovu jen po první řádek platby — táž hranice platí pro součet i pro položky. Společně pro
    všechny profily, ať na to nemusí myslet každý nový.
    """
    body, footer = profile.split_body(raw_lines)
    if footer.total_index is None:
        return normalize.without_payment_footer(body), footer
    purchased_at, boundary = footer.purchased_at, None
    while footer.total_index is not None:
        paid = normalize.payment_boundary(raw_lines[:footer.total_index], footer.printed_total)
        if paid is None:
            break
        boundary = paid
        body, footer = profile.split_body(raw_lines[:boundary])
    if boundary is None:
        return body, footer
    if purchased_at is None:
        # Datum mohlo stát mezi platbou a falešným součtem, kam profil pro patičku nesahá.
        purchased_at = next((found for line in raw_lines[boundary:] if (found := generic.parse_datetime(line))), None)
    if footer.total_index is None:
        body = normalize.without_summary(body)
    return body, replace(footer, purchased_at=purchased_at)


def server_text(texts: list[str] | str, profile_name: str | None = None,
                known: locale_detect.Known | None = None) -> str | None:
    """Syrový text pro server (rawText) — hlavička a položky po řádek s celkovou částkou.

    Patička (číslo karty, autorizační kód, věrnostní body) se zahazuje stejně jako
    v dokumentu; bez řádku s celkovou částkou se nedá oddělit, a tak se text neposílá
    vůbec. Řádky s maskovaným číslem karty vypadnou i nad patičkou a u prvního údaje
    platebního terminálu text končí, i kdyby se součet našel až pod ním.
    """
    texts = [texts] if isinstance(texts, str) else texts
    raw_lines = merge_segments(texts)
    locale, language = _locale(texts, raw_lines, known)
    _, footer = _split_body(_profile_for(raw_lines, profile_name, locale, language), raw_lines)
    if footer.total_index is None:
        return None
    kept = normalize.without_terminal(raw_lines[: footer.total_index + 1])
    return "\n".join(line for line in kept if not normalize.is_sensitive(line))


def build_document(texts: list[str] | str, profile_name: str | None = None,
                   known: locale_detect.Known | None = None) -> dict:
    """OCR text (jedna nebo víc částí) na dokument s řádky a kontrolou součtu."""
    texts = [texts] if isinstance(texts, str) else texts
    raw_lines = merge_segments(texts)
    locale, language = _locale(texts, raw_lines, known)
    profile = _profile_for(raw_lines, profile_name, locale, language)

    header = profile.read_header(raw_lines)
    body, footer = _split_body(profile, raw_lines)
    # Číslo karty ani terminálu (to umí stát i v hlavičce) nesmí na server jako řádek zboží (docs/soukromi.md).
    body = [line for line in body if not normalize.is_sensitive(line) and not normalize.is_terminal_id(line)]
    parsed = (profile.parse_items or lines_mod.parse_item_lines)(body)

    computed = sum((line.line_total for line in parsed.lines if line.line_total is not None), footer.rounding)
    warnings = list(parsed.warnings)
    if footer.printed_total is None:
        warnings.append("na účtence se nenašel řádek s celkovou částkou")
        matches = False
    else:
        matches = abs(computed - footer.printed_total) <= TOTAL_TOLERANCE
        if not matches:
            warnings.append(f"součet položek {computed} neodpovídá vytištěné částce {footer.printed_total}")
    if footer.purchased_at is None:
        warnings.append("na účtence se nenašlo datum nákupu")

    # Země bez vlastního profilu se čte cizími pravidly (popisky součtu, tvar řádků) — země
    # a měna jsou správně z tisku, ale rozbor je jen pokus a musí to být vidět.
    if locale.country and locale.country != profile.country:
        warnings.append(f"obchod je ze státu {locale.country}, profil {profile.name} čte účtenky "
                        f"ze státu {profile.country}")
    # Předpoklad profilu se nevydává za zemi účtenky, když mu měna odporuje (EUR bez DIČ).
    country = locale.country or (header.country if locale.currency == "CZK" else None)

    # Profily čtou čas v pásmu Prahy; vytištěná hodina platí v pásmu obchodu, takže se nepřepočítává,
    # jen dostane správné pásmo.
    purchased_at = footer.purchased_at and footer.purchased_at.replace(tzinfo=locale.timezone)

    merchant = {
        "rawName": header.raw_name,
        "chainSlug": header.chain_slug,
        "country": country,
        "street": header.street,
        "postalCode": header.postal_code,
        "city": header.city,
        "ico": header.ico or generic.find_ico(raw_lines),
        "headquartersPostalCode": header.headquarters_postal_code,
    }
    return {
        "profile": profile.name,
        "merchant": {key: value for key, value in merchant.items() if value is not None},
        "purchasedAt": purchased_at.isoformat() if purchased_at else None,
        "currency": locale.currency,
        # Jen doložené údaje: server podle nich vyřazuje obchody z jiné země a s jinou měnou.
        "locale": {"country": locale.country, "currencyPrinted": locale.currency_printed,
                   "language": language},
        "printedTotal": normalize.format_amount(footer.printed_total) if footer.printed_total else None,
        "computedTotal": normalize.format_amount(computed),
        "totalMatches": matches,
        "hasAmounts": any(normalize.AMOUNT_RE.search(line) for line in raw_lines),
        "lines": [_line_to_json(line) for line in parsed.lines],
        "warnings": warnings,
    }


def _line_to_json(line: lines_mod.ParsedLine) -> dict:
    payload = {
        "lineNo": line.line_no,
        "kind": line.kind,
        "rawLabel": line.raw_label,
        "quantity": None if line.quantity is None else f"{line.quantity:f}",
        "quantityBasis": line.quantity_basis,
        "unitPrice": None if line.unit_price is None else normalize.format_amount(line.unit_price),
        "lineTotal": None if line.line_total is None else normalize.format_amount(line.line_total),
        "vatCode": line.vat_code,
        "appliesToLineNo": line.applies_to_line_no,
        "note": line.note,
        "code": line.code,
    }
    return {key: value for key, value in payload.items() if value is not None}
