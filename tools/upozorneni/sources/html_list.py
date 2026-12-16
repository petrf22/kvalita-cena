"""Výpis na HTML stránce — jen pro zdroje bez RSS/API (GIS, AGES). Šetrně: jedna stránka
výpisu za běh; detail položky se stahuje až při zpracování a jen u položek, které server
ještě neviděl (`fetch_detail`), takže známé položky se znovu nestahují.

Pole zdroje: `url` (stránka výpisu), `link_pattern` (regex se skupinou = href položky),
`max_items` (kolik prvních odkazů z výpisu, výchozí 20), `country`, `lang`.
Položka nemá datum — server ji pozná podle URL, dvakrát se nezpracuje.
"""

from __future__ import annotations

import html
import re
import urllib.parse
from datetime import date, datetime

from sources.base import RawItem


def fetch_items(source: dict, cursor: str | None, since: date, fetcher, max_age_days: int,
                now: datetime) -> tuple[list[RawItem], str | None]:
    markup = fetcher(source["url"]).decode("utf-8", "replace")
    return parse_listing(markup, source), cursor


def parse_listing(markup: str, source: dict) -> list[RawItem]:
    pattern = re.compile(r'<a[^>]+href="(' + source["link_pattern"] + r')"[^>]*>(.*?)</a>', re.S | re.I)
    seen: dict[str, str] = {}
    for match in pattern.finditer(markup):
        url = urllib.parse.urljoin(source["url"], html.unescape(match.group(1)))
        title = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", match.group(match.lastindex))).strip()
        if len(title) < 15:
            # „Details" apod. — titulek z adresy, text přinese detail.
            title = url.rstrip("/").rsplit("/", 1)[-1].replace("-", " ")
        seen.setdefault(url, html.unescape(title))
        if len(seen) >= int(source.get("max_items", 20)):
            break
    return [RawItem(source=source["id"], source_name=source["name"], official=bool(source.get("official")),
                    country=source.get("country"), lang=source.get("lang"), url=url, title=title, text="",
                    published=None) for url, title in seen.items()]
