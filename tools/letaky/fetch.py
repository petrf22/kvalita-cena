"""Stažení letáků ze zdrojů, které nastavil admin (docs/letaky.md, „Zdroje letáků").

DIRECT_PDF = stálá URL letáku, INDEX_PAGE = stránka s odkazy, ze které se vezmou odkazy
odpovídající regexu zdroje. Bez modelu, jen standardní knihovna. Obsah se pozná podle magických
bajtů (PDF/JPEG/PNG/WebP), ne podle přípony — HTML chybová stránka se jako leták nepošle.
"""

from __future__ import annotations

import re
import urllib.parse
import urllib.request
from dataclasses import dataclass

USER_AGENT = "kvalitacena-leaflet-agent/1.0"
MAX_BYTES = 30 * 1024 * 1024
_HREF = re.compile(r"""(?:href|src|data-src)\s*=\s*["']([^"'#]+)["']""", re.I)


class FetchError(RuntimeError):
    pass


@dataclass
class Downloaded:
    url: str
    content: bytes
    filename: str


def kind_of(content: bytes) -> str | None:
    if content[:4] == b"%PDF":
        return "pdf"
    if content[:3] == b"\xff\xd8\xff":
        return "jpg"
    if content[:4] == b"\x89PNG":
        return "png"
    if content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "webp"
    return None


def http_get(url: str, timeout: int = 60, max_bytes: int = MAX_BYTES) -> bytes:
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https":
        raise FetchError(f"jen https: {url}")
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(request, timeout=timeout) as response:
        content = response.read(max_bytes + 1)
    if len(content) > max_bytes:
        raise FetchError(f"soubor větší než {max_bytes // (1024 * 1024)} MB: {url}")
    return content


def links(html: str, base_url: str, pattern: str, limit: int) -> list[str]:
    """Odkazy ze stránky, které odpovídají regexu zdroje — absolutní, https, bez duplicit,
    v pořadí výskytu, nejvýš limit."""
    regex = re.compile(pattern)
    found: list[str] = []
    for raw in _HREF.findall(html):
        url = urllib.parse.urljoin(base_url, raw.strip().replace("&amp;", "&"))
        if urllib.parse.urlparse(url).scheme != "https" or url in found:
            continue
        if regex.search(url):
            found.append(url)
        if len(found) >= limit:
            break
    return found


def filename_of(url: str, kind: str) -> str:
    name = urllib.parse.unquote(urllib.parse.urlparse(url).path.rsplit("/", 1)[-1]) or "letak"
    return name if name.lower().endswith("." + kind) else f"{name}.{kind}"


def fetch_source(source: dict, getter=http_get) -> list[Downloaded]:
    """Soubory letáků ze zdroje. Chyba jednoho odkazu ze stránky zdroj nezastaví, chyba celé
    stránky ano (agent ji zapíše ke zdroji jako last_error)."""
    if source["fetchKind"] == "DIRECT_PDF":
        content = getter(source["url"])
        kind = kind_of(content)
        if not kind:
            raise FetchError("na URL zdroje není PDF ani obrázek")
        return [Downloaded(source["url"], content, filename_of(source["url"], kind))]
    html = getter(source["url"]).decode("utf-8", "replace")
    urls = links(html, source["url"], source.get("linkPattern") or r"\.pdf", int(source.get("maxLinks") or 5))
    if not urls:
        raise FetchError("na stránce zdroje není žádný odkaz podle regexu")
    result: list[Downloaded] = []
    errors: list[str] = []
    for url in urls:
        try:
            content = getter(url)
        except Exception as error:  # noqa: BLE001 — jeden odkaz nesmí shodit ostatní
            errors.append(f"{url}: {error}")
            continue
        kind = kind_of(content)
        if kind:
            result.append(Downloaded(url, content, filename_of(url, kind)))
        else:
            errors.append(f"{url}: není PDF ani obrázek")
    if not result:
        raise FetchError("; ".join(errors)[:480] or "žádný leták")
    return result
