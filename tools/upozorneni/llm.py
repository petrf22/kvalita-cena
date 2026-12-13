"""Volání Claude API — třídění (Haiku) a návrh upozornění (Sonnet). docs/ai.md, „Upozornění ke zboží".

Model nemá žádné nástroje: dostane text a vrátí JSON podle schématu (structured outputs).
Do API jdou jen veřejné články a veřejný katalog — nic od uživatelů appky (docs/soukromi.md).
"""

from __future__ import annotations

import json
from dataclasses import dataclass, field
from pathlib import Path

import anthropic



TRIAGE_MODEL = "claude-haiku-5-5"
DRAFT_MODEL = "claude-sonnet-5-5"

# USD za 1M tokenů (vstup, výstup) — jen pro odhad ceny běhu v logu. Ceny k 2026-12.
PRICES = {TRIAGE_MODEL: (0.10, 0.50), DRAFT_MODEL: (2.00, 10.00)}

KINDS = ["RECALL", "AUTHORITY_FINDING", "TEST_POSITIVE", "TEST_NEGATIVE", "AWARD"]
PROMPTS = Path(__file__).resolve().parent / "prompts"


def _nullable(kind: str) -> dict:
    return {"type": [kind, "null"]}


TRIAGE_SCHEMA = {
    "type": "object",
    "properties": {
        "relevant": {"type": "boolean"},
        "kind": {"type": "string", "enum": KINDS + ["NONE"]},
        "reason": {"type": "string"},
        "products": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "brand": _nullable("string"),
                    "ean": _nullable("string"),
                    "lot": _nullable("string"),
                    "best_before": _nullable("string"),
                    "package_size": _nullable("string"),
                },
                "required": ["name", "brand", "ean", "lot", "best_before", "package_size"],
                "additionalProperties": False,
            },
        },
        "chains": {"type": "array", "items": {"type": "string"}},
        "is_official_source": {"type": "boolean"},
    },
    "required": ["relevant", "kind", "reason", "products", "chains", "is_official_source"],
    "additionalProperties": False,
}

DRAFT_SCHEMA = {
    "type": "object",
    "properties": {
        "skip": {"type": "boolean"},
        "skip_reason": _nullable("string"),
        "duplicate_of": _nullable("integer"),
        "kind": {"type": "string", "enum": KINDS},
        "severity": {"type": "string", "enum": ["HIGH", "INFO"]},
        "title": {"type": "string"},
        "body": {"type": "string"},
        "valid_until": _nullable("string"),
        "links": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "product_id": _nullable("integer"),
                    "chain_id": _nullable("integer"),
                    "lot_text": _nullable("string"),
                    "confidence": {"type": "number"},
                    "reason": {"type": "string"},
                },
                "required": ["product_id", "chain_id", "lot_text", "confidence", "reason"],
                "additionalProperties": False,
            },
        },
        "unmatched": {"type": "array", "items": {"type": "string"}},
        "moderator_note": {"type": "string"},
    },
    "required": ["skip", "skip_reason", "duplicate_of", "kind", "severity", "title", "body", "valid_until",
                 "links", "unmatched", "moderator_note"],
    "additionalProperties": False,
}


class ModelRefused(RuntimeError):
    """Model (i záložní) odmítl — položka se přeskočí, běh pokračuje."""


@dataclass
class Usage:
    tokens: dict = field(default_factory=dict)

    def add(self, model: str, usage) -> None:
        entry = self.tokens.setdefault(model, [0, 0])
        entry[0] += (usage.input_tokens or 0) + (getattr(usage, "cache_read_input_tokens", 0) or 0) \
            + (getattr(usage, "cache_creation_input_tokens", 0) or 0)
        entry[1] += usage.output_tokens or 0

    def cost_usd(self) -> float:
        total = 0.0
        for model, (inp, out) in self.tokens.items():
            price_in, price_out = PRICES.get(model, (0.0, 0.0))
            total += inp / 1e6 * price_in + out / 1e6 * price_out
        return total

    def summary(self) -> str:
        parts = [f"{m}: {i} vstup / {o} výstup" for m, (i, o) in self.tokens.items()]
        return "; ".join(parts) + f" — odhad {self.cost_usd():.4f} USD"


def _json_text(response) -> dict:
    if response.stop_reason == "refusal":
        raise ModelRefused(getattr(response.stop_details, "category", None) or "refusal")
    if response.stop_reason == "max_tokens":
        raise RuntimeError("Odpověď modelu se nevešla do max_tokens")
    text = next(block.text for block in response.content if block.type == "text")
    return json.loads(text)


class Llm:
    def __init__(self, client: anthropic.Anthropic | None = None) -> None:
        self.client = client or anthropic.Anthropic()
        self.usage = Usage()
        self.triage_prompt = (PROMPTS / "triage.md").read_text(encoding="utf-8")
        self.draft_prompt = (PROMPTS / "draft.md").read_text(encoding="utf-8")

    def triage(self, article: str) -> dict:
        response = self.client.messages.create(
            model=TRIAGE_MODEL,
            max_tokens=2000,
            system=self.triage_prompt,
            output_config={"effort": "low", "format": {"type": "json_schema", "schema": TRIAGE_SCHEMA}},
            messages=[{"role": "user", "content": article}],
        )
        self.usage.add(TRIAGE_MODEL, response.usage)
        return _json_text(response)

    def draft(self, article: str, triage: dict, candidates: dict, recent: list[dict], today: str) -> dict:
        content = "\n\n".join([
            article,
            "<trideni>\n" + json.dumps(triage, ensure_ascii=False, indent=1) + "\n</trideni>",
            "<kandidati>\n" + json.dumps(candidates, ensure_ascii=False, indent=1) + "\n</kandidati>",
            "<nedavna>\n" + json.dumps(recent, ensure_ascii=False, indent=1) + "\n</nedavna>",
            f"<dnes>{today}</dnes>",
        ])
        # Záložní model při odmítnutí (server-side fallback) — u zpráv o nebezpečných látkách
        # v potravinách může bezpečnostní klasifikátor zareagovat planě.
        response = self.client.beta.messages.create(
            model=DRAFT_MODEL,
            max_tokens=8000,
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            system=self.draft_prompt,
            output_config={"effort": "medium", "format": {"type": "json_schema", "schema": DRAFT_SCHEMA}},
            messages=[{"role": "user", "content": content}],
        )
        self.usage.add(response.model or DRAFT_MODEL, response.usage)
        return _json_text(response)
