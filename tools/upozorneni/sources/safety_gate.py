"""EU Safety Gate (RAPEX) — týdenní reporty nepotravinových výrobků jako XML.

Ověřeno 2026-12-16: seznam reportů https://ec.europa.eu/safety-gate-alerts/api/download/weeklyReport/list/xml/en
(XML, kořen <Safety-Gate>, položky <weeklyReport> s <reference>, <publicationDate> DD/MM/YYYY a <URL>),
report = <Safety-Gate> s <notifications> pro každý alert (caseNumber, publicationDate DD-MM-YYYY,
reference = URL alertu, category, product, name, brand, type_numberOfModel, barcode, batchNumber,
riskType, level, danger, measures, notifyingCountry, description). Nový report vychází každý pátek.
Bez klíče. Licence: obsah Evropské komise CC BY 4.0 (commission.europa.eu/legal-notice) — appka
vždy odkazuje na alert a text je vlastní shrnutí.

Všechna fakta (značka, model, EAN, šarže, opatření) jsou strukturovaně, model je jen shrne
a přeloží. Kurzor = datum a číslo posledního zpracovaného reportu; prvotní načtení jde po
`max_reports` reportech za běh.
"""

from __future__ import annotations

import html
import logging
import re
import xml.etree.ElementTree as ET
from datetime import date, datetime, timezone

from sources.base import RawItem, country_code, split_barcodes

log = logging.getLogger("upozorneni.safety_gate")

LIST_URL = "https://ec.europa.eu/safety-gate-alerts/api/download/weeklyReport/list/xml/en"

# Kategorie Safety Gate → kořen stromu kategorií appky (core.category). Co tu není, je „ostatní".
CATEGORY_ROOTS = {
    "toys": "detske-zbozi",
    "childcare articles and children's equipment": "detske-zbozi",
    "cosmetics": "drogerie",
    "chemical products": "domacnost",
    "electrical appliances and equipment": "domacnost",
    "lighting equipment": "domacnost",
    "lighting chains": "domacnost",
    "kitchen / cooking accessories": "domacnost",
    "furniture": "domacnost",
    "hand tools": "domacnost",
    "food-imitating products": "detske-zbozi",
    "pet products": "chovatelske-potreby",
}


def parse_list(content: bytes) -> list[dict]:
    """Seznam reportů: [{reference, published: date, url}], nejnovější první (jak je ve zdroji)."""
    root = ET.fromstring(content)
    reports = []
    for entry in root.findall("weeklyReport"):
        url = (entry.findtext("URL") or "").strip()
        published = _date(entry.findtext("publicationDate"), "%d/%m/%Y")
        if url and published:
            reports.append({"reference": (entry.findtext("reference") or "").strip(), "published": published,
                            "url": url})
    return reports


def parse_report(content: bytes, source: dict) -> list[RawItem]:
    root = ET.fromstring(content)
    items = []
    for n in root.findall("notifications"):
        case = _t(n, "caseNumber")
        url = _t(n, "reference")
        if not case or not url.startswith("http"):
            continue
        brand = _t(n, "brand")
        name = _t(n, "name")
        product = _t(n, "product")
        model = _t(n, "type_numberOfModel")
        measures = _t(n, "measures")
        structured = {
            "caseNumber": case,
            "category": _t(n, "category"),
            "product": product,
            "name": name,
            "brand": brand,
            "model": model,
            "barcodes": split_barcodes(_t(n, "barcode")),
            "barcodeRaw": _t(n, "barcode"),
            "batchNumber": _t(n, "batchNumber"),
            "riskType": _t(n, "riskType"),
            "level": _t(n, "level"),
            "danger": _t(n, "danger"),
            "measures": [m.strip() for m in re.split(r"(?=Type of economic operator)", measures) if m.strip()],
            "notifyingCountry": _t(n, "notifyingCountry"),
            "countryOfOrigin": _t(n, "countryOfOrigin"),
            "description": _t(n, "description"),
        }
        published = _date(_t(n, "publicationDate"), "%d-%m-%Y")
        title = " — ".join(p for p in (product, brand, name) if p)
        text = "\n".join(f"{k}: {v}" for k, v in (
            ("Kategorie", structured["category"]), ("Výrobek", product), ("Název", name), ("Značka", brand),
            ("Model", model), ("Čárové kódy", ", ".join(structured["barcodes"])),
            ("Šarže", structured["batchNumber"]), ("Riziko", structured["riskType"]),
            ("Úroveň rizika", structured["level"]), ("Nebezpečí", structured["danger"]),
            ("Opatření", " | ".join(structured["measures"])), ("Popis", structured["description"])) if v)
        items.append(RawItem(
            source=source["id"], source_name=source["name"], official=bool(source.get("official")),
            country=country_code(structured["notifyingCountry"]) or "EU", lang="en", url=url, title=title,
            text=text, published=published, source_key=case, structured=structured))
    return items


