"""Testy agenta upozornění bez sítě a bez Claude API.

    python3 -m unittest tools/upozorneni/test_agent.py
"""

from __future__ import annotations

import contextlib
import io
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

import agent  # noqa: E402
import feeds  # noqa: E402

DATA = HERE / "testdata"
SOURCE_TN = {"id": "TN_NOVA", "name": "TN.cz", "url": "https://tn.example/rss", "official": False,
             "prefilter": True, "fetch_detail": True}
SOURCE_PRANYR = {"id": "PRANYR", "name": "Potraviny na pranýři", "url": "https://pranyr.example/rss",
                 "official": True, "prefilter": False, "fetch_detail": False}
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


class FilterTest(unittest.TestCase):
    def test_prefilter_keeps_recall_and_drops_politics(self):
        items = feeds.parse_feed((DATA / "tn_atom.xml").read_bytes(), SOURCE_TN)
        self.assertTrue(feeds.passes_prefilter(items[0]))
        self.assertFalse(feeds.passes_prefilter(items[1]))

    def test_collect_applies_prefilter_and_age(self):
        fetcher = {SOURCE_TN["url"]: (DATA / "tn_atom.xml").read_bytes()}.__getitem__
        items = agent.collect([SOURCE_TN], NOW, fetcher)
        self.assertEqual([i.url for i in items], ["https://tn.example/clanek/1-retezec-stahuje-kakao"])

    def test_broken_source_does_not_stop_others(self):
        def fetcher(url):
            if url == SOURCE_TN["url"]:
                raise OSError("timeout")
            return (DATA / "pranyr.xml").read_bytes()
        items = agent.collect([SOURCE_TN, SOURCE_PRANYR], NOW.replace(year=2026), fetcher)
        self.assertTrue(all(i.source == "PRANYR" for i in items))


class DraftPayloadTest(unittest.TestCase):
    ITEM = feeds.Item(source="TN_NOVA", source_name="TN.cz", official=False, url="https://tn.example/1",
                      title="Kakao", text="text", published=NOW)
    CANDIDATES = {"products": [{"id": 10}], "chains": [{"id": 3, "name": "Lidl"}]}

    def draft(self, **overrides):
        base = {"skip": False, "skip_reason": None, "duplicate_of": None, "kind": "RECALL", "severity": "HIGH",
                "title": "Stažení kakaa", "body": "Text", "valid_until": "2027-02-01", "unmatched": ["Kakao Abc"],
                "moderator_note": "Ověřit gramáž.",
                "links": [
                    {"product_id": 10, "chain_id": 3, "lot_text": "L1", "confidence": 0.9, "reason": "EAN"},
                    {"product_id": 99, "chain_id": None, "lot_text": None, "confidence": 0.99, "reason": "vymyšlené"},
                    {"product_id": None, "chain_id": 77, "lot_text": None, "confidence": 0.5, "reason": "neznámý"},
                    {"product_id": None, "chain_id": None, "lot_text": None, "confidence": 0.5, "reason": "prázdné"},
                ]}
        base.update(overrides)
        return base

    def test_links_outside_candidates_are_dropped(self):
        payload = agent.draft_payload(self.ITEM, self.draft(), self.CANDIDATES)
        self.assertEqual(payload["links"], [{"productId": 10, "chainId": 3, "lotText": "L1", "confidence": 0.9,
                                             "reason": "EAN"}])

    def test_too_long_lot_is_dropped_with_note(self):
        long_lot = "L" * (agent.MAX_LOT + 1)
        draft = self.draft(links=[
            {"product_id": 10, "chain_id": None, "lot_text": long_lot, "confidence": 0.9, "reason": "EAN"}])
        payload = agent.draft_payload(self.ITEM, draft, self.CANDIDATES)
        self.assertIsNone(payload["links"][0]["lotText"])
        self.assertIn("delší než 300 znaků", payload["moderatorNote"])

    def test_source_and_unmatched_go_to_payload(self):
        payload = agent.draft_payload(self.ITEM, self.draft(), self.CANDIDATES)
        self.assertEqual(payload["sourceUrl"], "https://tn.example/1")
        self.assertEqual(payload["sourcePublishedAt"], NOW.date().isoformat())
        self.assertIn("Nenalezeno v katalogu: Kakao Abc", payload["moderatorNote"])
        self.assertEqual(payload["items"][0]["contentHash"], self.ITEM.content_hash)

    def test_invalid_valid_until_is_dropped(self):
        payload = agent.draft_payload(self.ITEM, self.draft(valid_until="po spotřebě"), self.CANDIDATES)
        self.assertIsNone(payload["validUntil"])


