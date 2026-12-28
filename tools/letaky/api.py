"""Klient strojového API agenta akčních letáků (/api/agent/leaflets/**, docs/letaky.md).

Token `kcw_…` se scope LEAFLET_AGENT. Agent nic nezveřejňuje: vrací návrh položek, zboží
a akce vznikají až schválením moderátora. Stejný vzor jako tools/upozorneni/api.py, jen
standardní knihovna (multipart si skládá sám).
"""

from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request
import uuid


class ApiError(RuntimeError):
    def __init__(self, status: int, body: str) -> None:
        super().__init__(f"HTTP {status}: {body[:300]}")
        self.status = status
        self.body = body


def _multipart(fields: dict[str, str], files: list[tuple[str, str, bytes, str]]) -> tuple[bytes, str]:
    """(tělo, content-type) — files jsou (pole, název souboru, obsah, MIME)."""
    boundary = "kc" + uuid.uuid4().hex
    parts: list[bytes] = []
    for name, value in fields.items():
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{name}"\r\n\r\n{value}\r\n'.encode())
    for field, filename, content, mime in files:
        safe = filename.replace('"', "")
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{field}"; filename="{safe}"\r\n'
                     f"Content-Type: {mime}\r\n\r\n".encode() + content + b"\r\n")
    parts.append(f"--{boundary}--\r\n".encode())
    return b"".join(parts), f"multipart/form-data; boundary={boundary}"


PAGE_BATCH_PARTS = 40
PAGE_BATCH_BYTES = 30 * 1024 * 1024


def page_batches(pages: list[tuple[bytes, str]], max_parts: int = PAGE_BATCH_PARTS,
                 max_bytes: int = PAGE_BATCH_BYTES) -> list[tuple[int, list[tuple[bytes, str]]]]:
    """(offset, stránky) — dávky nejvýš po max_parts stránkách a zhruba max_bytes. Jedna stránka
    větší než max_bytes jde sama (render ji drží hluboko pod limitem souboru)."""
    batches: list[tuple[int, list[tuple[bytes, str]]]] = []
    current: list[tuple[bytes, str]] = []
    size = 0
    offset = 0
    for page in pages:
        if current and (len(current) >= max_parts or size + len(page[0]) > max_bytes):
            batches.append((offset, current))
            offset += len(current)
            current, size = [], 0
        current.append(page)
        size += len(page[0])
    if current:
        batches.append((offset, current))
    return batches


class LeafletApi:
    def __init__(self, base_url: str, token: str, timeout: int = 120) -> None:
        self.base_url = base_url.rstrip("/")
        self.token = token
        self.timeout = timeout

    def _request(self, method: str, path: str, body: dict | None = None, raw: tuple[bytes, str] | None = None,
                 parse: bool = True):
        data, content_type = (raw if raw is not None
                              else (None if body is None else json.dumps(body, ensure_ascii=False).encode("utf-8"),
                                    "application/json"))
        request = urllib.request.Request(self.base_url + path, data=data, method=method)
        request.add_header("Authorization", f"Bearer {self.token}")
        if data is not None:
            request.add_header("Content-Type", content_type)
        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as response:
                content = response.read()
        except urllib.error.HTTPError as error:
            raise ApiError(error.code, error.read().decode("utf-8", "replace")) from error
        if not parse:
            return content
        return json.loads(content.decode("utf-8")) if content else None

    # --- zdroje

    def sources_due(self) -> list[dict]:
        return self._request("GET", "/api/agent/leaflets/sources/due") or []

    def source_checked(self, source_id: int, error: str | None) -> None:
        self._request("POST", f"/api/agent/leaflets/sources/{source_id}/checked", {"error": error})

    def chains(self) -> list[dict]:
        return self._request("GET", "/api/agent/leaflets/chains") or []

    def register(self, content: bytes, filename: str, source_id: int | None, original_url: str | None) -> dict:
        fields = {}
        if source_id is not None:
            fields["sourceId"] = str(source_id)
        if original_url:
            fields["originalUrl"] = original_url
        return self._request("POST", "/api/agent/leaflets",
                             raw=_multipart(fields, [("file", filename, content, "application/octet-stream")]))

    # --- zpracování

    def lease(self, limit: int = 1) -> list[dict]:
        return self._request("POST", f"/api/agent/leaflets/lease?limit={limit}") or []

    def file(self, leaflet_id: int) -> bytes:
        return self._request("GET", f"/api/agent/leaflets/{leaflet_id}/file", parse=False)

    def pages(self, leaflet_id: int, lease_until: str, pages: list[tuple[bytes, str]]) -> None:
        """Stránky po dávkách — jeden request drží pod server.tomcat.max-part-count (50)
        i pod spring.servlet.multipart.max-request-size (40 MB). První dávka (offset 0)
        nahradí stránky předchozího pokusu, další navazují."""
        for offset, batch in page_batches(pages):
            files = [("page", f"page-{offset + i + 1}.{'png' if mime == 'image/png' else 'jpg'}", content, mime)
                     for i, (content, mime) in enumerate(batch)]
            fields = {"offset": str(offset)}
            if lease_until:
                fields["leaseUntil"] = lease_until
            self._request("POST", f"/api/agent/leaflets/{leaflet_id}/pages", raw=_multipart(fields, files))

    def readings(self, leaflet_id: int, lease_until: str | None) -> list[dict]:
        """Stránky, které už model přečetl (dřívější pokus nebo jiný leták se stejnou stránkou)."""
        query = f"?leaseUntil={quote(lease_until)}" if lease_until else ""
        return self._request("GET", f"/api/agent/leaflets/{leaflet_id}/readings{query}") or []

    def save_reading(self, leaflet_id: int, lease_until: str | None, page: int, model: str, data: dict,
                     replace: bool = False) -> None:
        self._request("POST", f"/api/agent/leaflets/{leaflet_id}/pages/{page}/reading",
                      {"leaseUntil": lease_until, "model": model, "data": data, "replace": replace})

    def result(self, leaflet_id: int, payload: dict) -> None:
        self._request("POST", f"/api/agent/leaflets/{leaflet_id}/result", payload)

    def fail(self, leaflet_id: int, error: str, lease_until: str | None, result_rejected: bool = False) -> None:
        self._request("POST", f"/api/agent/leaflets/{leaflet_id}/fail",
                      {"error": error[:500], "leaseUntil": lease_until, "resultRejected": result_rejected})


def quote(value: str) -> str:
    return urllib.parse.quote(value, safe="")
