"""Volání modelu přes Claude Code v headless režimu (`claude -p`) — docs/ai.md, „Upozornění ke zboží".

Backend (DeepSeek / Claude Haiku přes Anthropic API / předplatné Pro) určuje jen prostředí
procesu: profil `profiles/<KC_LLM_PROFILE>.env` nastaví `ANTHROPIC_BASE_URL`, model a klíč
(README.md, „Přepnutí modelu"). Kód se při přepnutí nemění.

Model dostane jen veřejné položky ze zdrojů — nic z appky o uživatelích (docs/soukromi.md).
Nástroje má vypnuté (`--tools ""`), jedině hledání výsledků testů smí `WebSearch`; text
položky je v promptu oddělený jako data. Výstup se validuje schématem v kódu (schema.py).
"""

from __future__ import annotations

import json
import logging
import os
import re
import subprocess
import threading
from dataclasses import dataclass
from pathlib import Path

import schema

log = logging.getLogger("upozorneni.llm")

HERE = Path(__file__).resolve().parent
PROMPTS = HERE / "prompts"
PROFILES = HERE / "profiles"
MAX_ITEM_TEXT = 5000
_USAGE_LOCK = threading.Lock()


@dataclass
class Usage:
    calls: int = 0
    failed_calls: int = 0
    input_tokens: int = 0
    cache_read_tokens: int = 0
    output_tokens: int = 0
    web_searches: int = 0
    turns: int = 0
    reported_cost_usd: float = 0.0

    def add(self, result: dict) -> None:
        with _USAGE_LOCK:
            self._add(result)

    def _add(self, result: dict) -> None:
        self.calls += 1
        self.turns += int(result.get("num_turns") or 0)
        self.reported_cost_usd += float(result.get("total_cost_usd") or 0)
        # `modelUsage` je součet za celé volání (všechny tahy); `usage` u víc tahů nese jen
        # poslední a vyhledávání v něm DeepSeek hlásí jako 0 — proto jen záložně.
        models = result.get("modelUsage")
        if isinstance(models, dict) and models:
            for usage in models.values():
                usage = usage or {}
                self.input_tokens += int(usage.get("inputTokens") or 0) + int(usage.get("cacheCreationInputTokens") or 0)
                self.cache_read_tokens += int(usage.get("cacheReadInputTokens") or 0)
                self.output_tokens += int(usage.get("outputTokens") or 0)
                self.web_searches += int(usage.get("webSearchRequests") or 0)
            return
        usage = result.get("usage") or {}
        self.input_tokens += int(usage.get("input_tokens") or 0) + int(usage.get("cache_creation_input_tokens") or 0)
        self.cache_read_tokens += int(usage.get("cache_read_input_tokens") or 0)
        self.output_tokens += int(usage.get("output_tokens") or 0)
        self.web_searches += int((usage.get("server_tool_use") or {}).get("web_search_requests") or 0)

    def estimated_cost(self) -> float:
        """Odhad podle ceníku z prostředí (KC_PRICE_* v USD za 1M tokenů, výchozí DeepSeek flash
        mimo špičku). Claude Code počítá `total_cost_usd` podle cen Anthropicu a model DeepSeeku
        nezná, proto vlastní odhad."""
        price_in = float(os.environ.get("KC_PRICE_INPUT", "0.15"))
        price_cache = float(os.environ.get("KC_PRICE_CACHE_READ", "0.003"))
        price_out = float(os.environ.get("KC_PRICE_OUTPUT", "0.6"))
        return (self.input_tokens * price_in + self.cache_read_tokens * price_cache
                + self.output_tokens * price_out) / 1_000_000

    def summary(self) -> dict:
        return {"calls": self.calls, "failedCalls": self.failed_calls, "inputTokens": self.input_tokens,
                "cacheReadTokens": self.cache_read_tokens, "outputTokens": self.output_tokens,
                "webSearches": self.web_searches, "turns": self.turns,
                "estimatedCostUsd": round(self.estimated_cost(), 4),
                "reportedCostUsd": round(self.reported_cost_usd, 4)}


class LlmError(RuntimeError):
    pass


def load_profile(name: str | None, environ: dict | None = None) -> dict:
    """Prostředí pro `claude -p` podle profilu. `${VAR}` se dosadí z prostředí (klíče jsou jen
    v env souboru mimo repo, profil je nese jen jako odkaz). Proměnné KC_* (token appky) do
    procesu modelu nejdou."""
    base = dict(os.environ if environ is None else environ)
    env = {k: v for k, v in base.items() if not k.startswith("KC_")}
    if not name:
        return env
    path = PROFILES / f"{name}.env"
    if not path.is_file():
        raise LlmError(f"Neznámý profil modelu {name!r} (soubor {path})")
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        value = re.sub(r"\$\{(\w+)\}", lambda m: base.get(m.group(1), ""), value.strip())
        if key.strip().startswith("KC_"):
            # Nastavení agenta (ceník pro odhad) — do vlastního prostředí, ne do procesu modelu.
            os.environ.setdefault(key.strip(), value)
            continue
        if value == "":
            env.pop(key.strip(), None)
        else:
            env[key.strip()] = value
    return env


