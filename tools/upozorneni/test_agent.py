"""Testy agenta nálezů bez sítě a bez modelu (claude -p se podvrhne).

    python3 -m unittest tools/upozorneni/test_agent.py
"""

from __future__ import annotations

import contextlib
import io
import json
import os
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import agent  # noqa: E402
import feeds  # noqa: E402
import llm  # noqa: E402
import offpeak  # noqa: E402
import schema  # noqa: E402
from sources import base, html_list, rss, safety_gate  # noqa: E402

DATA = HERE / "testdata"
SOURCE_TN = {"id": "TN_NOVA", "module": "rss", "name": "TN.cz", "url": "https://tn.example/rss",
             "official": False, "prefilter": True, "fetch_detail": False, "country": "CZ", "lang": "cs"}
SOURCE_PRANYR = {"id": "PRANYR", "module": "rss", "name": "Potraviny na pranýři", "url": "https://pranyr.example/rss",
                 "official": True, "prefilter": False, "fetch_detail": False, "country": "CZ", "lang": "cs"}
SOURCE_SG = {"id": "SAFETY_GATE", "module": "safety_gate", "name": "EU Safety Gate", "official": True,
             "url": "https://sg.example/list", "max_reports": 1}
LANGS = ["cs", "sk", "en", "pl", "de"]
NOW = datetime(2026, 12, 13, 12, 0, tzinfo=timezone.utc)


class FeedParsingTest(unittest.TestCase):
    def test_rss_items_have_text_without_html(self):
        items = feeds.parse_feed((DATA / "pranyr.xml").read_bytes(), SOURCE_PRANYR)
        self.assertEqual(len(items), 2)
        first = items[0]
        self.assertTrue(first.url.startswith("https://www.potravinynapranyri.cz/Detail.aspx"))
        self.assertTrue(first.title)
        self.assertNotIn("<img", first.text)
        self.assertIsNotNone(first.published)
        self.assertTrue(first.official)

    def test_content_encoded_wins_over_description(self):
        items = feeds.parse_feed((DATA / "mzd_hygienik.xml").read_bytes(), {**SOURCE_PRANYR, "id": "MZD"})
        self.assertEqual(len(items), 2)
        self.assertIn("šarž", items[0].text.lower())
        self.assertNotIn("<p>", items[0].text)

    def test_atom_feed(self):
        items = feeds.parse_feed((DATA / "tn_atom.xml").read_bytes(), SOURCE_TN)
        self.assertEqual([i.url for i in items][0], "https://tn.example/clanek/1-retezec-stahuje-kakao")
        self.assertEqual(items[0].published_date(), "2026-12-12")

    def test_content_hash_is_stable_and_detail_does_not_change_it(self):
        a = feeds.parse_feed((DATA / "tn_atom.xml").read_bytes(), SOURCE_TN)[0]
        b = feeds.parse_feed((DATA / "tn_atom.xml").read_bytes(), SOURCE_TN)[0]
        self.assertEqual(a.content_hash, b.content_hash)
        original = a.content_hash
        a.text = "delší text ze stránky článku"
        self.assertEqual(a.content_hash, original)

    def test_detail_text_skips_scripts_and_navigation(self):
        text = feeds.detail_text("https://x", lambda url: (DATA / "detail.html").read_bytes())
        self.assertIn("Řetězec stahuje kakao Xyz 100 g, šarže L2026-11.", text)
        self.assertNotIn("nečíst", text)
        self.assertNotIn("Menu", text)
        self.assertNotIn("Patička", text)


class CheckUrlTest(unittest.TestCase):
    """Odkaz z cizího feedu nesmí vést na soubor ani do interní sítě (bez DNS — jen IP a localhost)."""

    def test_rejects_non_http_and_internal(self):
        for url in ("file:///proc/self/environ", "ftp://1.1.1.1/x", "http://127.0.0.1:8080/",
                    "http://10.0.0.1/", "http://192.168.1.1/", "http://169.254.169.254/latest/",
                    "http://[::1]/", "http://[::ffff:127.0.0.1]/", "http://localhost/", "https:///bez-hostu",
                    # CGNAT / sdílený prostor — na Pythonu 3.12 není is_private ani is_reserved.
                    "http://100.64.0.1/", "http://100.127.255.254/", "http://224.0.0.1/",
                    "http://[fc00::1]/"):
            with self.subTest(url=url), self.assertRaises(ValueError):
                feeds.check_url(url)

    def test_public_address_passes(self):
        feeds.check_url("https://1.1.1.1/rss")

    def test_fetch_checks_before_opening(self):
        with self.assertRaises(ValueError):
            feeds.fetch("file:///etc/passwd")

