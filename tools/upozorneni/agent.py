"""Agent upozornění ke zboží — jeden běh denně (cron na VPS). docs/upozorneni.md.

Postup: zdroje (RSS) → co server ještě neviděl → třídění (Haiku) → u relevantních kandidáti
z katalogu → návrh (Sonnet) → POST návrhu. Agent NIC nezveřejňuje — návrh čeká na moderátora
na webu (/moderation, „Upozornění").

    python3 agent.py                     # běžný denní běh
    python3 agent.py --dry-run           # nic nezapisuje na server, návrhy jen vypíše
    python3 agent.py --url URL --source TN_NOVA   # jeden konkrétní článek (i už viděný)
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import sys
from datetime import date, datetime, timezone
from pathlib import Path

import feeds
from api import ApiError, NoticeApi

log = logging.getLogger("upozorneni")

HERE = Path(__file__).resolve().parent
MAX_ITEMS_PER_RUN = 150
MAX_DRAFTS_PER_RUN = 10
MAX_AGE_DAYS = 14
MAX_PRODUCTS_FOR_LOOKUP = 5


def load_sources(path: Path = HERE / "sources.json") -> list[dict]:
    return json.loads(path.read_text(encoding="utf-8"))["sources"]


def collect(sources: list[dict], now: datetime, fetcher=feeds.fetch) -> list[feeds.Item]:
    """Položky ze všech zdrojů po předfiltru a filtru stáří. Výpadek jednoho zdroje běh neshodí."""
    items: list[feeds.Item] = []
    for source in sources:
        try:
            parsed = feeds.parse_feed(fetcher(source["url"]), source)
        except Exception as error:  # noqa: BLE001 — zdroj mimo provoz nesmí zastavit ostatní
            log.warning("Zdroj %s nejde načíst: %s", source["id"], error)
            continue
        kept = [i for i in parsed if i.url and feeds.is_recent(i, now, MAX_AGE_DAYS)
                and (not source.get("prefilter") or feeds.passes_prefilter(i))]
        log.info("Zdroj %s: %d položek, po filtru %d", source["id"], len(parsed), len(kept))
        items.extend(kept)
    return items


def candidates_for(api: NoticeApi, triage: dict) -> dict:
    """Kandidáti z katalogu ke zboží z třídění — EAN přesně, jinak značka + název."""
    products: dict[int, dict] = {}
    chains: list[dict] = []
    for product in triage.get("products", [])[:MAX_PRODUCTS_FOR_LOOKUP]:
        query = " ".join(p for p in (product.get("brand"), product.get("name")) if p)
        response = api.candidates(ean=product.get("ean"), query=query or None)
        chains = response.get("chains", chains)
        for candidate in response.get("products", []):
            products.setdefault(candidate["id"], candidate)
    if not chains:
        chains = api.candidates().get("chains", [])
    return {"products": list(products.values()), "chains": chains}


# ProductNoticeService.MAX_LOT — delší šarži server odmítne (400), neořízne.
MAX_LOT = 300


def draft_payload(item: feeds.Item, draft: dict, candidates: dict) -> dict:
    """Návrh modelu → tělo POST /drafts. Vazbu mimo vrácené kandidáty zahodí už tady
    (server ji ověřuje znovu — model smí navrhnout jen zboží, které katalog vrátil)."""
    product_ids = {c["id"] for c in candidates.get("products", [])}
    chain_ids = {c["id"] for c in candidates.get("chains", [])}
    links = []
    too_long_lots = []
    for link in draft.get("links", []):
        product_id, chain_id = link.get("product_id"), link.get("chain_id")
        if product_id is not None and product_id not in product_ids:
            continue
        if chain_id is not None and chain_id not in chain_ids:
            continue
        if product_id is None and chain_id is None:
            continue
        lot_text = (link.get("lot_text") or "").strip() or None
        if lot_text is not None and len(lot_text) > MAX_LOT:
            # Server by celý návrh odmítl (400) a po opakovaném selhání by se stažení ztratilo.
            # Bez šarže vazba platí na celé zboží — širší rozsah, moderátor ji doplní ze zdroje.
            too_long_lots.append(len(lot_text))
            lot_text = None
        links.append({
            "productId": product_id, "chainId": chain_id, "lotText": lot_text,
            "confidence": link.get("confidence"), "reason": link.get("reason"),
        })
    note = draft.get("moderator_note") or ""
    if too_long_lots:
        note = (note + "\n" if note else "") + (
            f"Šarže delší než {MAX_LOT} znaků se vynechala (vazeb: {len(too_long_lots)}) — doplň ji ze zdroje.")
    if draft.get("unmatched"):
        note = (note + "\n" if note else "") + "Nenalezeno v katalogu: " + "; ".join(draft["unmatched"])
    return {
        "kind": draft["kind"],
        "severity": draft["severity"],
        "title": draft["title"],
        "body": draft["body"],
        "sourceUrl": item.url,
        "sourceName": item.source_name,
        "sourcePublishedAt": item.published_date(),
        "validUntil": _valid_date(draft.get("valid_until")),
        "moderatorNote": note or None,
        "items": [{"source": item.source, "url": item.url, "contentHash": item.content_hash, "title": item.title}],
        "links": links,
    }


def recent_entry(payload: dict, draft_id, now: datetime) -> dict:
    """Návrh z tohoto běhu ve tvaru GET /recent — další článek o téže události ho musí vidět."""
    links = payload.get("links", [])
    return {
        "id": draft_id, "kind": payload["kind"], "status": "DRAFT", "title": payload["title"],
        "sourceUrl": payload["sourceUrl"], "createdAt": now.isoformat(),
        "productIds": [link["productId"] for link in links if link.get("productId") is not None],
        "chainIds": [link["chainId"] for link in links if link.get("chainId") is not None],
    }


def seen_entry(item: feeds.Item) -> dict:
    """Položka pro POST /items/seen — i s textem a datem, ať ji jde zpracovat z /items/pending,
    až z feedu vypadne."""
    return {"source": item.source, "url": item.url, "contentHash": item.content_hash, "title": item.title[:500],
            "text": item.text, "publishedAt": item.published.isoformat() if item.published else None}


def pending_items(pending: list[dict], current: dict, sources: list[dict]) -> list[feeds.Item]:
    """Nezpracované položky ze serveru → Item. Položka ještě ve feedu se vezme z něj, jinak se
    složí z uloženého textu s PŮVODNÍM otiskem (processed/failed ji podle něj musí najít)."""
    sources_by_id = {s["id"]: s for s in sources}
    items: list[feeds.Item] = []
    for entry in pending:
        key = (entry["url"], entry["contentHash"])
        if key in current:
            items.append(current[key])
            continue
        source = sources_by_id.get(entry.get("source"))
        if source is None:
            # Zdroj vyřazený ze sources.json (nebo běh jen s --source) — položka zůstane otevřená.
            continue
        items.append(feeds.Item(
            source=source["id"], source_name=source["name"], official=bool(source.get("official")),
            url=entry["url"], title=entry.get("title") or "", text=entry.get("text") or "",
            published=_parse_datetime(entry.get("publishedAt")), content_hash=entry["contentHash"]))
    return items


def _parse_datetime(value: str | None) -> datetime | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None
    return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)


def _valid_date(value: str | None) -> str | None:
    if not value:
        return None
    try:
        return date.fromisoformat(value).isoformat()
    except ValueError:
        return None


def run(api: NoticeApi, llm, sources: list[dict], dry_run: bool = False, only_url: str | None = None,
        fetcher=feeds.fetch, now: datetime | None = None) -> dict:
    now = now or datetime.now(timezone.utc)
    stats = {"items": 0, "relevant": 0, "drafts": 0, "duplicates": 0, "skipped": 0, "errors": 0}

    if only_url:
        if len(sources) != 1:
            raise ValueError("--url potřebuje právě jeden zdroj (--source), jinak by článek dostal cizí zdroj")
        source = sources[0]
        text = feeds.detail_text(only_url, fetcher)
        items = [feeds.Item(source=source["id"], source_name=source["name"], official=bool(source.get("official")),
                            url=only_url, title="", text=text, published=None)]
    else:
        items = collect(sources, now, fetcher)
        if not dry_run:
            api.seen([seen_entry(i) for i in items])
            # Ze serveru, ne z feedu: odložená položka (strop návrhů, 429, chyba) mezitím mohla
            # z RSS vypadnout nebo zestárnout přes MAX_AGE_DAYS — a pořád čeká na zpracování.
            items = pending_items(api.pending(), {(i.url, i.content_hash): i for i in items}, sources)
        # Úřední zdroje napřed — když strop běhu nestačí, ať zbude zpravodajství, ne úřady.
        items.sort(key=lambda i: not i.official)
        if len(items) > MAX_ITEMS_PER_RUN:
            log.warning("Nových položek je %d, zpracuje se jen %d — zbytek přijde v příštím běhu",
                        len(items), MAX_ITEMS_PER_RUN)
            items = items[:MAX_ITEMS_PER_RUN]

    # Server položku vrací ze seen, dokud ji agent neuzavře — návrh ji uzavře sám, ostatní konce
    # (irelevantní, přeskočená, duplicitní) se hlásí tady. Strop návrhů za běh ani denní strop
    # serveru (429) položku neuzavírá: přijde znovu v dalším běhu.
    reports = not dry_run and not only_url

    def close(item: feeds.Item) -> None:
        if reports:
            api.processed(item.url, item.content_hash)

    def report_failure(item: feeds.Item) -> None:
        if not reports:
            return
        try:
            api.failed(item.url, item.content_hash)
        except Exception as error:  # noqa: BLE001 — bez hlášení přijde položka znovu, nic se neztratí
            log.warning("Selhání %s nejde nahlásit: %s", item.url, error)

    recent = None
    sources_by_id = {s["id"]: s for s in sources}
    for item in items:
        stats["items"] += 1
        try:
            source = sources_by_id.get(item.source, {})
            if source.get("fetch_detail") and not only_url:
                try:
                    detail = feeds.detail_text(item.url, fetcher)
                    if len(detail) > len(item.text):
                        item.text = detail
                except Exception as error:  # noqa: BLE001 — bez detailu stačí text z RSS
                    log.info("Detail %s nejde stáhnout: %s", item.url, error)
            article = feeds.article_block(item.title, item.text, item.source_name, item.url, item.published_date())
            triage = llm.triage(article)
            if not dry_run and not only_url:
                api.triage(item.url, item.content_hash, triage)
            if not triage.get("relevant") or triage.get("kind") == "NONE":
                close(item)
                continue
            stats["relevant"] += 1
            if stats["drafts"] >= MAX_DRAFTS_PER_RUN:
                log.warning("Strop %d návrhů za běh — %s přijde v příštím běhu", MAX_DRAFTS_PER_RUN, item.url)
                continue
            if recent is None:
                recent = api.recent(60)
            candidates = candidates_for(api, triage)
            draft = llm.draft(article, triage, candidates, recent, now.date().isoformat())
            if draft.get("skip"):
                stats["skipped"] += 1
                log.info("Přeskočeno %s: %s", item.url, draft.get("skip_reason"))
                close(item)
                continue
            if draft.get("duplicate_of"):
                stats["duplicates"] += 1
                log.info("Duplicita %s k upozornění %s", item.url, draft["duplicate_of"])
                close(item)
                continue
            payload = draft_payload(item, draft, candidates)
            draft_id = None
            if dry_run:
                print(json.dumps(payload, ensure_ascii=False, indent=2))
            else:
                response = api.draft(payload)
                draft_id = response.get("id")
                log.info("Návrh %s (%d vazeb, %d zahozeno): %s", draft_id, response.get("links", 0),
                         response.get("droppedLinks", 0), payload["title"])
            # Úřady vydávají totéž stažení týž den — druhý článek musí vidět i návrh z tohoto běhu.
            recent.insert(0, recent_entry(payload, draft_id, now))
            stats["drafts"] += 1
        except ApiError as error:
            stats["errors"] += 1
            log.error("Server odmítl %s: %s", item.url, error)
            if error.status == 429:
                log.warning("Denní strop návrhů — %d položek přijde v dalším běhu",
                            len(items) - stats["items"] + 1)
                break
            report_failure(item)
        except Exception as error:  # noqa: BLE001 — jedna položka nesmí shodit celý běh
            stats["errors"] += 1
            log.error("Položka %s selhala: %s", item.url, error)
            report_failure(item)
    return stats


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dry-run", action="store_true", help="nic nezapisovat na server, návrhy vypsat")
    parser.add_argument("--url", help="zpracovat jen tenhle článek (i už viděný)")
    parser.add_argument("--source", help="id zdroje ze sources.json (s --url: odkud článek je)")
    args = parser.parse_args(argv)
    if args.url and not args.source:
        parser.error("--url vyžaduje --source (odkud článek je — jinak by dostal cizí zdroj)")
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")

    base_url = os.environ.get("KC_API_URL", "http://localhost:8080")
    token = os.environ.get("KC_NOTICE_TOKEN")
    if not token:
        print("Chybí KC_NOTICE_TOKEN (token se scope NOTICE_AGENT, README.md)", file=sys.stderr)
        return 2
    sources = load_sources()
    if args.source:
        sources = [s for s in sources if s["id"] == args.source]
        if not sources:
            print(f"Neznámý zdroj {args.source}", file=sys.stderr)
            return 2

    from llm import Llm  # noqa: PLC0415 — import až tady, ať testy parserů nepotřebují SDK

    llm = Llm()
    stats = run(NoticeApi(base_url, token), llm, sources, dry_run=args.dry_run, only_url=args.url)
    log.info("Hotovo: %s; %s", stats, llm.usage.summary())
    return 1 if stats["errors"] and not stats["drafts"] and stats["errors"] == stats["items"] else 0


if __name__ == "__main__":
    sys.exit(main())
