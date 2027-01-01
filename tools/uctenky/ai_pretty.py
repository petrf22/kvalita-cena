"""Dočištění čitelného názvu lokálním modelem — JEN kosmetika pod deterministickou kontrolou.

Model dostane názvy, které pravidla a slovník (pretty.py) nedořešily, a smí v nich doplnit
diakritiku, opravit velikost písmen a rozepsat zkratku s tečkou. Nic víc: dřívější pokus
nechat model „učesat" celou účtenku tiše zahodil řádek s množstvím a přejmenoval zboží
(normalize.py). Proto každý výstup projde `merge` — stejný počet slov, čísla a jednotky
beze změny (jinak se zahodí celý), každé slovo bez diakritiky shodné s původním, nebo
rozepsaná zkratka. Slovo, které neprojde, se nahradí verzí z pravidel, ostatní platí.

Výsledek je jen návrh pro oči a hledání (`receipt_line.label_display`), nikdy nemění
syrové označení, podle kterého se učí mapování na zboží (docs/ai.md, „AI nikdy nerozhoduje").
"""

from __future__ import annotations

import json
import re
import unicodedata
import urllib.error
import urllib.request
from dataclasses import replace

import ai_classify
import languages
import pretty

# Stejný model jako návrh kategorie (Qwen2.5 14B Instruct, Apache-2.0): obě volání jdou
# v jedné fázi dávky za sebou, takže zůstane nahraný ve VRAM a nestřídá se s menším 7B.
# Kosmetiku hlídá `merge`, větší model tu nic nerozhoduje (docs/ai.md, „Hardware a volba modelu").
DEFAULT_MODEL = ai_classify.DEFAULT_MODEL

_PROMPT = (
    "Jsi korektor názvů zboží z %(adjective)s pokladních účtenek. Dostaneš JSON objekt "
    "{id: název}. Vrať JSON objekt se STEJNÝMI klíči a opraveným názvem. Smíš jen: %(accents)s"
    "opravit velikost písmen (%(case)s) a rozepsat zkratku končící tečkou na celé "
    "slovo%(abbreviation)s, ale jen když si jsi jistý — jinak ji nech, jak je. Nesmíš přidat "
    "ani ubrat slovo, změnit pořadí slov, přeložit slovo ani změnit číslo nebo jednotku "
    "(43g, %(numbers)s zůstávají přesně). Odpověz jen JSON objektem."
)


def system_prompt(language: languages.Language) -> str:
    """Zadání podle jazyka účtenky — diakritika, příklady i velká písmena toho jazyka."""
    accents = ""
    if language.letters:
        example = f" ({language.accent_example})" if language.accent_example else ""
        accents = f"doplnit chybějící {language.diacritics} diakritiku{example}, "
    return _PROMPT % {
        "adjective": language.adjective,
        "accents": accents,
        "case": "první slovo, značky a podstatná jména velkým, ostatní malými" if language.nouns_capitalized
        else "první slovo velkým, značky jako Olma velkým, ostatní malými",
        "abbreviation": f" ({language.abbreviation_example})" if language.abbreviation_example else "",
        "numbers": "0.5l, 3.9%" if language.decimal_point else "0,5l, 3,9%",
    }

_NUMBER_TOKEN_RE = re.compile(r"\d")


def _fold(token: str) -> str:
    return pretty.unaccent(token).lower()


def _same_letters(mine: str, other: str, language: languages.Language) -> bool:
    """Písmena sedí, model smí jen PŘIDAT diakritiku písmenu, které ji nemá.

    Diakritiku, kterou pokladna vytiskla, model odebrat ani změnit nesmí — „ÖLZ" (značka)
    by jinak skončil jako „Olz". Porovnává se bez ohledu na velikost písmen. Přidat jde jen
    písmeno z abecedy jazyka účtenky: slovenskému názvu české „ě" ani „ř" nepatří.
    """
    mine = unicodedata.normalize("NFC", mine.lower())
    other = unicodedata.normalize("NFC", other.lower())
    digraphs = dict(language.digraphs)
    position = 0
    for theirs in other:
        ours = mine[position:position + 1]
        if ours == theirs:
            position += 1
        elif theirs not in language.letters:
            return False
        elif digraphs.get(mine[position:position + 2]) == theirs:
            position += 2
        elif ours.isascii() and ours and _fold(theirs) == ours:
            position += 1
        else:
            return False
    return position == len(mine)


def _only_letters_of(text: str, language: languages.Language) -> bool:
    """Dopsaný konec zkratky smí nést jen písmena jazyka účtenky."""
    return all(char.isascii() or char in language.letters for char in unicodedata.normalize("NFC", text.lower()))


def _word_ok(mine: str, other: str, language: languages.Language) -> bool:
    """Slovo se liší jen velikostí písmen a doplněnou diakritikou, nebo je rozepsaná zkratka."""
    if _same_letters(mine, other, language):
        return True
    if not (mine.endswith(".") and len(mine) > 2 and not other.endswith(".") and other.isalpha()):
        return False
    stem = mine[:-1]
    return len(other) > len(stem) and _same_letters(stem, other[:len(stem)], language) \
        and _only_letters_of(other[len(stem):], language)


