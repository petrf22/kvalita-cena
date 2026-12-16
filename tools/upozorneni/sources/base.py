"""Společný tvar položky ze zdroje a pomocné funkce pro EAN a země."""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass, field
from datetime import datetime


@dataclass
class RawItem:
    """Jedna položka zdroje — hlášení, článek, alert.

    `structured` nese pole, která zdroj uvádí strojově (Safety Gate: značka, model, čárové kódy).
    Z nich se skládá nález bez domýšlení a proti nim (a proti `text`) server ověřuje EAN.
    """

    source: str
    source_name: str
    official: bool
    country: str | None
    lang: str | None
    url: str
    title: str
    text: str
    published: datetime | None
    source_key: str = ""
    structured: dict | None = None
    backfill: bool = False
    content_hash: str = field(default="")

    def __post_init__(self) -> None:
        if not self.source_key:
            self.source_key = self.url
        if not self.content_hash:
            digest = hashlib.sha256()
            for part in (self.url, self.title, self.text,
                         json.dumps(self.structured, sort_keys=True, ensure_ascii=False) if self.structured else ""):
                digest.update(part.encode("utf-8"))
                digest.update(b"\0")
            self.content_hash = digest.hexdigest()

    def published_date(self) -> str | None:
        return self.published.date().isoformat() if self.published else None

    def evidence(self) -> str:
        """Syrový text a strukturovaná data — server proti nim ověřuje EAN (ne proti výstupu modelu)."""
        parts = [self.title, self.text]
        if self.structured:
            parts.append(json.dumps(self.structured, ensure_ascii=False))
        return "\n".join(p for p in parts if p)


def gtin_check_ok(digits: str) -> bool:
    """Kontrolní číslice GS1 (stejný výpočet jako backend GtinNormalization)."""
    if not digits.isdigit() or len(digits) not in (8, 12, 13, 14):
        return False
    total = 0
    weight = 3
    for ch in reversed(digits[:-1]):
        total += int(ch) * weight
        weight = 4 - weight
    return (10 - total % 10) % 10 == int(digits[-1])


def split_barcodes(value: str | None) -> list[str]:
    """Čárové kódy ze zdroje. Safety Gate víc kódů někdy slepí bez oddělovače
    („697581983084697581984456…") — rozdělí se jen tehdy, když každý kus projde kontrolním
    součtem. Co nejde rozdělit jednoznačně, se vynechá (EAN se nikdy nedomýšlí)."""
    if not value:
        return []
    result: list[str] = []
    for run in re.findall(r"\d+", value):
        if gtin_check_ok(run):
            result.append(run)
            continue
        for size in (13, 12, 14, 8):
            if len(run) > size and len(run) % size == 0:
                chunks = [run[i:i + size] for i in range(0, len(run), size)]
                if all(gtin_check_ok(c) for c in chunks):
                    result.extend(chunks)
                    break
    return list(dict.fromkeys(result))


# Názvy zemí, jak je píšou Safety Gate a RASFF → ISO 3166-1 alpha-2.
COUNTRIES = {
    "austria": "AT", "belgium": "BE", "bulgaria": "BG", "croatia": "HR", "cyprus": "CY", "czechia": "CZ",
    "czech republic": "CZ", "denmark": "DK", "estonia": "EE", "finland": "FI", "france": "FR", "germany": "DE",
    "greece": "GR", "hungary": "HU", "iceland": "IS", "ireland": "IE", "italy": "IT", "latvia": "LV",
    "liechtenstein": "LI", "lithuania": "LT", "luxembourg": "LU", "malta": "MT", "netherlands": "NL",
    "the netherlands": "NL", "norway": "NO", "poland": "PL", "portugal": "PT", "romania": "RO", "slovakia": "SK",
    "slovenia": "SI", "spain": "ES", "sweden": "SE", "switzerland": "CH", "united kingdom": "GB",
    "northern ireland": "GB", "serbia": "RS", "türkiye": "TR", "turkey": "TR", "european commission": "EU",
}


def country_code(name: str | None) -> str | None:
    if not name:
        return None
    return COUNTRIES.get(name.strip().lower())
