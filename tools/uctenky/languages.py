"""Jazyk účtenky — podle něj se volí zadání modelů, slovník a povolená diakritika.

Jazyk určuje stát obchodu (locale_detect.py). Když stát chybí nebo má víc úředních jazyků,
rozhodnou slova, která pokladna tiskne kolem položek. Nejde-li jazyk poznat, je to None: názvy
zůstanou z pravidel a model se na ně neptá — diakritika hádaného jazyka by je kazila. Výjimka je
účtenka, kterou i zbytek workeru bere jako českou (parse._locale).

Nový jazyk = řádek v LANGUAGES (a v COUNTRY_LANGUAGE), slovník `slovnik/<kód>/` je volitelný.
"""

from __future__ import annotations

import re
from dataclasses import dataclass

from normalize import fold


@dataclass(frozen=True)
class Language:
    code: str
    # Tvary do českého zadání modelu: „z NĚMECKÝCH účtenek", „NĚMECKOU diakritiku".
    adjective: str
    diacritics: str
    # Písmena, která smí model doplnit; jiná kontrola zamítne (ai_pretty.accept). Prázdné = žádná.
    letters: str
    # Příklady do zadání: doplněná diakritika a rozepsaná zkratka.
    accent_example: str = ""
    abbreviation_example: str = ""
    # Němčina píše velkým všechna podstatná jména.
    nouns_capitalized: bool = False
    # Náhradní přepis, který tiskne pokladna bez národních znaků („KAESE", „WEISSBROT").
    digraphs: tuple[tuple[str, str], ...] = ()
    decimal_point: bool = False


LANGUAGES = {language.code: language for language in (
    Language("cs", "českých", "českou", "áčďéěíňóřšťúůýž", "ARASIDOVA -> arašídová", "SELS. -> Selské"),
    Language("sk", "slovenských", "slovenskou", "áäčďéíĺľňóôŕšťúýž", "ZEMIAKOVE -> zemiakové",
             "POLOTUC. -> polotučné"),
    Language("pl", "polských", "polskou", "ąćęłńóśźż", "ZOLTY -> żółty", "WEDZ. -> wędzony"),
    Language("de", "německých", "německou", "äöüß", "KASE -> Käse", "GEM. -> Gemüse", nouns_capitalized=True,
             digraphs=(("ae", "ä"), ("oe", "ö"), ("ue", "ü"), ("ss", "ß"))),
    Language("en", "anglických", "anglickou", "", "", "CHOC. -> chocolate", decimal_point=True),
    Language("fr", "francouzských", "francouzskou", "àâæçéèêëîïôœùûüÿ"),
    Language("es", "španělských", "španělskou", "áéíñóúü"),
    Language("it", "italských", "italskou", "àèéìíòóùú"),
    Language("pt", "portugalských", "portugalskou", "áâãàçéêíóôõú"),
    Language("nl", "nizozemských", "nizozemskou", "éèëïöü"),
    Language("hr", "chorvatských", "chorvatskou", "čćđšž"),
    Language("sl", "slovinských", "slovinskou", "čšž"),
    Language("hu", "maďarských", "maďarskou", "áéíóöőúüű"),
    Language("ro", "rumunských", "rumunskou", "ăâîșțşţ"),
    Language("da", "dánských", "dánskou", "æøå"),
    Language("sv", "švédských", "švédskou", "åäö"),
    Language("fi", "finských", "finskou", "äöå"),
    Language("et", "estonských", "estonskou", "äõöüšž"),
    Language("lv", "lotyšských", "lotyšskou", "āčēģīķļņšūž"),
    Language("lt", "litevských", "litevskou", "ąčęėįšųūž"),
)}