class RssSourceTest(unittest.TestCase):
    def test_prefilter_keeps_recall_and_drops_politics(self):
        items = feeds.parse_feed((DATA / "tn_atom.xml").read_bytes(), SOURCE_TN)
        self.assertTrue(feeds.passes_prefilter(items[0]))
        self.assertFalse(feeds.passes_prefilter(items[1]))

    def test_rss_module_applies_prefilter_age_and_country(self):
        fetcher = {SOURCE_TN["url"]: (DATA / "tn_atom.xml").read_bytes()}.__getitem__
        items, _ = rss.fetch_items(SOURCE_TN, None, NOW.date().replace(month=1, day=1), fetcher, 30, NOW)
        self.assertEqual([i.url for i in items], ["https://tn.example/clanek/1-retezec-stahuje-kakao"])
        self.assertEqual(items[0].country, "CZ")
        self.assertEqual(items[0].lang, "cs")
        self.assertFalse(items[0].official)

    def test_rasff_key_and_notifying_country(self):
        source = {"id": "RASFF", "name": "RASFF", "url": "https://r.example/rss", "official": True,
                  "country": "EU", "lang": "en", "key_pattern": "^(\\\\d{4}\\\\.\\\\d+)",
                  "country_pattern": "Notified by (.+?) on"}
        source["key_pattern"] = r"^(\d{4}\.\d+)"
        items, _ = rss.fetch_items(source, None, NOW.date().replace(month=1, day=1),
                                   lambda url: (DATA / "rasff.xml").read_bytes(), 30, NOW)
        self.assertEqual(items[0].source_key, "2026.11131")
        self.assertEqual(items[0].country, "CH")
        self.assertEqual(items[1].country, "DE")

    def test_items_older_than_backfill_start_are_skipped(self):
        items, _ = rss.fetch_items(SOURCE_TN, None, NOW.date(), lambda url: (DATA / "tn_atom.xml").read_bytes(),
                                   30, NOW)
        self.assertEqual(items, [])

    def test_broken_source_does_not_stop_others(self):
        def fetcher(url):
            if url == SOURCE_TN["url"]:
                raise OSError("timeout")
            return (DATA / "pranyr.xml").read_bytes()
        items, _, failed = agent.collect([SOURCE_TN, SOURCE_PRANYR], {}, NOW.date().replace(month=1, day=1),
                                         NOW, fetcher)
        self.assertEqual(failed, ["TN_NOVA"])
        self.assertTrue(items and all(i.source == "PRANYR" for i in items))


class HtmlListTest(unittest.TestCase):
    def test_listing_links_become_items(self):
        source = {"id": "GIS", "name": "GIS", "url": "https://www.gov.pl/web/gis/ostrzezenia", "official": True,
                  "link_pattern": "/web/gis/(?:aktualizacja-ostrzezenia|ostrzezenie)-[^\"#?]+", "country": "PL", "lang": "pl",
                  "max_items": 5}
        markup = ('<a href="/web/gis/ostrzezenia">Ostrzeżenia</a>'
                  '<a href="/web/gis/ostrzezenie-publiczne-salami"><span>Ostrzeżenie publiczne: Listeria w salami</span></a>'
                  '<a href="/web/gis/ostrzezenie-publiczne-salami">Duplicitní odkaz na totéž</a>'
                  '<a href="/web/gis/kontakt">Kontakt</a>')
        items = html_list.parse_listing(markup, source)
        # Odkaz na samotný výpis ani navigace položkou nejsou.
        self.assertEqual([i.url for i in items], ["https://www.gov.pl/web/gis/ostrzezenie-publiczne-salami"])
        self.assertEqual(items[0].title, "Ostrzeżenie publiczne: Listeria w salami")
        self.assertEqual(items[0].country, "PL")


class SafetyGateTest(unittest.TestCase):
    def fetcher(self, url):
        if url == SOURCE_SG["url"]:
            return (DATA / "safety_gate_list.xml").read_bytes()
        return (DATA / "safety_gate_report.xml").read_bytes()

    def test_list_is_parsed_with_dates(self):
        reports = safety_gate.parse_list((DATA / "safety_gate_list.xml").read_bytes())
        self.assertEqual(reports[0]["reference"], "Report-2026-49")
        self.assertEqual(reports[0]["published"].isoformat(), "2026-12-11")
        self.assertIn("weeklyReport/detail/xml/10000335", reports[0]["url"])

    def test_alerts_have_structured_fields_and_split_barcodes(self):
        items = safety_gate.parse_report((DATA / "safety_gate_report.xml").read_bytes(), SOURCE_SG)
        by_key = {i.source_key: i for i in items}
        charger = by_key["SR/03572/26"]
        self.assertEqual(charger.structured["barcodes"], ["7079317191322"])
        self.assertEqual(charger.country, "FR")
        self.assertTrue(charger.url.startswith("https://ec.europa.eu/safety-gate-alerts/screen/webReport/alertDetail/"))
        self.assertEqual(charger.lang, "en")
        chemical = by_key["SR/03586/26"]
        # Čtyři UPC-A kódy slepené bez oddělovače.
        self.assertEqual(chemical.structured["barcodes"],
                         ["697581983084", "697581984456", "697581984661", "697581996572"])
        # Server ověřuje EAN proti důkazu — rozdělené kódy v něm musí být.
        self.assertIn("697581984456", chemical.evidence())

    def test_facts_come_from_structure_not_model(self):
        items = {i.source_key: i for i in
                 safety_gate.parse_report((DATA / "safety_gate_report.xml").read_bytes(), SOURCE_SG)}
        recall = safety_gate.facts(items["SR/03643/26"])
        self.assertEqual((recall["kind"], recall["severity"]), ("RECALL", "HIGH"))
        # Stažení od distributora a pak i od spotřebitelů — rozhoduje nejpřísnější opatření.
        charger = safety_gate.facts(items["SR/03572/26"])
        self.assertEqual((charger["kind"], charger["severity"]), ("RECALL", "HIGH"))
        self.assertEqual(charger["categorySlug"], "domacnost")
        self.assertEqual(charger["subjects"][0]["eans"], ["7079317191322"])
        destruction = safety_gate.facts(items["SR/03586/26"])
        self.assertEqual((destruction["kind"], destruction["severity"]), ("AUTHORITY_FINDING", "INFO"))

    def test_cursor_limits_reports_and_marks_backfill(self):
        items, cursor = safety_gate.fetch_items(SOURCE_SG, None, NOW.date().replace(month=1, day=1), self.fetcher,
                                                1, NOW)
        self.assertIsNotNone(cursor)
        self.assertLess(cursor, "2026-12-11")
        # Nejstarší report od začátku backfillu napřed, jen jeden za běh.
        self.assertTrue(items)
        self.assertTrue(all(i.backfill for i in items))
        again, cursor2 = safety_gate.fetch_items(SOURCE_SG, "2026-12-11", NOW.date(), self.fetcher, 1, NOW)
        self.assertEqual((again, cursor2), ([], "2026-12-11"))


