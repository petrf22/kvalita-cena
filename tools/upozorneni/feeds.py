"""Stažení a rozbor zdrojů (RSS 2.0 i Atom) — deterministicky, bez modelu.

Model dostane už jen čistý text jedné položky. Všechno, co jde udělat pravidlem (rozbor XML,
odstranění HTML, předfiltr klíčových slov, otisk obsahu), se dělá tady, ať se za to neplatí
tokeny a ať to jde testovat bez sítě (test_agent.py nad testdata/).
"""

from __future__ import annotations

import hashlib
import html
import ipaddress
import re
import socket
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser

USER_AGENT = "KvalitaACena-upozorneni/1.0 (+https://kvalitacena.cz)"
ATOM = "{http://www.w3.org/2005/Atom}"
CONTENT = "{http://purl.org/rss/1.0/modules/content/}"
MAX_TEXT = 12_000

# Předfiltr pro zpravodajství: projde jen článek, který zmiňuje potraviny/zboží v souvislosti
# se stažením, kontrolou nebo testem. Raději propustit víc — o relevanci rozhoduje model;
# tady jde jen o to neplatit za třídění stovek článků o politice.
PREFILTER = re.compile(
    r"stahuj|stažen|stáhl|stáhla|stáhne|vrátí(me)? (vám )?peníze|nebezpečn|varován|varuje|"
    r"potravin|inspekc|szpi|hygien|veterin|šarž|salmonel|listeri|plís|aflatoxin|"
    r"dtest|test\b|testu\b|testoval|vítěz|ocenění|klasa|regionální potravina|"
    r"falšov|klamav|nevyhovu|zakázan",
    re.IGNORECASE,
)


@dataclass
class Item:
    source: str
    source_name: str
    official: bool
    url: str
    title: str
    text: str
    published: datetime | None
    content_hash: str = field(default="")

    def __post_init__(self) -> None:
        if not self.content_hash:
            digest = hashlib.sha256()
            for part in (self.url, self.title, self.text):
                digest.update(part.encode("utf-8"))
                digest.update(b"\0")
            self.content_hash = digest.hexdigest()

    def published_date(self) -> str | None:
        return self.published.date().isoformat() if self.published else None


def check_url(url: str) -> None:
    """Odkaz z cizího feedu smí vést jen na veřejnou http(s) adresu.

    Jinak by položka s `file:///proc/self/environ` nebo `http://backend:8080/…` nechala agenta
    přečíst tajemství kontejneru nebo interní službu a text by šel do promptu i do návrhu.
    DNS rebinding (jiná adresa při překladu a při spojení) se vědomě neřeší — agent jen čte.
    """
    parsed = urllib.parse.urlsplit(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError(f"Nepovolená adresa {url!r}: jen http(s)")
    try:
        infos = socket.getaddrinfo(parsed.hostname, parsed.port or None, proto=socket.IPPROTO_TCP)
    except socket.gaierror as error:
        raise ValueError(f"Host {parsed.hostname!r} nejde přeložit: {error}") from error
    for info in infos:
        address = ipaddress.ip_address(info[4][0].split("%", 1)[0])
        if address.version == 6 and address.ipv4_mapped:
            address = address.ipv4_mapped
        # Povolený výčet, ne zakázaný: is_global vyloučí i rozsahy, které is_private nezná
        # (100.64.0.0/10 — CGNAT, sdílený prostor VPS a overlay sítí typu Tailscale).
        # Multicast zvlášť — některé multicastové rozsahy jsou is_global.
        if not address.is_global or address.is_multicast:
            raise ValueError(f"Nepovolená adresa {url!r}: {address} není veřejná")


class _CheckedRedirect(urllib.request.HTTPRedirectHandler):
    """Přesměrování se kontroluje stejně jako původní odkaz."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check_url(newurl)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


_OPENER = urllib.request.build_opener(_CheckedRedirect)


def fetch(url: str, timeout: int = 30) -> bytes:
    check_url(url)
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with _OPENER.open(request, timeout=timeout) as response:
        return response.read()


class _TextExtractor(HTMLParser):
    """HTML → prostý text. Vynechá skripty, styly a navigaci stránky."""

    SKIP = {"script", "style", "noscript", "nav", "header", "footer", "aside", "form", "svg"}
    BLOCK = {"p", "div", "br", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "section", "article", "td"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.parts: list[str] = []
        self.skip_depth = 0

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self.skip_depth += 1
        elif tag in self.BLOCK:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in self.SKIP and self.skip_depth:
            self.skip_depth -= 1
        elif tag in self.BLOCK:
            self.parts.append("\n")

    def handle_data(self, data):
        if not self.skip_depth:
            self.parts.append(data)


def html_to_text(markup: str, limit: int = MAX_TEXT) -> str:
    if not markup:
        return ""
    parser = _TextExtractor()
    parser.feed(markup)
    parser.close()
    text = html.unescape("".join(parser.parts)).replace("\xa0", " ")
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
    cleaned = "\n".join(line for line in lines if line)
    return cleaned[:limit]


def _parse_date(value: str | None) -> datetime | None:
    if not value:
        return None
    value = value.strip()
    try:
        parsed = parsedate_to_datetime(value)
    except (TypeError, ValueError, IndexError):
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError:
            return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def _text(element, tag: str) -> str:
    child = element.find(tag)
    return (child.text or "").strip() if child is not None and child.text else ""


def parse_feed(content: bytes, source: dict) -> list[Item]:
    """RSS 2.0 i Atom. Popis se zbaví HTML; plný obsah (content:encoded) má přednost."""
    root = ET.fromstring(content)
    items: list[Item] = []
    rss_items = root.findall(".//item")
    if rss_items:
        for element in rss_items:
            body = _text(element, CONTENT + "encoded") or _text(element, "description")
            url = _text(element, "link") or _text(element, "guid")
            items.append(_item(source, url, _text(element, "title"), body, _text(element, "pubDate")))
        return items
    for entry in root.findall(ATOM + "entry"):
        link = entry.find(ATOM + "link[@rel='alternate']")
        if link is None:
            link = entry.find(ATOM + "link")
        url = link.get("href", "") if link is not None else ""
        body = _text(entry, ATOM + "content") or _text(entry, ATOM + "summary")
        published = _text(entry, ATOM + "published") or _text(entry, ATOM + "updated")
        items.append(_item(source, url, _text(entry, ATOM + "title"), body, published))
    return items


def _item(source: dict, url: str, title: str, body: str, published: str) -> Item:
    return Item(
        source=source["id"],
        source_name=source["name"],
        official=bool(source.get("official")),
        url=url.strip(),
        title=html.unescape(title).strip(),
        text=html_to_text(body),
        published=_parse_date(published),
    )


def passes_prefilter(item: Item) -> bool:
    return bool(PREFILTER.search(item.title) or PREFILTER.search(item.text))


def is_recent(item: Item, now: datetime, max_age_days: int) -> bool:
    """Položka bez data projde — raději ji posoudit, než tiše zahodit stažení z prodeje."""
    if item.published is None:
        return True
    return (now - item.published).days <= max_age_days


def detail_text(url: str, fetcher=fetch) -> str:
    """Text stránky článku — u zdrojů, kde RSS nese jen titulek nebo pár slov."""
    raw = fetcher(url)
    return html_to_text(raw.decode("utf-8", "replace"))


def article_block(title: str, text: str, source_name: str, url: str, published: str | None) -> str:
    return (f"<clanek>\nZdroj: {source_name}\nURL: {url}\nDatum: {published or 'neuvedeno'}\n"
            f"Titulek: {title}\n\n{text}\n</clanek>")
