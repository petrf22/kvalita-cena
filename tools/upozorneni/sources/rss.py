"""Obecný zdroj RSS 2.0 / Atom (úřední feedy CZ/SK/PL/DE, RASFF, zpravodajství).

Pole zdroje v sources.json:
- `url`, `country`, `lang` — feed, země a jazyk originálních stránek;
- `prefilter` (true) nebo `prefilter_pattern` (regex) — u feedů s obecnými zprávami projde dál
  jen položka s klíčovým slovem, ať se neplatí za třídění článků o něčem jiném;
- `fetch_detail` — text z RSS nestačí, stáhne se stránka položky (šetrně, jen nové položky);
- `key_pattern` — regex se skupinou, která z titulku vytáhne stabilní id (RASFF „2026.11131");
- `country_pattern` — regex se skupinou s anglickým názvem země z textu (RASFF „Notified by X").
"""

from __future__ import annotations

import re
from datetime import date, datetime

import feeds
from sources.base import RawItem, country_code


def fetch_items(source: dict, cursor: str | None, since: date, fetcher, max_age_days: int,
                now: datetime) -> tuple[list[RawItem], str | None]:
    parsed = feeds.parse_feed(fetcher(source["url"]), source)
    pattern = None
    if source.get("prefilter_pattern"):
        pattern = re.compile(source["prefilter_pattern"], re.IGNORECASE)
    items: list[RawItem] = []
    for entry in parsed:
        if not entry.url or not feeds.is_recent(entry, now, max_age_days):
            continue
        if entry.published and entry.published.date() < since:
            continue
        if pattern is not None and not (pattern.search(entry.title) or pattern.search(entry.text)):
            continue
        if source.get("prefilter") and pattern is None and not feeds.passes_prefilter(entry):
            continue
        items.append(to_raw(entry, source))
    return items, cursor


def to_raw(entry: feeds.Item, source: dict) -> RawItem:
    key = entry.url
    if source.get("key_pattern"):
        match = re.search(source["key_pattern"], entry.title)
        if match:
            key = match.group(1)
    country = source.get("country")
    if source.get("country_pattern"):
        match = re.search(source["country_pattern"], entry.title + "\n" + entry.text)
        if match:
            country = country_code(match.group(1)) or country
    return RawItem(source=entry.source, source_name=entry.source_name, official=entry.official, country=country,
                   lang=source.get("lang"), url=entry.url, title=entry.title, text=entry.text,
                   published=entry.published, source_key=key)