class FakeApi:
    def __init__(self):
        self.drafts, self.triaged, self.seen_calls = [], [], 0
        self.processed_urls, self.failed_urls = [], []
        self.draft_error = None
        self.stored, self.closed = {}, set()

    def seen(self, items):
        self.seen_calls += 1
        for i in items:
            key = (i["url"], i["contentHash"])
            if key not in self.closed:
                self.stored.setdefault(key, i)
        return [{"url": i["url"], "contentHash": i["contentHash"]} for i in items
                if (i["url"], i["contentHash"]) not in self.closed]

    def pending(self, limit=500):
        return [item for key, item in self.stored.items() if key not in self.closed][:limit]

    def triage(self, url, content_hash, result):
        self.triaged.append(url)

    def processed(self, url, content_hash):
        self.processed_urls.append(url)
        self.closed.add((url, content_hash))

    def failed(self, url, content_hash):
        self.failed_urls.append(url)

    def candidates(self, ean=None, query=None, limit=8):
        return {"products": [{"id": 10, "name": "Kakao Xyz", "brand": "Xyz"}], "chains": [{"id": 3, "name": "Lidl"}]}

    def recent(self, days=60):
        return []

    def draft(self, payload):
        if self.draft_error:
            raise self.draft_error
        self.drafts.append(payload)
        return {"id": len(self.drafts), "links": len(payload["links"]), "droppedLinks": 0}


class FakeLlm:
    def __init__(self, relevant_urls, duplicate=False):
        self.relevant_urls = relevant_urls
        self.duplicate = duplicate
        self.draft_calls = 0
        self.recent_seen = []

    def triage(self, article):
        relevant = any(url in article for url in self.relevant_urls)
        return {"relevant": relevant, "kind": "RECALL" if relevant else "NONE", "reason": "test",
                "products": [{"name": "Kakao", "brand": "Xyz", "ean": None, "lot": "L1", "best_before": None,
                              "package_size": "100 g"}] if relevant else [],
                "chains": [], "is_official_source": False}

    def draft(self, article, triage, candidates, recent, today):
        self.draft_calls += 1
        self.recent_seen.append(list(recent))
        return {"skip": False, "skip_reason": None, "duplicate_of": 5 if self.duplicate else None,
                "kind": "RECALL", "severity": "HIGH", "title": "Stažení kakaa", "body": "Text",
                "valid_until": None, "unmatched": [], "moderator_note": "",
                "links": [{"product_id": 10, "chain_id": None, "lot_text": "L1", "confidence": 0.8, "reason": "x"}]}