class BarcodeTest(unittest.TestCase):
    def test_split_only_when_every_chunk_is_valid(self):
        self.assertEqual(base.split_barcodes("4006381333931"), ["4006381333931"])
        self.assertEqual(base.split_barcodes("4006381333931, 5901234123457"), ["4006381333931", "5901234123457"])
        self.assertEqual(base.split_barcodes("40063813339315901234123457"), ["4006381333931", "5901234123457"])
        # Neplatný kód nebo nejednoznačné slepení → nic (EAN se nedomýšlí).
        self.assertEqual(base.split_barcodes("4006381333932"), [])
        self.assertEqual(base.split_barcodes("1234567890123456"), [])
        self.assertEqual(base.split_barcodes(""), [])


class SchemaValidationTest(unittest.TestCase):
    def record(self, **overrides):
        record = {"id": "i0", "relevantni": True, "typ": "vada", "stazeni_z_trhu": True, "vazne_riziko": True,
                  "nazev": "Kakao", "znacka": "Xyz", "model": "", "sarze": "L1", "ean": ["4006381333931"],
                  "kategorie": "potraviny", "zeme_zdroje": "CZ", "jazyk_zdroje": "cs",
                  "titulek": {lang: f"Stažení {lang}" for lang in LANGS},
                  "kratke_shrnuti": {lang: f"Shrnutí {lang}" for lang in LANGS},
                  "url_zdroje": "https://x.example/a", "datum": "2026-12-10", "jistota": 0.9}
        record.update(overrides)
        return record

    def test_lot_list_and_missing_confidence_are_normalized(self):
        record = self.record()
        record["sarze"] = ["L1214", " 94350 "]
        del record["jistota"]
        self.assertIsNone(schema.validate_item(record, LANGS))
        self.assertEqual(record["sarze"], "L1214, 94350")
        self.assertEqual(record["jistota"], 0.0)

    def test_valid_record_passes(self):
        self.assertIsNone(schema.validate_item(self.record(), LANGS))

    def test_missing_language_is_rejected(self):
        texts = {lang: "x" for lang in LANGS if lang != "pl"}
        self.assertIn("kratke_shrnuti", schema.validate_item(self.record(kratke_shrnuti=texts), LANGS))

    def test_too_long_summary_and_bad_ean_are_rejected(self):
        long = {lang: "x" * 301 for lang in LANGS}
        self.assertIsNotNone(schema.validate_item(self.record(kratke_shrnuti=long), LANGS))
        self.assertIsNotNone(schema.validate_item(self.record(ean=["EAN neuveden"]), LANGS))
        self.assertIsNotNone(schema.validate_item(self.record(jistota=1.5), LANGS))

    def test_irrelevant_needs_only_id(self):
        self.assertIsNone(schema.validate_item({"id": "i3", "relevantni": False}, LANGS))


class ProfileTest(unittest.TestCase):
    def test_deepseek_profile_uses_key_from_environment_and_drops_app_token(self):
        env = llm.load_profile("deepseek", {"DEEPSEEK_API_KEY": "sk-test", "ANTHROPIC_API_KEY": "anth",
                                            "KC_NOTICE_TOKEN": "kcw_secret", "PATH": "/bin"})
        self.assertEqual(env["ANTHROPIC_BASE_URL"], "https://api.deepseek.com/anthropic")
        self.assertEqual(env["ANTHROPIC_AUTH_TOKEN"], "sk-test")
        self.assertEqual(env["ANTHROPIC_MODEL"], "deepseek-flash")
        self.assertNotIn("ANTHROPIC_API_KEY", env)
        self.assertNotIn("KC_NOTICE_TOKEN", env)

    def test_switch_to_anthropic_is_only_a_profile_name(self):
        env = llm.load_profile("anthropic", {"DEEPSEEK_API_KEY": "sk-test", "ANTHROPIC_API_KEY": "anth"})
        self.assertNotIn("ANTHROPIC_BASE_URL", env)
        self.assertEqual(env["ANTHROPIC_API_KEY"], "anth")
        self.assertTrue(env["ANTHROPIC_MODEL"].startswith("claude-haiku"))

    def test_unknown_profile_fails(self):
        with self.assertRaises(llm.LlmError):
            llm.load_profile("neexistuje", {})


