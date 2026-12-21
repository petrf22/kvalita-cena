"""Stažení letáků ze zdrojů, které nastavil admin (docs/letaky.md, „Zdroje letáků").

DIRECT_PDF = stálá URL letáku, INDEX_PAGE = stránka s odkazy, ze které se vezmou odkazy
odpovídající regexu zdroje. Bez modelu, jen standardní knihovna. Obsah se pozná podle magických
bajtů (PDF/JPEG/PNG/WebP), ne podle přípony — HTML chybová stránka se jako leták nepošle.

Kam agent smí: obsah cizí stránky nesmí řídit síťové požadavky agenta na VPS. Každá URL — odkaz
ze stránky zdroje i KAŽDÉ přesměrování — musí být https, mířit na doménu zdroje (registrovaná
doména jeho URL včetně subdomén) nebo na hostitele, které admin u zdroje povolil
(`allowedHosts`, typicky CDN řetězce), a všechny její adresy musí být veřejné (žádný localhost,
privátní síť ani metadata cloudu).
"""

from __future__ import annotations

import ipaddress
import re
import socket
import urllib.error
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


def base_domain(host: str) -> str:
    """Registrovaná doména bez seznamu veřejných sufixů — poslední dva štítky (lidl.cz,
    billa.cz). Řetězce v CZ/SK/PL víceúrovňové sufixy (co.uk) nepoužívají; kdyby ano, admin
    doplní hostitele do allowedHosts."""
    labels = host.lower().rstrip(".").split(".")
    return ".".join(labels[-2:])


def allowed_hosts(source: dict) -> list[str]:
    hosts = [base_domain(urllib.parse.urlparse(source["url"]).hostname or "")]
    extra = source.get("allowedHosts") or []
    if isinstance(extra, str):
        extra = extra.split(",")
    hosts += [h.strip().lower().rstrip(".") for h in extra if h and h.strip()]
    return [h for h in hosts if h]


def host_allowed(host: str | None, allowed: list[str]) -> bool:
    host = (host or "").lower().rstrip(".")
    return bool(host) and any(host == a or host.endswith("." + a) for a in allowed)


def _resolve(host: str) -> list[str]:
    return [info[4][0] for info in socket.getaddrinfo(host, 443, proto=socket.IPPROTO_TCP)]


def check_url(url: str, allowed: list[str], resolve=None) -> None:
    """FetchError, když URL není https, míří mimo povolené hostitele nebo na neveřejnou adresu."""
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme != "https":
        raise FetchError(f"jen https: {url}")
    if not host_allowed(parsed.hostname, allowed):
        raise FetchError(f"hostitel mimo povolené domény zdroje: {parsed.hostname}")
    try:
        addresses = (resolve or _resolve)(parsed.hostname)
    except OSError as error:
        raise FetchError(f"nejde přeložit {parsed.hostname}: {error}") from error
    for address in addresses:
        if not ipaddress.ip_address(address.split("%")[0]).is_global:
            raise FetchError(f"neveřejná adresa {address} pro {parsed.hostname}")


class _CheckedRedirect(urllib.request.HTTPRedirectHandler):
    def __init__(self, allowed: list[str]) -> None:
        self.allowed = allowed

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        check_url(newurl, self.allowed)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def http_get(url: str, allowed: list[str] | None = None, timeout: int = 60, max_bytes: int = MAX_BYTES) -> bytes:
    """Stáhne URL; bez `allowed` smí jen na doménu samotné URL. Ověří i každé přesměrování."""
    if urllib.parse.urlparse(url).scheme != "https":
        raise FetchError(f"jen https: {url}")
    allowed = allowed if allowed is not None else [base_domain(urllib.parse.urlparse(url).hostname or "")]
    check_url(url, allowed)
    opener = urllib.request.build_opener(_CheckedRedirect(allowed))
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with opener.open(request, timeout=timeout) as response:
            content = response.read(max_bytes + 1)
    except urllib.error.URLError as error:
        if isinstance(error.reason, FetchError):
            raise error.reason from error
        raise
    if len(content) > max_bytes:
        raise FetchError(f"soubor větší než {max_bytes // (1024 * 1024)} MB: {url}")
    return content


def links(html: str, base_url: str, pattern: str, limit: int, allowed: list[str] | None = None) -> list[str]:
    """Odkazy ze stránky, které odpovídají regexu zdroje — absolutní, https, jen na povolené
    hostitele (bez `allowed` doména stránky), bez duplicit, v pořadí výskytu, nejvýš limit."""
    regex = re.compile(pattern)
    allowed = allowed if allowed is not None else [base_domain(urllib.parse.urlparse(base_url).hostname or "")]
    found: list[str] = []
    for raw in _HREF.findall(html):
        url = urllib.parse.urljoin(base_url, raw.strip().replace("&amp;", "&"))
        parsed = urllib.parse.urlparse(url)
        if parsed.scheme != "https" or not host_allowed(parsed.hostname, allowed) or url in found:
            continue
        if regex.search(url):
            found.append(url)
        if len(found) >= limit:
            break
    return found


def filename_of(url: str, kind: str) -> str:
    name = urllib.parse.unquote(urllib.parse.urlparse(url).path.rsplit("/", 1)[-1]) or "letak"
    return name if name.lower().endswith("." + kind) else f"{name}.{kind}"


def fetch_source(source: dict, getter=None) -> list[Downloaded]:
    """Soubory letáků ze zdroje. Chyba jednoho odkazu ze stránky zdroj nezastaví, chyba celé
    stránky ano (agent ji zapíše ke zdroji jako last_error)."""
    allowed = allowed_hosts(source)
    if getter is None:
        def getter(url: str) -> bytes:
            return http_get(url, allowed)
    if source["fetchKind"] == "DIRECT_PDF":
        content = getter(source["url"])
        kind = kind_of(content)
        if not kind:
            raise FetchError("na URL zdroje není PDF ani obrázek")
        return [Downloaded(source["url"], content, filename_of(source["url"], kind))]
    html = getter(source["url"]).decode("utf-8", "replace")
    urls = links(html, source["url"], source.get("linkPattern") or r"\.pdf", int(source.get("maxLinks") or 5),
                 allowed)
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
