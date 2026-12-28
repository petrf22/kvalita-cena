"""Agent akčních letáků (docs/letaky.md) — krátce žijící běh, spouští ho systemd timer na VPS.

1. Zdroje, které nastavil admin (`/sources/due`): stáhne letáky, nové pošle na server
   (stejný soubor server pozná podle sha256).
2. Fronta (`/lease`, i ručně nahrané letáky): vyrenderuje stránky, nahraje je, každou přečte
   vision modelem a výsledek pošle jako NÁVRH. Zveřejňuje až moderátor.

Bez KC_OFFPEAK_WINDOWS (profil bez slevy mimo špičku) smí běh začít kdykoli; s nimi jen v okně
(tools/upozorneni/offpeak.py, sdílený modul). Řádek USAGE na konci nese spotřebu tokenů.

    python3 agent.py               # jeden běh (zdroje + fronta)
    python3 agent.py --now         # bez kontroly okna mimo špičku
    python3 agent.py --file x.pdf  # jen vyrenderuje a přečte soubor, nic neposílá (ladění promptu)
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import re
import sys
import unicodedata
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
# offpeak.py je sdílený s agentem upozornění — v obrazu leží vedle, v repu v ../upozorneni.
sys.path.append(str(HERE.parent / "upozorneni"))

import fetch  # noqa: E402
import render  # noqa: E402
import schema  # noqa: E402
from api import ApiError, LeafletApi  # noqa: E402
from offpeak import OffPeak  # noqa: E402
from vision import VisionClient, VisionError  # noqa: E402

log = logging.getLogger("letaky")

MAX_PAGES = int(os.environ.get("KC_MAX_PAGES", "60"))
MAX_LEAFLETS = int(os.environ.get("KC_MAX_LEAFLETS_PER_RUN", "10"))
PARALLEL = int(os.environ.get("KC_VISION_PARALLEL", "3"))
PAGE_RETRIES = int(os.environ.get("KC_PAGE_RETRIES", "2"))
# Server odmítl obsah výsledku, ne spojení nebo token — stejná přečtení by dala stejný výsledek.
RESULT_REJECTED = {400, 413, 422}


def page_context(chain_name: str | None, chains: list[dict], today: date, page: int, total: int) -> str:
    known = chain_name or "neznámý — urči ho z letáku"
    names = ", ".join(sorted({c["name"] for c in chains}))[:2000]
    return (f"<kontext>\nDnešní datum: {today.isoformat()}\nŘetězec: {known}\nStránka: {page} z {total}\n"
            f"Známé řetězce: {names}\n</kontext>\nPřepiš stránku podle pravidel do JSON.")


def _normalized(text: str) -> str:
    """Malá písmena bez diakritiky a interpunkce — „Marken-Discount" i „Marken Discount"."""
    ascii_text = "".join(ch for ch in unicodedata.normalize("NFKD", text.lower()) if not unicodedata.combining(ch))
    return " ".join(re.sub(r"[\W_]+", " ", ascii_text).split())


def _has_words(part: str, whole: str) -> bool:
    return f" {part} " in f" {whole} "


def match_chain(name: str | None, chains: list[dict]) -> int | None:
    """Řetězec podle názvu z letáku — jen jednoznačná shoda názvu nebo dalšího názvu (`aliases`),
    celého, jinak po celých slovech. Zkratka společná dvěma sítím (Netto v Německu) i jiná
    nejednoznačnost zůstane na moderátorovi. `chains` už musí být jen z jedné země (`chains_in`):
    stejný název mívá v každé zemi jiný řetězec."""
    wanted = _normalized(name or "")
    if not wanted:
        return None
    labels = {(label, c["id"]) for c in chains for label in map(_normalized, [c["name"], *(c.get("aliases") or [])])
              if label}

    def only(found: set) -> int | None:
        return next(iter(found)) if len(found) == 1 else None

    exact = {chain_id for label, chain_id in labels if label == wanted}
    if exact:
        return only(exact)
    inside = {(label, chain_id) for label, chain_id in labels if _has_words(label, wanted)}
    if inside:
        # „COOP TIP leták" obsahuje i „COOP" — platí delší název, kratší je jen jeho část.
        return only({chain_id for label, chain_id in inside
                     if not any(label != other and _has_words(label, other) for other, _ in inside)})
    return only({chain_id for label, chain_id in labels if _has_words(wanted, label)})


def chains_in(country: str | None, chains: list[dict]) -> list[dict]:
    """Řetězce země letáku. Starší server zemi neposílá, pak platí celý seznam."""
    return [c for c in chains if c.get("country") == country] if country else chains


def majority(values: list) -> object | None:
    values = [v for v in values if v]
    return Counter(values).most_common(1)[0][0] if values else None


def storable(data: dict, chain_name: str | None) -> dict:
    """Odpověď modelu k uložení. Řetězec, který model dostal v kontextu, podle promptu jen opakuje,
    i když na stránce není — v jiném letáku se stejnou stránkou by hlasoval pro cizí řetězec."""
    page = data.get("stranka")
    if not chain_name or not isinstance(page, dict):
        return data
    return {**data, "stranka": {k: v for k, v in page.items() if k != "retezec"}}


def read_pages(client: VisionClient, pages: list[bytes], chain_name: str | None, chains: list[dict],
               today: date, known: dict[int, dict] | None = None,
               save=None) -> tuple[list[dict], list[dict], list[str], list[str]]:
    """(hlavičky stránek, položky, zahozené, použité modely). Stránka, kterou model ani po opakování
    nepřečte, shodí celý leták — půlka letáku by moderátorovi tvrdila, že je hotovo.

    `known` jsou uložená přečtení (číslo stránky → {"model", "data"}), ty se modelu neposílají.
    Shodné stránky jednoho letáku se čtou jednou. `save(číslo stránky, data, replace)` se volá hned
    po každé nově přečtené stránce; `replace` = uložené přečtení neprošlo kontrolou."""
    known = known or {}
    groups: dict[bytes, list[int]] = {}
    for number, image in enumerate(pages, 1):
        groups.setdefault(image, []).append(number)

    def one(numbers: list[int]) -> tuple[str, dict[int, tuple]]:
        first = numbers[0]

        def cleaned(data: dict) -> dict[int, tuple]:
            return {number: schema.clean_page(data, number) for number in numbers}

        stored = next((known[n] for n in numbers if n in known), None)
        if stored:
            try:
                result = cleaned(stored["data"])
                client.usage.add_pages(reused=len(numbers))
                return stored.get("model") or "?", result
            except ValueError as error:
                log.warning("stránka %d: uložené přečtení nejde použít: %s", first, error)
        last: Exception | None = None
        for _ in range(PAGE_RETRIES + 1):
            try:
                data = client.read_page(pages[first - 1], page_context(chain_name, chains, today, first, len(pages)))
                result = cleaned(data)
            except (VisionError, ValueError) as error:
                last = error
                log.warning("stránka %d: %s", first, error)
                continue
            client.usage.add_pages(read=1, reused=len(numbers) - 1)
            if save:
                save(first, storable(data, chain_name), stored is not None)
            return client.model, result
        raise VisionError(f"stránka {first}: {last}")

    with ThreadPoolExecutor(max_workers=max(1, PARALLEL)) as pool:
        done = list(pool.map(one, groups.values()))
    by_page = {number: page for _, result in done for number, page in result.items()}
    results = [by_page[number] for number in sorted(by_page)]
    headers = [r[0] for r in results]
    items = [item for r in results for item in r[1]]
    dropped = [reason for r in results for reason in r[2]]
    return headers, items, dropped, sorted({model for model, _ in done})


def with_page_validity(items: list[dict], headers: list[dict], leaflet_validity: tuple[str | None, str | None],
                       today: date) -> list[dict]:
    """Prompt chce datum u položky jen tehdy, když se liší od platnosti její STRÁNKY. Leták ale
    nese jednu (většinovou) platnost, takže položka bez vlastního data ze stránky s jinou platností
    (víkendová nabídka v týdenním letáku) by zdědila celý týden. Takové položce se doplní
    platnost její stránky."""
    result = []
    for item in items:
        page = item.get("page") or 1
        header = headers[page - 1] if 0 < page <= len(headers) else None
        if header and not item.get("validFrom") and not item.get("validTo"):
            page_validity = schema.plausible_validity(header["validFrom"], header["validTo"], today)
            if page_validity[0] and page_validity != leaflet_validity:
                item = {**item, "validFrom": page_validity[0], "validTo": page_validity[1]}
        result.append(item)
    return result


def build_result(headers: list[dict], items: list[dict], chains: list[dict], lease_until: str | None,
                 known_chain_id: int | None, today: date, models: list[str]) -> dict:
    valid_from, valid_to = schema.plausible_validity(
        majority([h["validFrom"] for h in headers]), majority([h["validTo"] for h in headers]), today)
    items = with_page_validity(items, headers, (valid_from, valid_to), today)
    return {
        "leaseUntil": lease_until,
        "chainId": known_chain_id or match_chain(majority([h["chain"] for h in headers]), chains),
        "title": majority([h["title"] for h in headers]),
        "validFrom": valid_from,
        "validTo": valid_to,
        "items": items,
        "models": {"vision": ", ".join(models)},
    }


def saved_readings(api: LeafletApi, job: dict) -> dict[int, dict]:
    """Už přečtené stránky letáku. Bez nich se jen přečte všechno, leták kvůli tomu neselže."""
    try:
        return {r["page"]: r for r in api.readings(job["id"], job.get("leaseUntil"))}
    except Exception as error:  # noqa: BLE001 — uložená přečtení jen šetří volání modelu
        log.warning("leták %s: uložená přečtení nejdou načíst: %s", job["id"], error)
        return {}


def process_leaflet(api: LeafletApi, client: VisionClient, job: dict, chains: list[dict], today: date) -> None:
    lease_until = job.get("leaseUntil")
    chains = chains_in(job.get("country"), chains)
    result_rejected = False
    try:
        content = api.file(job["id"])
        kind = fetch.kind_of(content)
        if not kind:
            raise ValueError("soubor letáku není PDF ani obrázek")
        pages = render.render(content, kind, MAX_PAGES)
        api.pages(job["id"], lease_until, [(p, "image/jpeg") for p in pages])

        def save(page: int, data: dict, replace: bool) -> None:
            try:
                api.save_reading(job["id"], lease_until, page, client.model, data, replace)
            except Exception as error:  # noqa: BLE001 — uložená přečtení jen šetří volání modelu
                log.warning("leták %s: přečtení stránky %d se neuložilo: %s", job["id"], page, error)

        headers, items, dropped, models = read_pages(client, pages, job.get("chainName"), chains, today,
                                                     saved_readings(api, job), save)
        payload = build_result(headers, items, chains, lease_until, job.get("chainId"), today, models)
        try:
            api.result(job["id"], payload)
        except ApiError as error:
            result_rejected = error.status in RESULT_REJECTED
            raise
        log.info("leták %s: %d stránek, %d položek, %d zahozeno", job["id"], len(pages), len(items), len(dropped))
    except Exception as error:  # noqa: BLE001 — chyba jednoho letáku nezastaví ostatní
        log.exception("leták %s selhal", job["id"])
        try:
            api.fail(job["id"], f"{type(error).__name__}: {error}", lease_until, result_rejected)
        except ApiError:
            log.exception("hlášení chyby letáku %s selhalo", job["id"])


def check_sources(api: LeafletApi) -> dict:
    stats = {"sources": 0, "new": 0, "known": 0, "errors": 0}
    for source in api.sources_due():
        stats["sources"] += 1
        error = None
        try:
            for downloaded in fetch.fetch_source(source):
                response = api.register(downloaded.content, downloaded.filename, source["id"], downloaded.url)
                stats["new" if response.get("created") else "known"] += 1
        except Exception as exc:  # noqa: BLE001 — chyba zdroje se zapíše ke zdroji, běh pokračuje
            error = f"{type(exc).__name__}: {exc}"[:480]
            stats["errors"] += 1
            log.warning("zdroj %s (%s): %s", source["id"], source["name"], error)
        try:
            api.source_checked(source["id"], error)
        except ApiError:  # výpadek API u jednoho zdroje nesmí zastavit frontu letáků
            log.exception("zápis kontroly zdroje %s selhal", source["id"])
    return stats


def run(api: LeafletApi, client: VisionClient) -> dict:
    sources = check_sources(api)
    chains = api.chains()
    today = date.today()
    processed = 0
    while processed < MAX_LEAFLETS:
        jobs = api.lease(1)
        if not jobs:
            break
        process_leaflet(api, client, jobs[0], chains, today)
        processed += 1
    usage = getattr(client, "usage", None)
    return {"sources": sources, "leaflets": processed, "pagesRead": usage.pages if usage else 0,
            "pagesReused": usage.reused_pages if usage else 0}


def debug_file(path: Path, client: VisionClient) -> None:
    content = path.read_bytes()
    kind = fetch.kind_of(content)
    if not kind:
        raise SystemExit("soubor není PDF ani obrázek")
    pages = render.render(content, kind, MAX_PAGES)
    headers, items, dropped, _ = read_pages(client, pages, None, [], date.today())
    print(json.dumps({"headers": headers, "items": items, "dropped": dropped}, ensure_ascii=False, indent=2))


def check() -> int:
    """Kontrola po sestavení image (ops/deploy.sh): 0 = agent se může pustit do práce."""
    try:
        import PIL.Image  # noqa: F401, PLC0415 — render.py je načítá až při práci
        import pypdfium2  # noqa: F401, PLC0415

        client = VisionClient(os.environ.get("KC_LLM_PROFILE", "deepseek"))
        OffPeak.from_env(os.environ)
        token = os.environ.get("KC_LEAFLET_TOKEN")
        if not token:
            raise ValueError("chybí KC_LEAFLET_TOKEN")
        chains = LeafletApi(os.environ.get("KC_API_URL", "http://localhost:8080"), token).chains()
    except Exception as error:  # noqa: BLE001 — jakákoli chyba = kontrola neprošla
        log.error("kontrola selhala: %s: %s", type(error).__name__, error)
        return 1
    log.info("kontrola OK: model %s, řetězců %d", client.model, len(chains))
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--now", action="store_true", help="nečekat na okno mimo špičku")
    parser.add_argument("--file", type=Path, help="jen přečíst soubor a vypsat výsledek (nic neposílá)")
    parser.add_argument("--check", action="store_true",
                        help="jen ověřit závislosti, klíč modelu a API appky (model nevolá, nic nezpracuje)")
    args = parser.parse_args(argv)
    logging.basicConfig(level=os.environ.get("KC_LOG_LEVEL", "INFO"), format="%(asctime)s %(levelname)s %(message)s")

    if args.check:
        return check()

    client = VisionClient(os.environ.get("KC_LLM_PROFILE", "deepseek"))
    if args.file:
        debug_file(args.file, client)
        log.info("USAGE %s", json.dumps(client.usage.summary()))
        return 0

    offpeak = OffPeak.from_env(os.environ)
    now = datetime.now(timezone.utc)
    if offpeak and not args.now and not offpeak.allows(now):
        log.info("mimo okno levného provozu (%s), další start %s", offpeak.describe(), offpeak.next_start(now))
        return 0

    base_url = os.environ.get("KC_API_URL", "http://localhost:8080")
    token = os.environ.get("KC_LEAFLET_TOKEN")
    if not token:
        log.error("chybí KC_LEAFLET_TOKEN")
        return 2
    summary = run(LeafletApi(base_url, token), client)
    log.info("SOUHRN %s", json.dumps(summary, ensure_ascii=False))
    log.info("USAGE %s", json.dumps(client.usage.summary()))
    return 0


if __name__ == "__main__":
    sys.exit(main())
