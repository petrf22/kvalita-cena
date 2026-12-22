"""Denní agent nálezů ke zboží — vadné zboží a výsledky testů (docs/upozorneni.md, README.md).

Postup jednoho běhu (systemd timer každých 15 minut s `--scheduled`: běh začne jednou denně,
a jen v okně mimo špičku poskytovatele modelu — offpeak.py, README.md „Běh mimo špičku"):

1. Sběr ze zdrojů (sources/, bez modelu). Každý zdroj zvlášť, chyba jednoho běh nezastaví.
2. Co server ještě neviděl (`/items/seen`) a co čeká z minulých běhů (`/items/pending`) —
   agent je bezstavový, idempotenci a kurzory drží server. Prvotní načtení od
   `backfillSince` (konfigurace serveru, přebije KC_BACKFILL_SINCE) jde po dávkách.
3. Model (`claude -p`, llm.py) v dávkách: extrakce, krátké shrnutí ve všech jazycích appky.
   Nevalidní výstup se zahodí, položka se nahlásí jako selhání a zkusí se znovu.
4. Nálezy na server (`/findings`). Rozhodnutí o zveřejnění, vazbě a založení zboží dělá
   server podle pravidel (úřední zdroj + EAN ověřený proti textu zdroje).
5. Výsledky testů přes web search (nejvýš KC_MAX_SEARCHES hledání) — jdou vždy do fronty.

    python3 agent.py                  # denní běh
    python3 agent.py --dry-run        # vše zpracuje a vypíše, nic nezapíše ani nezveřejní
    python3 agent.py --source RASFF   # jen vybrané zdroje (lze opakovat)
    python3 agent.py --scheduled      # z timeru: jen mimo špičku a nejvýš jednou za den (UTC)
"""

from __future__ import annotations

import argparse
import hashlib
import json
import logging
import os
import subprocess
import sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import feeds
from api import ApiError, NoticeApi
from offpeak import OffPeak, OffPeakConfigError
from sources import MODULES, RawItem
from sources import safety_gate

log = logging.getLogger("upozorneni")

HERE = Path(__file__).resolve().parent
WEB_SOURCE = "WEB_TESTS"
# Kurzor s datem (UTC) posledního naplánovaného běhu — agent je bezstavový, „už dnes běžel"
# drží server stejně jako kurzory zdrojů.
RUN_CURSOR = "RUN"

# Spotřebitelské testovací organizace podle jazyků appky (ověřeno 2026-12-16, README.md).
TEST_ORGANIZATIONS = [
    "dTest (CZ, dtest.cz)",
    "Stiftung Warentest (DE, test.de)",
    "ÖKO-TEST (DE, oekotest.de)",
    "VKI / Konsument (AT, konsument.at)",
    "Which? (UK, which.co.uk)",
    "Federacja Konsumentów / Fundacja Konsumentów (PL)",
    "dTest a české/slovenské testy publikované pro SK (SK nemá vlastní testovací organizaci)",
]


def env_int(name: str, default: int) -> int:
    try:
        return int(os.environ.get(name, default))
    except ValueError:
        return default


def load_sources(path: Path = HERE / "sources.json") -> list[dict]:
    return json.loads(path.read_text(encoding="utf-8"))["sources"]


def collect(sources: list[dict], cursors: dict[str, str], since: date, now: datetime,
            fetcher=feeds.fetch) -> tuple[list[RawItem], dict[str, str], list[str]]:
    """Položky ze všech zdrojů + nové kurzory + seznam zdrojů, které selhaly."""
    items: list[RawItem] = []
    new_cursors: dict[str, str] = {}
    failed: list[str] = []
    for source in sources:
        module = MODULES.get(source.get("module", "rss"))
        if module is None:
            log.error("Zdroj %s: neznámý modul %s", source["id"], source.get("module"))
            failed.append(source["id"])
            continue
        param = source.get("max_reports", 4) if module is safety_gate else env_int("KC_MAX_AGE_DAYS", 30)
        try:
            found, cursor = module.fetch_items(source, cursors.get(source["id"]), since, fetcher, param, now)
        except Exception as error:  # noqa: BLE001 — zdroj mimo provoz nesmí zastavit ostatní
            log.error("Zdroj %s selhal: %s", source["id"], error)
            failed.append(source["id"])
            continue
        log.info("Zdroj %s: %d položek", source["id"], len(found))
        items.extend(found)
        if cursor and cursor != cursors.get(source["id"]):
            new_cursors[source["id"]] = cursor
    return items, new_cursors, failed