class ClaudeCliTest(unittest.TestCase):
    def runner(self, payload, returncode=0):
        calls = []

        def run(args, **kwargs):
            calls.append((args, kwargs))
            import subprocess
            return subprocess.CompletedProcess(args, returncode, stdout=json.dumps(payload), stderr="")
        return run, calls

    def item(self):
        return base.RawItem(source="PRANYR", source_name="Pranýř", official=True, country="CZ", lang="cs",
                            url="https://x.example/1", title="Kakao", text="Kakao Xyz, EAN 4006381333931",
                            published=NOW)

    def test_extract_validates_and_counts_usage(self):
        good = SchemaValidationTest.record(SchemaValidationTest())
        bad = {**good, "id": "i1", "titulek": {"cs": "jen česky"}}
        payload = {"type": "result", "subtype": "success", "is_error": False, "num_turns": 1,
                   "result": "```json\n" + json.dumps({"polozky": [good, bad]}) + "\n```",
                   "usage": {"input_tokens": 1000, "cache_read_input_tokens": 500, "output_tokens": 200}}
        run, calls = self.runner(payload)
        cli = llm.ClaudeCli(profile="", runner=run)
        valid, errors = cli.extract([self.item(), self.item()], LANGS, ["potraviny"])
        self.assertEqual(list(valid), ["i0"])
        self.assertIn("i1", errors)
        args = calls[0][0]
        self.assertEqual(args[args.index("--tools") + 1], "")
        self.assertIn("--max-turns", args)
        self.assertIn("<polozky>", calls[0][1]["input"])
        self.assertEqual(cli.usage.input_tokens, 1000)
        self.assertEqual(cli.usage.output_tokens, 200)
        self.assertGreater(cli.usage.estimated_cost(), 0)

    def test_usage_prefers_model_usage_over_last_turn(self):
        usage = llm.Usage()
        usage.add({"num_turns": 2, "usage": {"input_tokens": 10, "output_tokens": 1,
                                             "server_tool_use": {"web_search_requests": 0}},
                   "modelUsage": {"deepseek-flash": {"inputTokens": 20876, "cacheReadInputTokens": 12288,
                                                     "outputTokens": 719, "webSearchRequests": 1}}})
        self.assertEqual((usage.input_tokens, usage.cache_read_tokens, usage.output_tokens, usage.web_searches),
                         (20876, 12288, 719, 1))

    def test_error_result_raises(self):
        run, _ = self.runner({"type": "result", "subtype": "error_max_turns", "is_error": True}, returncode=1)
        with self.assertRaises(llm.LlmError):
            llm.ClaudeCli(profile="", runner=run).ask("s", "p")

    def test_only_test_search_gets_web_search(self):
        run, calls = self.runner({"type": "result", "subtype": "success", "result": '{"polozky": []}'})
        llm.ClaudeCli(profile="", runner=run).search_tests(["dTest"], "2026-12-01", LANGS, [], max_searches=3)
        args = calls[0][0]
        self.assertEqual(args[args.index("--tools") + 1], "WebSearch")
        self.assertEqual(args[args.index("--max-turns") + 1], "6")


