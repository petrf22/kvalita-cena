"""Volání hostovaného vision modelu přes Anthropic-kompatibilní Messages API (docs/letaky.md,
„AI a soukromí").

Profil (profiles/<KC_LLM_PROFILE>.env) určuje adresu, model a jméno proměnné s klíčem. Výchozí
je DeepSeek flash (obrázky přijímá od 2026-09), záloha Claude Haiku. Na rozdíl od agenta
upozornění se nevolá `claude -p`: ten s vypnutými nástroji obrázek nepřečte. Do modelu jde
jen stránka veřejného letáku a seznam řetězců — nic od uživatelů ani z katalogu.
"""

from __future__ import annotations

import base64
import json
import os
import re
import threading
import urllib.error
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path

HERE = Path(__file__).resolve().parent
PROFILES = HERE / "profiles"
PROMPTS = HERE / "prompts"
_LOCK = threading.Lock()


class VisionError(RuntimeError):
    pass


@dataclass
class Usage:
    calls: int = 0
    failed_calls: int = 0
    input_tokens: int = 0
    output_tokens: int = 0
    pages: int = 0
    reused_pages: int = 0

    def add(self, usage: dict) -> None:
        with _LOCK:
            self.calls += 1
            self.input_tokens += int(usage.get("input_tokens") or 0) + int(usage.get("cache_creation_input_tokens") or 0)
            self.output_tokens += int(usage.get("output_tokens") or 0)

    def add_pages(self, read: int = 0, reused: int = 0) -> None:
        with _LOCK:
            self.pages += read
            self.reused_pages += reused

    def estimated_cost(self) -> float:
        price_in = float(os.environ.get("KC_PRICE_INPUT", "0.15"))
        price_out = float(os.environ.get("KC_PRICE_OUTPUT", "0.6"))
        return (self.input_tokens * price_in + self.output_tokens * price_out) / 1_000_000

    def summary(self) -> dict:
        return {"calls": self.calls, "failedCalls": self.failed_calls, "pages": self.pages,
                "reusedPages": self.reused_pages,
                "inputTokens": self.input_tokens, "outputTokens": self.output_tokens,
                "estimatedCostUsd": round(self.estimated_cost(), 4)}


def load_profile(name: str, environ: dict | None = None) -> dict:
    """Nastavení profilu; ${VAR} se dosadí z prostředí (klíče jsou jen v env souboru mimo repo)."""
    base = dict(os.environ if environ is None else environ)
    path = PROFILES / f"{name}.env"
    if not path.is_file():
        raise VisionError(f"Neznámý profil modelu {name!r} (soubor {path})")
    profile: dict[str, str] = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        value = re.sub(r"\$\{(\w+)\}", lambda m: base.get(m.group(1), ""), value.strip())
        profile[key.strip()] = value
        if key.strip().startswith("KC_"):
            # Nastavení agenta (okna mimo špičku, ceník pro odhad) — do vlastního prostředí.
            os.environ.setdefault(key.strip(), value)
    return profile


def parse_json(text: str) -> dict:
    """JSON z odpovědi — i když ho model obalí do ```json … ``` nebo přidá větu navíc."""
    text = text.strip()
    fence = re.search(r"```(?:json)?\s*(\{.*\})\s*```", text, re.S)
    if fence:
        text = fence.group(1)
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end < start:
        raise VisionError("odpověď neobsahuje JSON")
    try:
        return json.loads(text[start:end + 1])
    except json.JSONDecodeError as error:
        raise VisionError(f"nevalidní JSON: {error}") from error


@dataclass
class VisionClient:
    profile_name: str
    timeout: int = 240
    max_tokens: int = field(default_factory=lambda: int(os.environ.get("KC_VISION_MAX_TOKENS") or 16000))
    opener: object = None
    usage: Usage = field(default_factory=Usage)

    def __post_init__(self) -> None:
        profile = load_profile(self.profile_name)
        self.base_url = profile.get("VISION_BASE_URL", "").rstrip("/")
        self.model = os.environ.get("KC_VISION_MODEL") or profile.get("VISION_MODEL", "")
        self.api_key = profile.get("VISION_API_KEY", "")
        self.thinking = profile.get("VISION_THINKING", "")
        if not self.base_url or not self.model or not self.api_key:
            raise VisionError(f"Profil {self.profile_name!r} nemá VISION_BASE_URL, VISION_MODEL nebo klíč")
        self.system = (PROMPTS / "leaflet.md").read_text(encoding="utf-8")
        self.opener = self.opener or urllib.request.urlopen

    def read_page(self, image: bytes, context: str) -> dict:
        """Jedna stránka → JSON podle prompts/leaflet.md (ještě neočištěný, viz schema.py)."""
        body = {
            "model": self.model,
            "max_tokens": self.max_tokens,
            "system": self.system,
            "messages": [{"role": "user", "content": [
                {"type": "image", "source": {"type": "base64", "media_type": "image/jpeg",
                                             "data": base64.b64encode(image).decode("ascii")}},
                {"type": "text", "text": context},
            ]}],
        }
        if self.thinking:
            body["thinking"] = {"type": self.thinking}
        request = urllib.request.Request(self.base_url + "/v1/messages", data=json.dumps(body).encode("utf-8"),
                                         method="POST")
        request.add_header("content-type", "application/json")
        request.add_header("x-api-key", self.api_key)
        request.add_header("anthropic-version", "2023-06-01")
        try:
            with self.opener(request, timeout=self.timeout) as response:
                payload = json.loads(response.read().decode("utf-8"))
        except urllib.error.HTTPError as error:
            with _LOCK:
                self.usage.failed_calls += 1
            raise VisionError(f"HTTP {error.code}: {error.read().decode('utf-8', 'replace')[:300]}") from error
        self.usage.add(payload.get("usage") or {})
        if payload.get("stop_reason") == "max_tokens":
            # Typy bloků prozradí, jestli strop snědl thinking, nebo dlouhý JSON.
            blocks = ", ".join(str(part.get("type")) for part in payload.get("content") or []) or "žádné"
            output = (payload.get("usage") or {}).get("output_tokens", "?")
            raise VisionError(f"odpověď uťatá na max_tokens={self.max_tokens} "
                              f"(výstupních tokenů: {output}, bloky: {blocks})")
        text = "".join(part.get("text", "") for part in payload.get("content") or [] if part.get("type") == "text")
        return parse_json(text)