def seen_entry(item: RawItem) -> dict:
    return {"source": item.source, "url": item.url, "contentHash": item.content_hash, "title": item.title[:500],
            "text": item.text, "publishedAt": item.published.isoformat() if item.published else None,
            "sourceKey": item.source_key, "country": item.country,
            "content": json.dumps(item.structured, ensure_ascii=False) if item.structured else None,
            "backfill": item.backfill}


def from_pending(entry: dict, current: dict, sources_by_id: dict) -> RawItem | None:
    """Nezpracovaná položka ze serveru → RawItem s PŮVODNÍM otiskem (processed/failed ji podle
    něj najdou). Položka ještě ve feedu se vezme z něj."""
    key = (entry["url"], entry["contentHash"])
    if key in current:
        return current[key]
    source = sources_by_id.get(entry.get("source"))
    if source is None:
        return None
    published = None
    if entry.get("publishedAt"):
        try:
            published = datetime.fromisoformat(entry["publishedAt"].replace("Z", "+00:00"))
        except ValueError:
            published = None
    structured = json.loads(entry["content"]) if entry.get("content") else None
    return RawItem(source=source["id"], source_name=source["name"], official=bool(source.get("official")),
                   country=entry.get("country") or source.get("country"), lang=source.get("lang"),
                   url=entry["url"], title=entry.get("title") or "", text=entry.get("text") or "",
                   published=published, source_key=entry.get("sourceKey") or entry["url"], structured=structured,
                   backfill=bool(entry.get("backfill")), content_hash=entry["contentHash"])