# Státy s jediným jazykem účtenek. Švýcarsko, Belgie a Lucembursko mají víc jazyků — rozhodnou
# slova na účtence; Bulharsko, Řecko, Kypr, Srbsko a Malta čekají na skutečnou účtenku.
COUNTRY_LANGUAGE = {
    "CZ": "cs", "SK": "sk", "PL": "pl", "DE": "de", "AT": "de", "GB": "en", "IE": "en", "FR": "fr", "ES": "es",
    "IT": "it", "PT": "pt", "NL": "nl", "HR": "hr", "SI": "sl", "HU": "hu", "RO": "ro", "DK": "da", "SE": "sv",
    "FI": "fi", "EE": "et", "LV": "lv", "LT": "lt",
}

# Slova pokladny (ne názvy zboží — „Leibniz" je i na české účtence), bez diakritiky.
_WORDS = {
    "cs": r"celkem|uctenka|dekujeme|provozovna|pokladna|pokladni|hotovost|hotove|platba|zakaznik|cena|zbozi|dph|"
          r"k uhrade|k zaplaceni|nakup",
    "sk": r"celkom|spolu|dakujeme|prevadzka|prevadzkaren|pokladnica|pokladnicny|hotovost|platba|zakaznik|cena|"
          r"tovar|dph|k uhrade|na zaplatenie|nakup",
    "pl": r"paragon|fiskalny|razem|suma|sprzedaz|gotowka|karta platnicza|reszta|dziekujemy|ptu|kasjer|sklep",
    "de": r"summe|mwst|netto|brutto|bar|gegeben|ruckgeld|kasse|bon|kartenzahlung|zu zahlen|vielen dank|steuer|"
          r"filiale|datum|uhrzeit",
    "en": r"total|subtotal|cash|change|card|thank you|receipt|vat|store|balance due|served by|items",
    "fr": r"total|tva|ticket|especes|carte|merci|caisse|montant|magasin|a payer|rendu",
    "it": r"totale|contanti|scontrino|documento commerciale|resto|grazie|iva|pagamento|importo|cassa",
    "es": r"total|efectivo|gracias|iva|tarjeta|factura simplificada|cambio|importe|caja|tienda",
    "nl": r"totaal|btw|kassa|bedankt|pinnen|betaald|contant|wisselgeld|bonnr|filiaal",
}
_WORD_RES = {code: re.compile(rf"(?<![a-z])(?:{words})(?![a-z])") for code, words in _WORDS.items()}
_MIN_WORDS = 2
# Mezi čím se u vícejazyčného státu vybírá.
_MULTILINGUAL = {"CH": {"de", "fr", "it"}, "BE": {"nl", "fr", "de"}, "LU": {"fr", "de"}}


def get(code: str | None) -> Language | None:
    return LANGUAGES.get(code or "")


def for_country(country: str | None) -> str | None:
    return COUNTRY_LANGUAGE.get(country or "")


def detect(lines: list[str], country: str | None) -> str | None:
    """Kód jazyka účtenky; `country` je jen DOLOŽENÝ stát (předpoklad české účtenky se neposílá).

    Ze slov rozhodne jazyk s nejvíc různými nálezy; shoda dvou jazyků nebo jediné slovo nestačí.
    """
    known = for_country(country)
    if known:
        return known
    candidates = _MULTILINGUAL.get(country, set()) if country else set(_WORDS)
    counts = _word_counts(lines, candidates)
    if not counts or counts[0][0] < _MIN_WORDS or (len(counts) > 1 and counts[0][0] == counts[1][0]):
        return None
    return counts[0][1]


def may_be_czech(lines: list[str]) -> bool:
    """Žádný jiný jazyk nemá na účtence víc slov než čeština (typicky useknutá česká účtenka)."""
    counts = _word_counts(lines, set(_WORDS))
    return dict((code, count) for count, code in counts)["cs"] == counts[0][0]


def _word_counts(lines: list[str], candidates: set[str]) -> list[tuple[int, str]]:
    text = "\n".join(fold(line) for line in lines)
    return sorted(((len(set(_WORD_RES[code].findall(text))), code) for code in candidates), reverse=True)