def _is_unit(word: str) -> bool:
    """Samostatně stojící jednotka („cm", „ks)") — pravidla lepí k číslu jen gramáž."""
    return re.sub(r"[^\w%]", "", word).upper() in pretty._UNITS


def merge(rules_text: str, ai_text: str, language: languages.Language) -> tuple[str, list[str]]:
    """Název složený po slovech a důvody zamítnutí (do logu workeru).

    Slovo, které model změnil („filet" → „filé"), zůstane z pravidel a ostatní se přijmou.
    Jiný počet slov, změněné číslo nebo jednotka za ním zahodí celý výstup — takovému názvu
    od modelu se nedá věřit ani ve zbytku.
    """
    if not isinstance(ai_text, str) or not ai_text.strip():
        return rules_text, ["prázdný výstup"]
    ours = rules_text.split()
    theirs = ai_text.split()
    if len(ours) != len(theirs):
        return rules_text, [f"jiný počet slov ({len(ours)} → {len(theirs)})"]
    words: list[str] = []
    reasons: list[str] = []
    after_number = False
    for mine, other in zip(ours, theirs):
        if _NUMBER_TOKEN_RE.search(mine) or _NUMBER_TOKEN_RE.search(other):
            # Čísla a jednotky musí sedět přesně (velikost písmen jednotky taky — „1L" vs „1l"
            # je u nás vždycky malými).
            if mine != other:
                return rules_text, [f"změněné číslo „{mine}“ → „{other}“"]
            words.append(mine)
            after_number = True
            continue
        # Bez ohledu na velikost písmen: „10 M" u vajec je velikost, ne metry.
        if after_number and mine.lower() != other.lower() and (_is_unit(mine) or _is_unit(other)):
            return rules_text, [f"změněná jednotka „{mine}“ → „{other}“"]
        after_number = False
        if _word_ok(mine, other, language):
            words.append(other)
        else:
            words.append(mine)
            reasons.append(f"změněné slovo „{mine}“ → „{other}“")
    return " ".join(words), reasons


def accept(rules_text: str, ai_text: str, language: languages.Language) -> str | None:
    """None = celý výstup modelu je v pořádku; jinak první důvod zamítnutí."""
    reasons = merge(rules_text, ai_text, language)[1]
    return reasons[0] if reasons else None


class OllamaPrettifier:
    def __init__(self, host: str, model: str = DEFAULT_MODEL, timeout: int = 300) -> None:
        self.host = host.rstrip("/")
        self.model = model
        self.timeout = timeout

    def complete(self, names: dict[str, str], language: languages.Language) -> dict[str, str]:
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": system_prompt(language)},
                {"role": "user", "content": json.dumps(names, ensure_ascii=False)},
            ],
            "format": "json",
            "stream": False,
            "options": {"temperature": 0, "seed": 0, "num_ctx": ai_classify.NUM_CTX},
            "keep_alive": "5m",
        }
        request = urllib.request.Request(
            f"{self.host}/api/chat",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        with urllib.request.urlopen(request, timeout=self.timeout) as response:
            content = json.loads(response.read().decode("utf-8"))["message"]["content"]
        parsed = json.loads(content)
        if not isinstance(parsed, dict):
            raise ValueError("model nevrátil JSON objekt")
        return {str(key): value for key, value in parsed.items()}


def polish(items: list[pretty.Pretty], prettifier, language: str | None, log=print) -> list[pretty.Pretty]:
    """Pošle modelu jen nedořešené názvy (jedna dávka na účtenku) a přijme, co projde kontrolou.

    Výpadek modelu není chyba účtenky — názvy zůstanou z pravidel (docs/ai.md, degradace).
    Bez známého jazyka se model neptá — doplnil by diakritiku jazyka, který si vymyslel.
    """
    known = languages.get(language)
    if prettifier is None or known is None:
        return items
    pending = {str(index): item.text for index, item in enumerate(items)
               if item.source == pretty.SOURCE_RULES and item.unresolved}
    if not pending:
        return items
    try:
        answers = prettifier.complete(pending, known)
    except (urllib.error.URLError, OSError, ValueError, KeyError, json.JSONDecodeError) as error:
        log(f"     ~ čitelné názvy: model nedostupný ({error}), zůstávají názvy z pravidel")
        return items
    result = list(items)
    for key, rules_text in pending.items():
        answer = answers.get(key)
        if answer is None or answer == rules_text:
            continue
        merged, reasons = merge(rules_text, answer, known)
        text = pretty._capitalize(merged)
        if reasons:
            # I zamítnutý výstup se vypíše — podle něj jde rovnou doplnit slovnik/*.tsv.
            verdict = "model zamítnut" if text == rules_text else f"model přijat zčásti („{text}“)"
            log(f"     ~ čitelný název „{rules_text}“: {verdict} — {', '.join(reasons)}: „{answer}“")
        if text == rules_text:
            continue
        index = int(key)
        result[index] = replace(items[index], text=text, source=pretty.SOURCE_AI)
    return result