class ReviewFixesTest(unittest.TestCase):
    """Hraniční scénáře z revize: šarže, víc výrobků v jedné položce, kurzory, položka bez textu."""

    def test_two_reports_on_same_day_are_not_skipped(self):
        listing = (b'<Safety-Gate>'
                   b'<weeklyReport><reference>R-A</reference><publicationDate>12/12/2026</publicationDate>'
                   b'<URL>https://sg.example/a</URL></weeklyReport>'
                   b'<weeklyReport><reference>R-B</reference><publicationDate>12/12/2026</publicationDate>'
                   b'<URL>https://sg.example/b</URL></weeklyReport></Safety-Gate>')
        report = (DATA / "safety_gate_report.xml").read_bytes()
        fetcher = lambda url: listing if url == SOURCE_SG["url"] else report  # noqa: E731
        _, first = safety_gate.fetch_items(SOURCE_SG, None, NOW.date().replace(day=1), fetcher, 1, NOW)
        self.assertEqual(first, "2026-12-12|R-A")
        items, second = safety_gate.fetch_items(SOURCE_SG, first, NOW.date().replace(day=1), fetcher, 1, NOW)
        self.assertTrue(items)
        self.assertEqual(second, "2026-12-12|R-B")
        done, third = safety_gate.fetch_items(SOURCE_SG, second, NOW.date().replace(day=1), fetcher, 1, NOW)
        self.assertEqual((done, third), ([], second))

    def test_long_lot_list_is_sent_whole(self):
        lots = ", ".join(f"LOT{i:05d}" for i in range(60))
        item = base.RawItem(source="SAFETY_GATE", source_name="SG", official=True, country="EU", lang="en",
                            url="https://x.example", title="t", text="", published=None, source_key="k",
                            structured={"batchNumber": lots, "barcodes": [], "measures": []})
        self.assertEqual(safety_gate.facts(item)["subjects"][0]["lotText"], lots)
        record = SchemaValidationTest.record(SchemaValidationTest(), sarze=lots)
        self.assertEqual(agent.subjects_of(record)[0]["lotText"], lots)

    def test_each_product_keeps_its_own_ean_and_lot(self):
        record = SchemaValidationTest.record(SchemaValidationTest(), ean=["4006381333931", "4006381333948",
                                                                          "4006381333955"], vyrobky=[
            {"nazev": "Kakao 100 g", "znacka": "Xyz", "ean": ["4006381333931"], "sarze": "L1"},
            {"nazev": "Kakao 250 g", "znacka": "Xyz", "ean": ["4006381333948"], "sarze": "L2"}])
        self.assertIsNone(schema.validate_item(record, LANGS))
        subjects = agent.subjects_of(record)
        self.assertEqual([(s["name"], s["eans"], s["lotText"]) for s in subjects], [
            ("Kakao 100 g", ["4006381333931"], "L1"),
            ("Kakao 250 g", ["4006381333948"], "L2"),
            # EAN bez přiřazeného výrobku: šarži neznáme → vazba na celé zboží.
            ("Kakao", ["4006381333955"], None)])

    def test_web_cursor_stays_when_server_refuses_results(self):
        class Refusing(FakeApi):
            def findings(self, findings, dry_run=False):
                return [{"sourceKey": f["sourceKey"], "outcome": "ERROR", "error": "DAILY_DRAFT_LIMIT"}
                        for f in findings]
        api = Refusing(pending=[])
        agent.run(api, FakeLlm(), [SOURCE_PRANYR], tests=True, fetcher=RunTest().fetcher, now=NOW)
        self.assertNotIn(agent.WEB_SOURCE, api.saved_cursors)

    def test_html_item_without_text_is_deferred(self):
        source = {"id": "AGES", "module": "html_list", "name": "AGES", "official": True, "fetch_detail": True,
                  "url": "https://ages.example/list"}
        pending = [{"source": "AGES", "url": "https://ages.example/produkt/x", "contentHash": "h", "title": "x",
                    "text": "", "publishedAt": None, "sourceKey": "https://ages.example/produkt/x",
                    "country": "AT", "content": None, "backfill": False}]

        def fetcher(url):
            if url == source["url"]:
                return b"<html></html>"
            raise OSError("detail nedostupný")
        api = FakeApi(pending=pending)
        summary = agent.run(api, FakeLlm(), [source], tests=False, fetcher=fetcher, now=NOW)
        self.assertEqual(summary.deferred, 1)
        self.assertEqual((api.sent_findings, api.processed_items, api.failed_items), ([], [], []))


class FakeApi:
    def __init__(self, pending=None):
        self.seen_items, self.processed_items, self.failed_items = [], [], []
        self.saved_cursors, self.sent_findings, self.dry_runs = {}, [], []
        self.pending_items = pending

    def config(self):
        return {"languages": LANGS, "backfillSince": "2026-01-01", "rootCategories": ["potraviny", "domacnost"]}

    def cursors(self):
        return {}

    def save_cursor(self, source, cursor):
        self.saved_cursors[source] = cursor

    def seen(self, items):
        self.seen_items.extend(items)
        return items

    def pending(self, limit=500):
        if self.pending_items is not None:
            return self.pending_items
        return [{"source": i["source"], "url": i["url"], "contentHash": i["contentHash"], "title": i["title"],
                 "text": i["text"], "publishedAt": i["publishedAt"], "sourceKey": i["sourceKey"],
                 "country": i["country"], "content": i["content"], "backfill": i["backfill"]}
                for i in self.seen_items]

    def processed(self, url, content_hash):
        self.processed_items.append(url)

    def failed(self, url, content_hash):
        self.failed_items.append(url)

    def findings(self, findings, dry_run=False):
        self.sent_findings.extend(findings)
        self.dry_runs.append(dry_run)
        return [{"sourceKey": f["sourceKey"], "outcome": "PUBLISHED_LINKED", "createdProducts": [],
                 "confirmedProductIds": [1], "suggestedLinks": 0, "rejectedEans": []} for f in findings]