def select_for_run(items: list[RawItem], max_items: int, now: datetime) -> list[RawItem]:
    """Strop položek za běh: čerstvé a úřední napřed, ale prvotní načtení (backfill) má
    vyhrazenou aspoň čtvrtinu stropu — jinak by ho běžný denní objem nepustil na řadu."""
    order = lambda i: (not i.official, i.published or now)  # noqa: E731
    fresh = sorted((i for i in items if not i.backfill), key=order)
    backfill = sorted((i for i in items if i.backfill), key=lambda i: i.published or now)
    if len(fresh) + len(backfill) <= max_items:
        return fresh + backfill
    reserved = min(len(backfill), max(max_items // 4, max_items - len(fresh)))
    selected = fresh[:max_items - reserved] + backfill[:reserved]
    log.warning("Ke zpracování %d položek (%d z prvotního načtení), v tomto běhu %d — zbytek v dalších dnech",
                len(items), len(backfill), len(selected))
    return selected


def kind_of(record: dict, official: bool) -> tuple[str, str]:
    """Typ ze schématu zadání → druh a závažnost upozornění (docs/upozorneni.md, „Druhy")."""
    typ = record.get("typ")
    if not official:
        return ("TEST_NEGATIVE" if typ == "vada" else "TEST_POSITIVE"), "INFO"
    if typ == "vada":
        if record.get("stazeni_z_trhu"):
            return "RECALL", "HIGH" if record.get("vazne_riziko") else "INFO"
        return "AUTHORITY_FINDING", "INFO"
    return "AWARD", "INFO"


def _subject(product: dict, lots: bool = True) -> dict:
    # Šarže celé — přetečení limitu vazby řeší server (vazba na celé zboží a poznámka
    # moderátorovi). Oříznutý seznam by server vzal za úplný a zveřejnil užší rozsah stažení.
    return {"name": product.get("nazev") or None, "brand": product.get("znacka") or None,
            "model": product.get("model") or None, "eans": list(product.get("ean") or []),
            "lotText": (product.get("sarze") or None) if lots else None}


def subjects_of(record: dict) -> list[dict]:
    """Výrobky položky, každý s vlastními EAN a šaržemi (`vyrobky`). Bez nich jeden výrobek
    z polí záznamu. EAN ze záznamu, který žádný výrobek neuvádí, se nezahodí, ale nedostane
    šarži — nevíme, ke které patří, takže vazba bude na celé zboží (širší, ne užší varování)."""
    products = [p for p in record.get("vyrobky") or []
                if isinstance(p, dict) and any(p.get(k) for k in ("nazev", "znacka", "model", "ean"))]
    if not products:
        return [_subject(record)]
    subjects = [_subject(p) for p in products]
    covered = {e for p in products for e in p.get("ean") or []}
    rest = [e for e in record.get("ean") or [] if e not in covered]
    if rest:
        subjects.append(_subject({**record, "ean": rest}, lots=False))
    return subjects


def build_finding(item: RawItem, record: dict, languages: list[str], categories: list[str]) -> dict:
    official = item.official
    kind, severity = kind_of(record, official)
    subjects = subjects_of(record)
    category = record.get("kategorie") if record.get("kategorie") in categories else None
    if item.source == "SAFETY_GATE" and item.structured:
        # Fakta ze strukturovaných polí zdroje mají přednost před modelem.
        facts = safety_gate.facts(item)
        kind, severity = facts["kind"], facts["severity"]
        subjects = facts["subjects"]
        category = facts["categorySlug"] or category
    texts = {lang: {"title": record["titulek"][lang], "body": record["kratke_shrnuti"][lang]} for lang in languages}
    return {
        "source": item.source, "sourceKey": item.source_key, "kind": kind, "severity": severity,
        "country": item.country or record.get("zeme_zdroje"), "sourceLang": item.lang or record.get("jazyk_zdroje"),
        "sourceUrl": item.url, "sourceName": item.source_name, "sourcePublishedAt": item.published_date(),
        "confidence": record.get("jistota"), "categorySlug": category, "texts": texts, "subjects": subjects,
        "evidence": item.evidence(),
        "items": [{"source": item.source, "url": item.url, "contentHash": item.content_hash, "title": item.title}],
    }


def web_finding(record: dict, languages: list[str], categories: list[str]) -> dict:
    """Výsledek testu z web search. Bez textu stránky nemá server proti čemu EAN ověřit, takže
    nález z webu může zboží navrhnout jen podle názvu — a vždy jde do fronty moderátora."""
    url = record["url_zdroje"]
    key = hashlib.sha256((url + "\0" + record.get("nazev", "")).encode("utf-8")).hexdigest()[:40]
    item = RawItem(source=WEB_SOURCE, source_name="Výsledky testů (web)", official=False,
                   country=record.get("zeme_zdroje") or None, lang=record.get("jazyk_zdroje") or None, url=url,
                   title=record.get("nazev", ""), text="", published=_date(record.get("datum")), source_key=key)
    finding = build_finding(item, record, languages, categories)
    finding["evidence"] = ""
    finding["items"] = []
    return finding


def _date(value: str | None) -> datetime | None:
    try:
        return datetime.fromisoformat(value).replace(tzinfo=timezone.utc) if value else None
    except ValueError:
        return None


class Summary:
    def __init__(self) -> None:
        self.by_country: Counter = Counter()
        self.outcomes: Counter = Counter()
        self.created: list[dict] = []
        self.linked: list[dict] = []
        self.unlinked: list[str] = []
        self.queued: list[str] = []
        self.rejected_eans = 0
        self.irrelevant = 0
        self.invalid = 0
        self.deferred = 0
        self.failed_sources: list[str] = []
        self.items = 0

    def add(self, finding: dict, result: dict) -> None:
        self.by_country[finding.get("country") or "?"] += 1
        outcome = result.get("outcome") or "?"
        self.outcomes[outcome] += 1
        label = f'{finding["source"]} {finding["sourceKey"]}: {finding["texts"].get("cs", next(iter(finding["texts"].values())))["title"]}'
        self.created.extend({"gtin": p.get("gtin"), "name": p.get("name"), "finding": label}
                            for p in result.get("createdProducts") or [])
        if result.get("confirmedProductIds"):
            self.linked.append({"finding": label, "products": result["confirmedProductIds"]})
        if outcome == "PUBLISHED_UNLINKED":
            self.unlinked.append(label)
        if outcome == "QUEUED" or (result.get("suggestedLinks") or 0) > 0:
            self.queued.append(label + (f' ({result["suggestedLinks"]} navržených vazeb)'
                                        if result.get("suggestedLinks") else ""))
        self.rejected_eans += len(result.get("rejectedEans") or [])

    def report(self, usage: dict, dry_run: bool) -> str:
        lines = [f"=== Souhrn běhu{' (DRY-RUN, nic nezapsáno)' if dry_run else ''} ===",
                 f"Položek ke zpracování: {self.items}, irelevantních: {self.irrelevant}, nevalidní výstup: {self.invalid}, "
                 f"odloženo bez textu: {self.deferred}",
                 "Nálezy podle zemí: " + ", ".join(f"{k} {v}" for k, v in sorted(self.by_country.items())),
                 "Výsledky: " + ", ".join(f"{k} {v}" for k, v in sorted(self.outcomes.items())),
                 f"Nové zboží ({len(self.created)}):"]
        lines += [f"  + {c['gtin']} {c['name'] or '(název z Open Food Facts)'} ← {c['finding']}" for c in self.created[:50]]
        lines.append(f"Spárováno se zbožím ({len(self.linked)}):")
        lines += [f"  = {item['finding']} → {item['products']}" for item in self.linked[:50]]
        lines.append(f"Zveřejněno bez vazby na zboží ({len(self.unlinked)}):")
        lines += [f"  ! {label}" for label in self.unlinked[:50]]
        lines.append(f"Fronta ke schválení ({len(self.queued)}):")
        lines += [f"  ? {label}" for label in self.queued[:50]]
        lines.append(f"Zahozené EAN (zdroj je neuvádí / neplatné): {self.rejected_eans}")
        if self.failed_sources:
            lines.append("Zdroje se selháním: " + ", ".join(self.failed_sources))
        lines.append("Model: " + json.dumps(usage, ensure_ascii=False))
        return "\n".join(lines)


def run(api: NoticeApi, llm, sources: list[dict], dry_run: bool = False, tests: bool = True,
        fetcher=feeds.fetch, now: datetime | None = None) -> Summary:
    now = now or datetime.now(timezone.utc)
    summary = Summary()
    config = api.config()
    languages = config.get("languages") or ["cs", "sk", "en", "pl", "de"]
    categories = config.get("rootCategories") or []
    since_value = os.environ.get("KC_BACKFILL_SINCE") or config.get("backfillSince") or "2026-01-01"
    since = date.fromisoformat(since_value)
    cursors = api.cursors()

    collected, new_cursors, failed = collect(sources, cursors, since, now, fetcher)
    summary.failed_sources = failed
    sources_by_id = {s["id"]: s for s in sources}
    if dry_run:
        items = collected
    else:
        api.seen([seen_entry(i) for i in collected])
        # Kurzor až po zápisu na server — selhaný běh pokračuje další den odtud.
        for source_id, cursor in new_cursors.items():
            api.save_cursor(source_id, cursor)
        current = {(i.url, i.content_hash): i for i in collected}
        wanted = {s["id"] for s in sources}
        items = [i for i in (from_pending(e, current, sources_by_id) for e in api.pending())
                 if i is not None and i.source in wanted]
    items = select_for_run(items, env_int("KC_MAX_ITEMS_PER_RUN", 200), now)
    summary.items = len(items)

    ready: list[RawItem] = []
    for item in items:
        source = sources_by_id.get(item.source, {})
        if source.get("fetch_detail") and len(item.text) < 3000:
            try:
                detail = feeds.detail_text(item.url, fetcher)
                if len(detail) > len(item.text):
                    item.text = detail
            except Exception as error:  # noqa: BLE001 — bez detailu stačí text z RSS, pokud nějaký je
                log.info("Detail %s nejde stáhnout: %s", item.url, error)
        if not item.text.strip() and not item.structured:
            # Položka z výpisu HTML (AGES, GIS) má jen titulek, často kus URL. Model by ji
            # označil za irelevantní nebo z ní udělal úřední nález bez EAN a šarže — obojí ji
            # trvale uzavře. Nenahlásí se nic: zůstane v /items/pending a detail se zkusí znovu.
            log.warning("Položka %s %s bez textu (detail nedostupný) — odloženo na další běh",
                        item.source, item.url)
            summary.deferred += 1
            continue
        ready.append(item)
    items = ready

    findings: list[tuple[dict, RawItem | None]] = []
    batch = max(1, env_int("KC_LLM_BATCH", 8))
    chunks = [items[start:start + batch] for start in range(0, len(items), batch)]

    def extract(chunk):
        try:
            return llm.extract(chunk, languages, categories, max_turns=env_int("KC_MAX_TURNS", 2))
        except Exception as error:  # noqa: BLE001 — výpadek modelu: položky přijdou znovu další den
            log.error("Model selhal u dávky %d položek: %s", len(chunk), error)
            return {}, {f"i{i}": str(error) for i in range(len(chunk))}

    # Dávky souběžně (KC_LLM_PARALLEL) — jedno volání generuje shrnutí v pěti jazycích a trvá
    # desítky sekund; DeepSeek souběžnost neomezuje tak, aby to vadilo.
    with ThreadPoolExecutor(max_workers=max(1, env_int("KC_LLM_PARALLEL", 3))) as pool:
        outputs = list(pool.map(extract, chunks))
    for chunk, (valid, errors) in zip(chunks, outputs):
        for index, item in enumerate(chunk):
            rid = f"i{index}"
            record = valid.get(rid)
            if record is None:
                summary.invalid += 1
                log.warning("Nevalidní výstup pro %s %s: %s — zahozeno", item.source, item.source_key,
                            errors.get(rid))
                if not dry_run:
                    _report(api.failed, item)
                continue
            if not record.get("relevantni"):
                summary.irrelevant += 1
                if not dry_run:
                    _report(api.processed, item)
                continue
            findings.append((build_finding(item, record, languages, categories), item))

    web_cursor = None
    if tests and env_int("KC_MAX_SEARCHES", 10) > 0:
        web, web_cursor = web_tests(llm, cursors, languages, categories, now)
        findings.extend((f, None) for f in web)

    web_saved = web_cursor is not None
    if findings:
        try:
            results = api.findings([f for f, _ in findings], dry_run=dry_run)
        except ApiError as error:
            log.error("Server nálezy odmítl: %s", error)
            results = []
        if len(results) != len(findings):
            web_saved = False
        for (finding, item), result in zip(findings, results):
            if item is None and result.get("outcome") == "ERROR":
                web_saved = False
            if result.get("outcome") == "ERROR":
                log.error("Nález %s %s odmítnut: %s", finding["source"], finding["sourceKey"], result.get("error"))
                if item is not None and not dry_run and result.get("error") != "DAILY_DRAFT_LIMIT":
                    _report(api.failed, item)
                continue
            summary.add(finding, result)
            if dry_run:
                print(json.dumps({"finding": {k: finding[k] for k in ("source", "sourceKey", "kind", "country",
                                                                       "categorySlug", "subjects", "sourceUrl")},
                                  "texts_cs": finding["texts"].get("cs"), "result": result},
                                 ensure_ascii=False))
    # Kurzor webových testů až po uložení všech výsledků — na rozdíl od RSS nemají položky
    # v /items/pending, takže selhaný zápis nebo DAILY_DRAFT_LIMIT by je při posunutém kurzoru
    # ztratil. Další běh je najde znovu (duplicitní nález server vrátí jako DUPLICATE).
    if web_saved and not dry_run:
        api.save_cursor(WEB_SOURCE, web_cursor)
    elif web_cursor is not None and not dry_run:
        log.warning("Výsledky testů se neuložily všechny — kurzor %s zůstává", WEB_SOURCE)
    return summary


def web_tests(llm, cursors: dict, languages: list[str], categories: list[str],
              now: datetime) -> tuple[list[dict], str | None]:
    """Fáze 2: nové výsledky testů od posledního běhu (kurzor WEB_TESTS, jinak 30 dní). Vrací
    nálezy a nový kurzor — uloží ho až run(), když server přijme všechny výsledky."""
    since = cursors.get(WEB_SOURCE) or (now.date() - timedelta(days=30)).isoformat()
    try:
        records, errors = llm.search_tests(TEST_ORGANIZATIONS, since, languages, categories,
                                           max_searches=env_int("KC_MAX_SEARCHES", 10))
    except Exception as error:  # noqa: BLE001 — testy jsou doplněk, úřední nálezy už jsou hotové
        log.error("Hledání výsledků testů selhalo: %s", error)
        return [], None
    for problem in errors:
        log.warning("Nevalidní výsledek testu zahozen: %s", problem)
    return [web_finding(r, languages, categories) for r in records], now.date().isoformat()


def scheduled_skip(api: NoticeApi, environ, now: datetime) -> str | None:
    """Důvod, proč naplánovaný běh teď nezačne, jinak None. Okno se kontroluje dřív než
    server — tik mimo okno nic nevolá."""
    offpeak = OffPeak.from_env(environ)
    if offpeak is not None and not offpeak.allows(now):
        upcoming = offpeak.next_start(now)
        if upcoming is None:
            log.error("Do oken mimo špičku (%s) po odkladu %d a před rezervou %d min nepadne žádný "
                      "tik timeru (po %d min) — naplánovaný běh nezačne nikdy", offpeak.describe(),
                      offpeak.start_delay, offpeak.end_margin, offpeak.tick)
        return ("mimo povolené okno (" + offpeak.describe() + f", odklad {offpeak.start_delay} min, "
                f"rezerva {offpeak.end_margin} min); nejbližší start "
                + (upcoming.strftime("%a %Y-%m-%d %H:%M UTC") if upcoming else "žádný"))
    last = api.cursors().get(RUN_CURSOR)
    if last == now.date().isoformat():
        return f"dnes ({last}, UTC) už běžel"
    return None


def _report(call, item: RawItem) -> None:
    try:
        call(item.url, item.content_hash)
    except Exception as error:  # noqa: BLE001 — bez hlášení přijde položka znovu, nic se neztratí
        log.warning("Stav položky %s nejde nahlásit: %s", item.url, error)


def check() -> int:
    """Kontrola po sestavení image (ops/deploy.sh): 0 = agent se může pustit do práce."""
    try:
        from llm import ClaudeCli  # noqa: PLC0415

        llm = ClaudeCli()
        if not any(llm.env.get(k) for k in ("ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_API_KEY", "CLAUDE_CODE_OAUTH_TOKEN")):
            raise ValueError("chybí klíč modelu pro zvolený KC_LLM_PROFILE")
        subprocess.run([llm.command, "--version"], check=True, capture_output=True, timeout=60)
        OffPeak.from_env(os.environ)
        load_sources()
        token = os.environ.get("KC_NOTICE_TOKEN")
        if not token:
            raise ValueError("chybí KC_NOTICE_TOKEN")
        NoticeApi(os.environ.get("KC_API_URL", "http://localhost:8080"), token).cursors()
    except Exception as error:  # noqa: BLE001 — jakákoli chyba = kontrola neprošla
        log.error("kontrola selhala: %s: %s", type(error).__name__, error)
        return 1
    log.info("kontrola OK: profil %s", os.environ.get("KC_LLM_PROFILE") or "z prostředí")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dry-run", action="store_true", help="vše zpracovat a vypsat, nic nezapsat ani nezveřejnit")
    parser.add_argument("--source", action="append", help="jen tento zdroj ze sources.json (lze opakovat)")
    parser.add_argument("--no-tests", action="store_true", help="bez hledání výsledků testů na webu")
    parser.add_argument("--scheduled", action="store_true",
                        help="spuštění z timeru: začít jen mimo špičku (KC_OFFPEAK_*) a nejvýš jednou za den")
    parser.add_argument("--check", action="store_true",
                        help="jen ověřit závislosti, klíč modelu a API appky (model nevolá, nic nezpracuje)")
    args = parser.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")

    if args.check:
        return check()

    token = os.environ.get("KC_NOTICE_TOKEN")
    if not token:
        print("Chybí KC_NOTICE_TOKEN (token se scope NOTICE_AGENT, README.md)", file=sys.stderr)
        return 2
    sources = load_sources()
    if args.source:
        sources = [s for s in sources if s["id"] in set(args.source)]
        if not sources:
            print(f"Neznámý zdroj {args.source}", file=sys.stderr)
            return 2

    from llm import ClaudeCli  # noqa: PLC0415 — testy parserů CLI nepotřebují

    llm = ClaudeCli()  # načte i KC_* z profilu modelu, včetně oken mimo špičku
    api = NoticeApi(os.environ.get("KC_API_URL", "http://localhost:8080"), token)
    if args.scheduled:
        now = datetime.now(timezone.utc)
        try:
            reason = scheduled_skip(api, os.environ, now)
        except OffPeakConfigError as error:
            print(f"Chybné nastavení oken mimo špičku: {error}", file=sys.stderr)
            return 2
        if reason:
            log.info("Naplánovaný běh přeskočen: %s", reason)
            return 0
        if not args.dry_run:
            # Zapsat hned na začátku: selhaný běh se nezkouší znovu každých 15 minut za plnou
            # cenu, dožene se další den (stejně jako dřív při jednom denním spuštění).
            api.save_cursor(RUN_CURSOR, now.date().isoformat())
    summary = run(api, llm, sources, dry_run=args.dry_run, tests=not args.no_tests and not args.source)
    usage = llm.usage.summary()
    print(summary.report(usage, args.dry_run))
    # Jeden řádek pro journald / grep — spotřeba tokenů za běh.
    log.info("USAGE %s", json.dumps(usage))
    total = summary.items
    if total and summary.invalid == total:
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