def parse_json_result(text: str) -> dict:
    """JSON z odpovědi modelu — i když ho obalí do ```json … ``` nebo přidá větu navíc."""
    text = text.strip()
    fence = re.search(r"```(?:json)?\s*(\{.*\})\s*```", text, re.S)
    if fence:
        text = fence.group(1)
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end < start:
        raise LlmError("odpověď neobsahuje JSON")
    try:
        return json.loads(text[start:end + 1])
    except json.JSONDecodeError as error:
        raise LlmError(f"nevalidní JSON: {error}") from error


class ClaudeCli:
    def __init__(self, profile: str | None = None, runner=subprocess.run, timeout: int = 600) -> None:
        self.env = load_profile(profile if profile is not None else os.environ.get("KC_LLM_PROFILE"))
        self.command = os.environ.get("KC_CLAUDE_BIN", "claude")
        self.model = os.environ.get("KC_LLM_MODEL")
        self.runner = runner
        self.timeout = timeout
        self.usage = Usage()

    def ask(self, system: str, prompt: str, tools: list[str] | None = None, max_turns: int = 2) -> str:
        args = [self.command, "-p", "--output-format", "json", "--no-session-persistence", "--strict-mcp-config",
                "--system-prompt", system, "--max-turns", str(max_turns), "--tools", ",".join(tools or [])]
        if tools:
            args += ["--allowedTools", ",".join(tools)]
        if self.model:
            args += ["--model", self.model]
        completed = self.runner(args, input=prompt, capture_output=True, text=True, timeout=self.timeout,
                                env=self.env, cwd=str(HERE))
        try:
            result = json.loads(completed.stdout or "{}")
        except json.JSONDecodeError:
            result = {}
        if result:
            self.usage.add(result)
        if completed.returncode != 0 or result.get("is_error") or result.get("subtype") not in (None, "success"):
            with _USAGE_LOCK:
                self.usage.failed_calls += 1
            raise LlmError(f"claude -p selhal (exit {completed.returncode}, {result.get('subtype')}): "
                           f"{(completed.stderr or result.get('result') or '')[:300]}")
        return result.get("result") or ""

    # --- úlohy

    def extract(self, items: list, languages: list[str], categories: list[str],
                max_turns: int = 2) -> tuple[dict[str, dict], dict[str, str]]:
        """Dávka položek → (id → validní záznam, id → chyba). Položka bez validního záznamu se
        nezpracuje (žádné domýšlení), agent ji nahlásí jako selhání."""
        blocks = []
        for index, item in enumerate(items):
            facts = ""
            if item.structured:
                facts = "\n<fakta>" + json.dumps(item.structured, ensure_ascii=False) + "</fakta>"
            blocks.append(
                f'<polozka id="i{index}">\nZdroj: {item.source_name}\nZemě zdroje: {item.country or "neuvedeno"}\n'
                f'Jazyk zdroje: {item.lang or "neuvedeno"}\nURL: {item.url}\nDatum: {item.published_date() or ""}\n'
                f"Titulek: {item.title}{facts}\n\n{item.text[:MAX_ITEM_TEXT]}\n</polozka>")
        prompt = (f"<jazyky>{', '.join(languages)}</jazyky>\n<kategorie>{', '.join(categories)}</kategorie>\n"
                  f"<polozky>\n" + "\n".join(blocks) + "\n</polozky>")
        system = (PROMPTS / "extract.md").read_text(encoding="utf-8")
        data = parse_json_result(self.ask(system, prompt, max_turns=max_turns))
        records = data.get("polozky")
        if not isinstance(records, list):
            raise LlmError("odpověď nemá seznam polozky")
        valid: dict[str, dict] = {}
        errors: dict[str, str] = {}
        expected = {f"i{i}" for i in range(len(items))}
        for record in records:
            rid = record.get("id") if isinstance(record, dict) else None
            if rid not in expected:
                continue
            problem = schema.validate_item(record, languages)
            if problem:
                errors[rid] = problem
            else:
                valid[rid] = record
        for rid in expected - valid.keys() - errors.keys():
            errors[rid] = "model záznam nevrátil"
        return valid, errors

    def search_tests(self, organizations: list[str], since: str, languages: list[str], categories: list[str],
                     max_searches: int, max_results: int = 10) -> tuple[list[dict], list[str]]:
        """Web search výsledků testů (zadání, „Fáze 2") — jediná úloha s nástrojem."""
        system = (PROMPTS / "tests.md").read_text(encoding="utf-8").format(
            max_searches=max_searches, since=since, organizations="; ".join(organizations),
            languages=", ".join(languages), categories=", ".join(categories), max_results=max_results)
        text = self.ask(system, f"Hledej nové výsledky testů od {since}.", tools=["WebSearch"],
                        max_turns=max_searches + 3)
        data = parse_json_result(text)
        records = data.get("polozky") if isinstance(data.get("polozky"), list) else []
        valid, errors = [], []
        for record in records[:max_results]:
            problem = schema.validate_item(record, languages)
            if problem:
                errors.append(f"{record.get('id') if isinstance(record, dict) else '?'}: {problem}")
            elif record.get("relevantni") and str(record.get("url_zdroje", "")).startswith("http"):
                valid.append(record)
        return valid, errors