class FakeLlm:
    """Vrátí validní záznam pro každou položku; titulek „irelevantní" → relevantni = false."""

    def __init__(self, fail=False):
        self.fail = fail
        self.usage = llm.Usage()
        self.searches = 0

    def extract(self, items, languages, categories, max_turns=2):
        if self.fail:
            raise llm.LlmError("výpadek")
        valid = {}
        for index, item in enumerate(items):
            record = SchemaValidationTest.record(SchemaValidationTest(), id=f"i{index}", url_zdroje=item.url,
                                                 ean=["4006381333931"])
            if "politik" in item.title.lower():
                record = {"id": f"i{index}", "relevantni": False}
            valid[f"i{index}"] = record
        return valid, {}

    def search_tests(self, organizations, since, languages, categories, max_searches):
        self.searches += 1
        record = SchemaValidationTest.record(SchemaValidationTest(), id="web-1", typ="vitez_testu",
                                             url_zdroje="https://test.example/kakao", ean=["4006381333931"])
        return [record], []


class RunTest(unittest.TestCase):
    def fetcher(self, url):
        return {SOURCE_PRANYR["url"]: (DATA / "pranyr.xml").read_bytes(),
                SOURCE_SG["url"]: (DATA / "safety_gate_list.xml").read_bytes()}.get(
            url, (DATA / "safety_gate_report.xml").read_bytes())

    def test_official_items_become_findings_and_cursor_is_saved(self):
        api = FakeApi()
        summary = agent.run(api, FakeLlm(), [SOURCE_PRANYR, SOURCE_SG], tests=False, fetcher=self.fetcher, now=NOW)
        self.assertTrue(api.seen_items)
        self.assertIn("SAFETY_GATE", api.saved_cursors)
        sg = [f for f in api.sent_findings if f["source"] == "SAFETY_GATE"]
        self.assertTrue(sg)
        # Safety Gate: fakta ze struktury (ne model), shrnutí ve všech jazycích, důkaz pro EAN.
        charger = next(f for f in sg if f["sourceKey"] == "SR/03572/26")
        self.assertEqual(charger["subjects"][0]["eans"], ["7079317191322"])
        self.assertEqual(charger["kind"], "RECALL")
        self.assertEqual(set(charger["texts"]), set(LANGS))
        self.assertIn("7079317191322", charger["evidence"])
        self.assertEqual(charger["country"], "FR")
        self.assertEqual(api.dry_runs, [False])
        self.assertEqual(summary.outcomes["PUBLISHED_LINKED"], len(api.sent_findings))

    def test_dry_run_writes_nothing(self):
        api = FakeApi()
        with contextlib.redirect_stdout(io.StringIO()):
            agent.run(api, FakeLlm(), [SOURCE_PRANYR], dry_run=True, tests=True, fetcher=self.fetcher, now=NOW)
        self.assertEqual((api.seen_items, api.saved_cursors, api.processed_items, api.failed_items), ([], {}, [], []))
        self.assertEqual(set(api.dry_runs), {True})

    def test_model_outage_reports_failures_and_sends_nothing(self):
        api = FakeApi()
        summary = agent.run(api, FakeLlm(fail=True), [SOURCE_PRANYR], tests=False, fetcher=self.fetcher, now=NOW)
        self.assertEqual(api.sent_findings, [])
        self.assertEqual(len(api.failed_items), summary.items)
        self.assertEqual(summary.invalid, summary.items)

    def test_web_tests_go_without_evidence(self):
        api = FakeApi(pending=[])
        fake = FakeLlm()
        agent.run(api, fake, [SOURCE_PRANYR], tests=True, fetcher=self.fetcher, now=NOW)
        web = [f for f in api.sent_findings if f["source"] == agent.WEB_SOURCE]
        self.assertEqual(len(web), 1)
        self.assertEqual(web[0]["kind"], "TEST_POSITIVE")
        # Bez textu stránky nemá server proti čemu EAN ověřit — nic se nezaloží ani nespáruje přes EAN.
        self.assertEqual(web[0]["evidence"], "")
        self.assertEqual(api.saved_cursors[agent.WEB_SOURCE], NOW.date().isoformat())

    def test_pending_item_keeps_original_hash(self):
        pending = [{"source": "PRANYR", "url": "https://pranyr.example/stare", "contentHash": "puvodni",
                    "title": "Staré hlášení", "text": "Text", "publishedAt": "2026-12-01T10:00:00Z",
                    "sourceKey": "https://pranyr.example/stare", "country": "CZ", "content": None,
                    "backfill": False}]
        api = FakeApi(pending=pending)
        agent.run(api, FakeLlm(), [SOURCE_PRANYR], tests=False, fetcher=self.fetcher, now=NOW)
        self.assertEqual(api.sent_findings[0]["items"][0]["contentHash"], "puvodni")


class SelectionTest(unittest.TestCase):
    def item(self, key, backfill, official=True):
        return base.RawItem(source="X", source_name="X", official=official, country="CZ", lang="cs",
                            url=f"https://x.example/{key}", title=key, text="", published=NOW, backfill=backfill)

    def test_backfill_gets_a_quarter_of_the_cap(self):
        items = [self.item(f"f{i}", False) for i in range(10)] + [self.item(f"b{i}", True) for i in range(10)]
        selected = agent.select_for_run(items, 8, NOW)
        self.assertEqual(len(selected), 8)
        self.assertEqual(sum(i.backfill for i in selected), 2)

    def test_unused_cap_goes_to_backfill(self):
        items = [self.item("f", False)] + [self.item(f"b{i}", True) for i in range(10)]
        self.assertEqual(sum(i.backfill for i in agent.select_for_run(items, 8, NOW)), 7)

    def test_missing_optional_fields_are_empty_not_invented(self):
        record = SchemaValidationTest.record(SchemaValidationTest())
        del record["ean"], record["sarze"]
        self.assertIsNone(schema.validate_item(record, LANGS))
        self.assertEqual(record["ean"], [])


