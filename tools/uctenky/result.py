"""Dokument z parse.py -> výsledek pro server (WorkerReceiptResult na backendu).

Slevy se připojí k položce, které se týkají (discountAmount), klubová sleva se pozná podle
textu řádku. Nic dalšího se neodhaduje — co parser nepoznal, jde k uživateli jako řádek
bez ceny, ne jako výmysl.
"""

from __future__ import annotations

import re
from dataclasses import replace
from decimal import Decimal

import ai_classify
import ai_pretty
import lines as lines_mod
import pretty

_BASIS_TO_UNIT = {lines_mod.PER_KG: "KG", lines_mod.PER_L: "L", lines_mod.PACKAGE: "PCS"}
# „CC" na začátku řádku slevy je Tesco Clubcard (profiles/tesco.py).
_CLUB_RE = re.compile(r"klub|club|karta|card|lidl\s*plus|moje\s*billa|xtra|albert\s*plus|penny\s*karta|^cc\b",
                      re.IGNORECASE)


def status_of(document: dict) -> str:
    """PROCESSED / NOT_A_RECEIPT (žádná částka) / UNREADABLE (částky, ale žádná položka)."""
    if not document["hasAmounts"]:
        return "NOT_A_RECEIPT"
    if not any(line["kind"] == lines_mod.ITEM for line in document["lines"]):
        return "UNREADABLE"
    return "PROCESSED"


def chain_of(document: dict) -> str:
    """Klíč řetězce pro slovník čitelných názvů — slug z hlavičky, jinak název profilu."""
    return document["merchant"].get("chainSlug") or document["profile"]


def to_payload(document: dict, raw_text: str | None, model: str,
               dictionary: pretty.Dictionary | pretty.Dictionaries | None = None, prettifier=None, log=print,
               classifier=None, categories: list[dict] | None = None, known=None) -> dict:
    """`known(hlavička s řádky) -> {index}` vrací řádky, které katalog už zná (worker.py)."""
    status = status_of(document)
    # Které modely za výsledkem stojí. OCR model má na serveru vlastní sloupec
    # (ai.receipt_job.model), textové modely by jinak nebyly zapsané nikde — a bez nich nejde
    # z provozních dat poznat, jestli jejich výměna pomohla (ops/sql/receipt-quality.sql).
    # Jdou do `extraction`, což je volný JSON: žádná migrace ani změna kontraktu workeru.
    models = {
        "ocr": model,
        "pretty": getattr(prettifier, "model", None),
        "classify": getattr(classifier, "model", None),
    }
    payload = {
        "status": status,
        "model": model,
        "rawText": raw_text,
        "extraction": {**document, "models": {key: value for key, value in models.items() if value}},
        "lines": [],
    }
    if status != "PROCESSED":
        return payload

    merchant = document["merchant"]
    # Tvar "[ulice, ]PSČ Město" (bez vytištěného PSČ "ulice, Město") zpátky rozkládají klienti při předvyplnění nového obchodu
    # (mobile ui/receipt/ReceiptStorePrefill.kt, frontend features/receipts/receipt-store-prefill.ts)
    # a server při návrhu obchodu (ReceiptMatchingService.splitAddress)
    # — změna formátu musí jít ruku v ruce s nimi.
    address = ", ".join(part for part in (
        merchant.get("street"),
        " ".join(p for p in (merchant.get("postalCode"), merchant.get("city")) if p),
    ) if part)
    payload.update({
        "storeName": merchant.get("rawName"),
        "storeAddress": address or None,
        "storeIco": merchant.get("ico"),
        "storeHeadquartersPostalCode": merchant.get("headquartersPostalCode"),
        "purchasedAt": document["purchasedAt"],
        "totalAmount": document["printedTotal"],
        "currency": document["currency"],
        "currencyPrinted": document["locale"]["currencyPrinted"],
        "storeCountry": document["locale"]["country"],
    })

    by_no: dict[int, dict] = {}
    for line in document["lines"]:
        if line["kind"] == lines_mod.DISCOUNT:
            target = by_no.get(line.get("appliesToLineNo"))
            if target is None:
                continue
            discount = abs(Decimal(line["lineTotal"]))
            target["discountAmount"] = f"{Decimal(target.get('discountAmount') or 0) + discount:.2f}"
            if _CLUB_RE.search(line.get("rawLabel") or ""):
                target["priceKind"] = "CLUB_CARD"
            continue
        label = (line.get("rawLabel") or "").strip()
        if not label:
            continue
        out = {
            "label": label,
            # EAN z účtenky — server podle něj spáruje zboží (ReceiptMatchingService.byCode).
            "internalCode": line.get("code"),
            "quantity": line.get("quantity"),
            "quantityUnit": _BASIS_TO_UNIT.get(line.get("quantityBasis"), "PCS"),
            "unitPrice": line.get("unitPrice"),
            "lineTotal": line.get("lineTotal"),
            "discountAmount": None,
            "priceKind": "REGULAR",
        }
        by_no[line["lineNo"]] = out
        payload["lines"].append(out)
    language = document["locale"].get("language")
    if dictionary is not None:
        dictionary = dictionary.for_language(language)
    _add_display_names(payload["lines"], chain_of(document), dictionary, prettifier, language, log,
                       known and (lambda: known(_known_request(payload))))
    # Až po čitelných názvech — model zatřiďuje „Mléko polotučné", ne „MLEKO POL.".
    ai_classify.classify(payload["lines"], categories or [], classifier, log, dictionary, chain_of(document),
                         language)
    return payload


def _known_request(payload: dict) -> dict:
    """Hlavička určuje obchod, a tím i to, čí naučená označení platí."""
    header = ("storeName", "storeAddress", "storeIco", "storeCountry", "currency", "currencyPrinted",
              "storeHeadquartersPostalCode")
    return {**{key: payload.get(key) for key in header},
            "lines": [{"label": line["label"], "internalCode": line["internalCode"]} for line in payload["lines"]]}


def _add_display_names(out_lines: list[dict], chain: str, dictionary: pretty.Dictionary | None,
                       prettifier, language: str | None, log, known=None) -> None:
    """Čitelný název a vodítko gramáže ke každému řádku (pretty.py, ai_pretty.py).

    Jen návrh pro oči a hledání — `label` (syrový tisk) zůstává beze změny, podle něj se na
    serveru učí mapování na zboží. Řádku, který katalog už zná (`known`), dá název spárované
    zboží na serveru — model ho nevymýšlí znovu, zůstane jen záložní název z pravidel.
    """
    if dictionary is None:
        return
    items = [pretty.pretty_label(line["label"], chain, dictionary) for line in out_lines]
    if known and prettifier is not None and any(item.unresolved for item in items):
        found = known()
        items = [replace(item, unresolved=()) if index in found else item for index, item in enumerate(items)]
    items = ai_pretty.polish(items, prettifier, language, log)
    for line, item in zip(out_lines, items):
        line["labelDisplay"] = item.text
        line["labelDisplaySource"] = item.source
        line["netContentValue"] = item.net_content[0] if item.net_content else None
        line["netContentUom"] = item.net_content[1] if item.net_content else None
