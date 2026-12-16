"""Klient strojového API agenta upozornění (/api/agent/notices/**, docs/upozorneni.md).

Token `kcw_…` se scope NOTICE_AGENT. Nálezy (`/findings`) server sám rozdělí: úřední zdroj se
zveřejní a při přesné shodě EAN propojí, ostatní jde do fronty moderátora.
Stejný vzor jako tools/uctenky/api.py, jen standardní knihovna.
"""

from __future__ import annotations

import json
import urllib.error
import urllib.parse
import urllib.request


class ApiError(RuntimeError):
    def __init__(self, status: int, body: str) -> None:
        super().__init__(f"HTTP {status}: {body[:300]}")
        self.status = status
        self.body = body


class NoticeApi:
    def __init__(self, base_url: str, token: str, timeout: int = 60) -> None:
        self.base_url = base_url.rstrip("/")
        self.token = token
        self.timeout = timeout

    def _request(self, method: str, path: str, body: dict | None = None):
        data = None if body is None else json.dumps(body, ensure_ascii=False).encode("utf-8")
        request = urllib.request.Request(self.base_url + path, data=data, method=method)
        request.add_header("Authorization", f"Bearer {self.token}")
        if data is not None:
            request.add_header("Content-Type", "application/json")
        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as response:
                content = response.read()
        except urllib.error.HTTPError as error:
            raise ApiError(error.code, error.read().decode("utf-8", "replace")) from error
        return json.loads(content.decode("utf-8")) if content else None

    def seen(self, items: list[dict], batch: int = 100) -> list[dict]:
        """Zapíše nové položky (i s textem a datem z feedu) a vrátí ty z nich, které agent ještě
        nezpracoval. Dávka 100: položka nese až 12 000 znaků textu."""
        fresh: list[dict] = []
        for start in range(0, len(items), batch):
            response = self._request("POST", "/api/agent/notices/items/seen", {"items": items[start:start + batch]})
            fresh.extend(response.get("fresh", []))
        return fresh

    def pending(self, limit: int = 500) -> list[dict]:
        """Všechny nezpracované položky, i ty, které už z RSS vypadly (odložené strop, 429, chyba)."""
        response = self._request("GET", f"/api/agent/notices/items/pending?limit={limit}")
        return (response or {}).get("items", [])

    def processed(self, url: str, content_hash: str) -> None:
        """Položka je vyřízená (irelevantní, přeskočená, duplicitní) — seen ji už nevrátí."""
        self._request("POST", "/api/agent/notices/items/processed",
                      {"items": [{"url": url, "contentHash": content_hash}]})

    def failed(self, url: str, content_hash: str) -> None:
        """Zpracování selhalo — po několika selháních ji seen přestane vracet."""
        self._request("POST", "/api/agent/notices/items/failed",
                      {"items": [{"url": url, "contentHash": content_hash}]})

    def triage(self, url: str, content_hash: str, result: dict) -> None:
        self._request("POST", "/api/agent/notices/items/triage", {
            "url": url, "contentHash": content_hash, "resultJson": json.dumps(result, ensure_ascii=False),
        })

    def candidates(self, ean: str | None = None, query: str | None = None, limit: int = 8) -> dict:
        params = {"limit": str(limit)}
        if ean:
            params["ean"] = ean
        if query:
            params["q"] = query
        return self._request("GET", "/api/agent/notices/candidates?" + urllib.parse.urlencode(params))

    def recent(self, days: int = 60) -> list[dict]:
        return self._request("GET", f"/api/agent/notices/recent?days={days}") or []

    def draft(self, payload: dict) -> dict:
        return self._request("POST", "/api/agent/notices/drafts", payload)

    # --- nálezy (docs/upozorneni.md, „Nálezy z úředních zdrojů a testů")

    def config(self) -> dict:
        """Jazyky appky, úřední zdroje, začátek prvotního načtení, kořenové kategorie."""
        return self._request("GET", "/api/agent/notices/config") or {}

    def cursors(self) -> dict[str, str]:
        return {c["source"]: c["cursor"] for c in (self._request("GET", "/api/agent/notices/cursors") or [])}

    def save_cursor(self, source: str, cursor: str) -> None:
        self._request("POST", "/api/agent/notices/cursors", {"source": source, "cursor": cursor})

    def findings(self, findings: list[dict], dry_run: bool = False, batch: int = 50) -> list[dict]:
        """Uloží nálezy; dry_run = server vše provede a odvolá, vrátí jen, co by se stalo."""
        results: list[dict] = []
        suffix = "?dryRun=true" if dry_run else ""
        for start in range(0, len(findings), batch):
            response = self._request("POST", "/api/agent/notices/findings" + suffix,
                                     {"findings": findings[start:start + batch]})
            results.extend((response or {}).get("results", []))
        return results