class KindTest(unittest.TestCase):
    def test_mapping(self):
        self.assertEqual(agent.kind_of({"typ": "vada", "stazeni_z_trhu": True, "vazne_riziko": True}, True),
                         ("RECALL", "HIGH"))
        self.assertEqual(agent.kind_of({"typ": "vada", "stazeni_z_trhu": False}, True), ("AUTHORITY_FINDING", "INFO"))
        self.assertEqual(agent.kind_of({"typ": "vada"}, False), ("TEST_NEGATIVE", "INFO"))
        self.assertEqual(agent.kind_of({"typ": "vitez_testu"}, False), ("TEST_POSITIVE", "INFO"))


def utc(day: int, hour: int, minute: int = 0) -> datetime:
    """Prosinec 2026: 14. je pondělí, 17. čtvrtek, 18. pátek, 19. sobota, 21. pondělí."""
    return datetime(2026, 12, day, hour, minute, tzinfo=timezone.utc)


def profile_env(name: str) -> dict:
    """KC_* z profilu modelu tak, jak je načte llm.load_profile (bez zápisu do os.environ)."""
    env = {}
    for line in (HERE / "profiles" / f"{name}.env").read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if line.startswith("KC_") and "=" in line:
            key, value = line.split("=", 1)
            env[key] = value
    return env


class OffPeakTest(unittest.TestCase):
    def setUp(self):
        # Výchozí nastavení z profilu — testuje se i to, že dodaný řádek jde přečíst.
        self.deepseek = offpeak.OffPeak.from_env(profile_env("deepseek"))

    def test_profile_windows_merge_across_midnight_and_weekend(self):
        self.assertEqual(self.deepseek.describe(),
                         "Mon 04:00–Mon 06:00; Mon 10:00–Tue 01:00; Tue 04:00–Tue 06:00; "
                         "Tue 10:00–Wed 01:00; Wed 04:00–Wed 06:00; Wed 10:00–Thu 01:00; Thu 04:00–Thu 06:00; "
                         "Thu 10:00–Fri 01:00; Fri 04:00–Fri 06:00; Fri 10:00–Mon 01:00")

    def test_start_delay_and_end_margin(self):
        allows = self.deepseek.allows
        self.assertFalse(allows(utc(17, 4, 14)))
        self.assertTrue(allows(utc(17, 4, 15)))
        self.assertTrue(allows(utc(17, 5, 0)))      # hodina před koncem 06:00 ještě smí
        self.assertFalse(allows(utc(17, 5, 1)))
        self.assertFalse(allows(utc(17, 7, 0)))     # špička
        self.assertTrue(allows(utc(17, 19, 0)))
        self.assertTrue(allows(utc(18, 0, 0)))      # okno čtvrtek 10:00 → pátek 01:00
        self.assertFalse(allows(utc(18, 0, 1)))

    def test_weekend_is_one_window_until_monday(self):
        allows = self.deepseek.allows
        self.assertFalse(allows(utc(18, 10, 14)))
        self.assertTrue(allows(utc(19, 3, 0)))      # sobotní noc — v pátečním okně, ne hranice
        self.assertTrue(allows(utc(21, 0, 0)))      # pondělí 00:00 = hodina před koncem 01:00
        self.assertFalse(allows(utc(21, 0, 1)))
        self.assertFalse(allows(utc(14, 0, 30)))

    def test_longer_margin_moves_latest_start(self):
        env = profile_env("deepseek") | {"KC_OFFPEAK_END_MARGIN_MIN": "90"}
        longer = offpeak.OffPeak.from_env(env)
        self.assertTrue(longer.allows(utc(17, 4, 30)))
        self.assertFalse(longer.allows(utc(17, 4, 31)))
        self.assertTrue(longer.allows(utc(17, 23, 30)))
        self.assertFalse(longer.allows(utc(17, 23, 31)))

    def test_next_start(self):
        self.assertEqual(self.deepseek.next_start(utc(17, 7, 0)), utc(17, 10, 15))
        self.assertEqual(self.deepseek.next_start(utc(18, 0, 30)), utc(18, 4, 15))
        short = offpeak.OffPeak.from_env({"KC_OFFPEAK_WINDOWS": "* 04:00-05:00"})
        self.assertIsNone(short.next_start(utc(17, 7, 0)))
        self.assertFalse(short.allows(utc(17, 4, 30)))

    def test_window_without_timer_tick_is_unreachable(self):
        # 04:20–04:25 po odkladu a rezervě, ale timer tiká jen v celou čtvrthodinu.
        narrow = offpeak.OffPeak.from_env({"KC_OFFPEAK_WINDOWS": "* 04:05-05:25"})
        self.assertIsNone(narrow.next_start(utc(17, 3, 0)))
        self.assertFalse(narrow.allows(utc(17, 4, 20)))
        # Odklad posune start na nejbližší tik, ne na 04:20.
        wider = offpeak.OffPeak.from_env({"KC_OFFPEAK_WINDOWS": "* 04:05-06:00"})
        self.assertEqual(wider.next_start(utc(17, 3, 0)), utc(17, 4, 30))
        self.assertFalse(wider.allows(utc(17, 4, 20)))
        with self.assertRaises(offpeak.OffPeakConfigError):
            offpeak.OffPeak.from_env({"KC_OFFPEAK_WINDOWS": "* 04:00-06:00", "KC_OFFPEAK_TICK_MIN": "7"})

    def test_window_end_is_exclusive_without_margin(self):
        zero = offpeak.OffPeak.from_env({"KC_OFFPEAK_WINDOWS": "* 04:00-06:00", "KC_OFFPEAK_END_MARGIN_MIN": "0"})
        self.assertTrue(zero.allows(utc(17, 5, 59)))
        self.assertFalse(zero.allows(datetime(2026, 12, 17, 6, 0, 20, tzinfo=timezone.utc)))

    def test_next_start_across_week_boundary(self):
        late = offpeak.OffPeak.from_env({"KC_OFFPEAK_WINDOWS": "Sun 23:45-02:00", "KC_OFFPEAK_START_DELAY_MIN": "30"})
        self.assertEqual(late.next_start(utc(21, 0, 0)), utc(21, 0, 15))
        self.assertTrue(late.allows(utc(21, 0, 15)))

    def test_no_windows_means_any_time(self):
        self.assertIsNone(offpeak.OffPeak.from_env({}))
        always = offpeak.OffPeak.from_env({"KC_OFFPEAK_WINDOWS": "* 00:00-24:00"})
        self.assertEqual(always.describe(), "celý týden")
        self.assertTrue(always.allows(utc(17, 0, 0)))

    def test_invalid_config(self):
        for bad in ["Mon 4-6", "Xyz 04:00-06:00", "Mon 25:00-26:00", "Mon 04:60-05:00"]:
            with self.subTest(bad=bad), self.assertRaises(offpeak.OffPeakConfigError):
                offpeak.OffPeak.from_env({"KC_OFFPEAK_WINDOWS": bad})
        with self.assertRaises(offpeak.OffPeakConfigError):
            offpeak.OffPeak.from_env({"KC_OFFPEAK_WINDOWS": "* 00:00-24:00", "KC_OFFPEAK_END_MARGIN_MIN": "-1"})