class RunTest(unittest.TestCase):
    def fetcher(self, url):
        if url == SOURCE_TN["url"]:
            return (DATA / "tn_atom.xml").read_bytes()
        return (DATA / "detail.html").read_bytes()

    def test_relevant_item_becomes_draft(self):
        api = FakeApi()
        llm = FakeLlm(["1-retezec-stahuje-kakao"])
        stats = agent.run(api, llm, [SOURCE_TN], fetcher=self.fetcher, now=NOW)
        self.assertEqual(stats["drafts"], 1)
        self.assertEqual(api.drafts[0]["links"][0]["productId"], 10)
        self.assertEqual(api.triaged, ["https://tn.example/clanek/1-retezec-stahuje-kakao"])
        # Návrh položku uzavírá na serveru sám, irelevantní uzavírá agent.
        self.assertNotIn("https://tn.example/clanek/1-retezec-stahuje-kakao", api.processed_urls)
        self.assertEqual(len(api.processed_urls), len(api.triaged) - 1)

    def test_daily_cap_leaves_item_open_for_next_run(self):
        api = FakeApi()
        api.draft_error = agent.ApiError(429, "strop")
        stats = agent.run(api, FakeLlm(["1-retezec"]), [SOURCE_TN], fetcher=self.fetcher, now=NOW)
        self.assertEqual(stats["errors"], 1)
        self.assertEqual((api.processed_urls, api.failed_urls), ([], []))

    def test_deferred_item_is_processed_after_it_leaves_the_feed(self):
        api = FakeApi()
        api.draft_error = agent.ApiError(429, "strop")
        agent.run(api, FakeLlm(["1-retezec"]), [SOURCE_TN], fetcher=self.fetcher, now=NOW)
        self.assertEqual(api.drafts, [])

        # Další den: článek už v RSS není (prázdný feed), návrh ale vznikne z uložené položky.
        api.draft_error = None
        empty = b'<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"></feed>'
        later = datetime(2026, 12, 30, 12, 0, tzinfo=timezone.utc)
        stats = agent.run(api, FakeLlm(["1-retezec"]), [SOURCE_TN], now=later,
                          fetcher=lambda url: empty if url == SOURCE_TN["url"] else self.fetcher(url))
        self.assertEqual(stats["drafts"], 1)
        [payload] = api.drafts
        self.assertEqual(payload["sourceUrl"], "https://tn.example/clanek/1-retezec-stahuje-kakao")
        stored = api.stored[(payload["sourceUrl"], payload["items"][0]["contentHash"])]
        self.assertEqual(payload["items"][0]["contentHash"], stored["contentHash"])
        self.assertEqual(payload["sourcePublishedAt"], "2026-12-12")

    def test_failed_item_is_reported(self):
        api = FakeApi()
        api.draft_error = agent.ApiError(500, "chyba")
        agent.run(api, FakeLlm(["1-retezec"]), [SOURCE_TN], fetcher=self.fetcher, now=NOW)
        self.assertEqual(api.failed_urls, ["https://tn.example/clanek/1-retezec-stahuje-kakao"])
        self.assertNotIn("https://tn.example/clanek/1-retezec-stahuje-kakao", api.processed_urls)

    def test_duplicate_is_not_posted(self):
        api = FakeApi()
        stats = agent.run(api, FakeLlm(["1-retezec"], duplicate=True), [SOURCE_TN], fetcher=self.fetcher, now=NOW)
        self.assertEqual(stats["duplicates"], 1)
        self.assertEqual(api.drafts, [])
        self.assertIn("https://tn.example/clanek/1-retezec-stahuje-kakao", api.processed_urls)

    def test_draft_from_this_run_is_visible_for_deduplication(self):
        api = FakeApi()
        llm = FakeLlm(["id=202456", "id=202455"])
        agent.run(api, llm, [SOURCE_PRANYR], fetcher=lambda url: (DATA / "pranyr.xml").read_bytes(), now=NOW)
        self.assertEqual(len(llm.recent_seen), 2)
        self.assertEqual(llm.recent_seen[0], [])
        [previous] = llm.recent_seen[1]
        self.assertEqual((previous["id"], previous["status"], previous["productIds"]), (1, "DRAFT", [10]))
        self.assertEqual(previous["sourceUrl"], api.drafts[0]["sourceUrl"])

    def test_single_url_needs_exactly_one_source(self):
        with self.assertRaises(ValueError):
            agent.run(FakeApi(), FakeLlm([]), [SOURCE_PRANYR, SOURCE_TN], only_url="https://tn.example/x",
                      fetcher=self.fetcher, now=NOW)

    def test_url_without_source_is_rejected(self):
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as raised:
            agent.main(["--url", "https://tn.example/x"])
        self.assertEqual(raised.exception.code, 2)

    def test_dry_run_writes_nothing(self):
        api = FakeApi()
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            stats = agent.run(api, FakeLlm(["1-retezec"]), [SOURCE_TN], dry_run=True, fetcher=self.fetcher, now=NOW)
        self.assertIn("Stažení kakaa", out.getvalue())
        self.assertEqual(stats["drafts"], 1)
        self.assertEqual((api.drafts, api.triaged, api.seen_calls), ([], [], 0))


class SchemaTest(unittest.TestCase):
    """Structured outputs vyžadují, aby každá vlastnost byla v required a additionalProperties false."""

    def assert_strict(self, schema, path="root"):
        if schema.get("type") == "object":
            self.assertEqual(set(schema["required"]), set(schema["properties"]), path)
            self.assertIs(schema["additionalProperties"], False, path)
            for name, child in schema["properties"].items():
                self.assert_strict(child, f"{path}.{name}")
        if schema.get("type") == "array":
            self.assert_strict(schema["items"], f"{path}[]")

    def test_schemas_are_strict(self):
        try:
            import llm
        except ImportError:
            self.skipTest("anthropic SDK není nainstalované (requirements.txt)")
        self.assert_strict(llm.TRIAGE_SCHEMA)
        self.assert_strict(llm.DRAFT_SCHEMA)
        self.assertEqual(llm.DRAFT_SCHEMA["properties"]["kind"]["enum"], llm.KINDS)


if __name__ == "__main__":
    unittest.main()