def facts(item: RawItem) -> dict:
    """Fakta nálezu přímo ze strukturovaných polí — model je nepřepisuje (zadání: nic nedomýšlet)."""
    s = item.structured or {}
    measures = " ".join(s.get("measures") or []).lower()
    if "recall of the product from end users" in measures:
        kind, severity = "RECALL", "HIGH"
    elif "withdrawal" in measures or "recall" in measures:
        kind, severity = "RECALL", "INFO"
    else:
        kind, severity = "AUTHORITY_FINDING", "INFO"
    name = s.get("name") or s.get("product") or None
    return {
        "kind": kind,
        "severity": severity,
        "categorySlug": CATEGORY_ROOTS.get((s.get("category") or "").strip().lower()),
        "subjects": [{
            "name": name,
            "brand": s.get("brand") or None,
            "model": s.get("model") or None,
            "eans": list(s.get("barcodes") or []),
            # Celý text — přetečení limitu vazby řeší server (celé zboží + poznámka moderátorovi).
            "lotText": s.get("batchNumber") or None,
        }],
    }


def _position(report: dict) -> tuple[date, str]:
    return report["published"], report["reference"]


def parse_cursor(cursor: str | None) -> tuple[date, str] | None:
    """Kurzor „RRRR-MM-DD|reference" → (datum, reference). Starší kurzor jen s datem znamená
    „celý ten den hotový" (tak se dřív ukládal), proto reference za všemi ostatními."""
    if not cursor:
        return None
    day, _, reference = cursor.partition("|")
    return date.fromisoformat(day), reference if reference else "\U0010ffff"


def fetch_items(source: dict, cursor: str | None, since: date, fetcher, max_reports: int,
                now: datetime) -> tuple[list[RawItem], str | None]:
    """Položky z reportů za kurzorem (nebo od `since`), nejstarší napřed, nejvýš `max_reports`
    reportů. Vrací i nový kurzor: datum A číslo posledního zpracovaného reportu — se samotným
    datem by běh, který skončí na stropu mezi dvěma reporty se stejným datem, ten druhý přeskočil."""
    start = parse_cursor(cursor)
    reports = [r for r in parse_list(fetcher(source.get("url") or LIST_URL))
               if (_position(r) > start if start else r["published"] >= since)]
    reports.sort(key=_position)
    selected = reports[:max_reports]
    if len(reports) > len(selected):
        log.info("Safety Gate: %d reportů čeká, v tomto běhu %d (prvotní načtení po dávkách)",
                 len(reports), len(selected))
    items: list[RawItem] = []
    new_cursor = cursor
    for report in selected:
        parsed = parse_report(fetcher(report["url"]), source)
        backfill = (now.date() - report["published"]).days > 14
        for item in parsed:
            item.backfill = backfill
        items.extend(parsed)
        new_cursor = f'{report["published"].isoformat()}|{report["reference"]}'
        log.info("Safety Gate %s (%s): %d alertů", report["reference"], report["published"], len(parsed))
    return items, new_cursor


def _t(element, tag: str) -> str:
    # Texty v XML Safety Gate bývají escapované dvakrát („&amp;amp;") — po parseru zbyde „&amp;".
    return re.sub(r"\s+", " ", html.unescape(element.findtext(tag) or "")).strip()


def _date(value: str | None, fmt: str):
    if not value:
        return None
    try:
        parsed = datetime.strptime(value.strip(), fmt)
    except ValueError:
        return None
    return parsed.date() if fmt == "%d/%m/%Y" else parsed.replace(tzinfo=timezone.utc)
