"""Moduly zdrojů nálezů — každý zdroj samostatně, bez modelu (docs/upozorneni.md, „Zdroje").

Modul vrací položky (`RawItem`) se stabilním id položky ve zdroji (`source_key`) a zemí původu.
Selhání jednoho modulu běh nezastaví (`agent.collect`). Nový zdroj = záznam v sources.json
s `module`, případně nový modul tady (README.md, „Jak přidat zdroj").
"""

from __future__ import annotations

from sources import html_list, rss, safety_gate
from sources.base import RawItem

MODULES = {
    "html_list": html_list,
    "rss": rss,
    "safety_gate": safety_gate,
}

__all__ = ["MODULES", "RawItem"]
