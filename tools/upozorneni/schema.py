"""Schéma výstupu modelu (zadání, „Fáze 3") a jeho validace v kódu.

Nevalidní záznam se zahodí a zaloguje — nic se nedomýšlí. DeepSeek přes Anthropic API
structured outputs neumí, proto se validuje tady, ne spoléháním na model.
"""

from __future__ import annotations

import jsonschema

TYPES = ["vada", "vitez_testu", "pozitivni_hodnoceni"]
MAX_TITLE = 120
MAX_SUMMARY = 300


# Jeden výrobek z položky zdroje — vlastní EAN a šarže. Úřad v jednom článku občas stahuje víc
# různých výrobků s různými šaržemi; společný název a šarže pro všechny kódy by u každého EAN
# zveřejnily cizí rozsah stažení.
PRODUCT = {
    "type": "object",
    "properties": {
        "nazev": {"type": "string"},
        "znacka": {"type": "string"},
        "model": {"type": "string"},
        "sarze": {"type": "string"},
        "ean": {"type": "array", "items": {"type": "string", "pattern": "^[0-9 -]{8,20}$"}},
    },
}


def item_schema(languages: list[str]) -> dict:
    texts = {
        "type": "object",
        "properties": {lang: {"type": "string", "minLength": 1} for lang in languages},
        "required": list(languages),
    }
    return {
        "type": "object",
        "properties": {
            "id": {"type": "string"},
            "relevantni": {"type": "boolean"},
            "typ": {"type": "string", "enum": TYPES + [""]},
            "stazeni_z_trhu": {"type": "boolean"},
            "vazne_riziko": {"type": "boolean"},
            "nazev": {"type": "string"},
            "znacka": {"type": "string"},
            "model": {"type": "string"},
            "sarze": {"type": "string"},
            "ean": {"type": "array", "items": {"type": "string", "pattern": "^[0-9 -]{8,20}$"}},
            "vyrobky": {"type": "array", "items": PRODUCT},
            "kategorie": {"type": "string"},
            "zeme_zdroje": {"type": "string"},
            "jazyk_zdroje": {"type": "string"},
            "titulek": texts,
            "kratke_shrnuti": texts,
            "url_zdroje": {"type": "string"},
            "datum": {"type": "string"},
            "jistota": {"type": "number", "minimum": 0, "maximum": 1},
        },
        "required": ["id", "relevantni", "typ", "nazev", "znacka", "model", "ean", "zeme_zdroje", "jazyk_zdroje",
                     "titulek", "kratke_shrnuti", "url_zdroje", "datum", "jistota"],
    }


# Pole, která model u nevyplněné hodnoty občas vynechá místo prázdné hodnoty. Prázdná hodnota
# znamená „zdroj neuvádí" — nic se tím nedomýšlí (EAN zůstane prázdný, ne odhadnutý).
OPTIONAL_DEFAULTS = {"ean": [], "vyrobky": [], "znacka": "", "model": "", "sarze": "", "kategorie": "", "datum": "",
                     "stazeni_z_trhu": False, "vazne_riziko": False,
                     # Chybějící jistota = nejnižší, ne odhad; o zveřejnění stejně rozhoduje shoda EAN
                     # (úřední zdroj) nebo moderátor (testy), ne jistota modelu.
                     "jistota": 0.0}


def _join_lots(record: dict) -> None:
    if isinstance(record.get("sarze"), list):
        record["sarze"] = ", ".join(str(lot).strip() for lot in record["sarze"] if str(lot).strip())


def validate_item(record: dict, languages: list[str]) -> str | None:
    """Vrátí popis chyby, nebo None. Irelevantní záznam stačí s `id` a `relevantni`.
    Chybějící volitelná pole doplní prázdnou hodnotou (OPTIONAL_DEFAULTS)."""
    if not isinstance(record, dict):
        return "záznam není objekt"
    for key, default in OPTIONAL_DEFAULTS.items():
        if record.get(key) is None:
            record[key] = list(default) if isinstance(default, list) else default
    # Více šarží model občas vrátí jako seznam — je to pořád jen text ze zdroje, nic domyšleného.
    _join_lots(record)
    for product in record.get("vyrobky") if isinstance(record.get("vyrobky"), list) else []:
        if isinstance(product, dict):
            for key in ("nazev", "znacka", "model", "sarze"):
                if product.get(key) is None:
                    product[key] = ""
            if product.get("ean") is None:
                product["ean"] = []
            _join_lots(product)
    if record.get("relevantni") is False:
        return None if isinstance(record.get("id"), str) else "chybí id"
    try:
        jsonschema.validate(record, item_schema(languages))
    except jsonschema.ValidationError as error:
        return f"{'/'.join(str(p) for p in error.absolute_path) or 'záznam'}: {error.message[:200]}"
    if not record["typ"]:
        return "typ je prázdný u relevantní položky"
    for lang in languages:
        if len(record["titulek"][lang]) > MAX_TITLE:
            return f"titulek/{lang} delší než {MAX_TITLE}"
        if len(record["kratke_shrnuti"][lang]) > MAX_SUMMARY:
            return f"kratke_shrnuti/{lang} delší než {MAX_SUMMARY}"
    return None