class ScheduledTest(unittest.TestCase):
    def test_skips_outside_window_without_calling_server(self):
        api = FakeApi()
        api.cursors = lambda: self.fail("mimo okno se server nevolá")
        reason = agent.scheduled_skip(api, profile_env("deepseek"), utc(17, 7, 0))
        self.assertIn("nejbližší start Thu 2026-12-17 10:15 UTC", reason)

    def test_runs_once_per_day(self):
        api = FakeApi()
        self.assertIsNone(agent.scheduled_skip(api, profile_env("deepseek"), utc(17, 19, 0)))
        api.cursors = lambda: {agent.RUN_CURSOR: "2026-12-17"}
        self.assertIn("už běžel", agent.scheduled_skip(api, profile_env("deepseek"), utc(17, 19, 15)))
        self.assertIsNone(agent.scheduled_skip(api, profile_env("deepseek"), utc(18, 4, 15)))

    def test_profile_without_windows_runs_any_time(self):
        self.assertIsNone(agent.scheduled_skip(FakeApi(), profile_env("anthropic"), utc(17, 7, 0)))


class CheckTest(unittest.TestCase):
    """`--check` po nasazení (ops/deploy.sh): kód ukončení, bez modelu a bez zpracování."""

    ENV = {"KC_LLM_PROFILE": "deepseek", "DEEPSEEK_API_KEY": "sk-test", "KC_NOTICE_TOKEN": "kcw_test",
           "KC_CLAUDE_BIN": "true"}

    def _check(self, env, **cursors):
        with mock.patch.dict(os.environ, env, clear=True), \
                mock.patch.object(agent.NoticeApi, "cursors", **cursors):
            return agent.main(["--check"])

    def test_exit_code(self):
        path = {"PATH": os.environ.get("PATH", "")}
        self.assertEqual(self._check({**self.ENV, **path}, return_value={}), 0)
        self.assertEqual(self._check({**self.ENV, **path}, side_effect=agent.ApiError(401, "")), 1)
        self.assertEqual(self._check({**self.ENV, **path, "KC_CLAUDE_BIN": "/neexistuje"}, return_value={}), 1)
        for missing in ("DEEPSEEK_API_KEY", "KC_NOTICE_TOKEN"):
            env = {k: v for k, v in {**self.ENV, **path}.items() if k != missing}
            self.assertEqual(self._check(env, return_value={}), 1, missing)


if __name__ == "__main__":
    unittest.main()
