"""Testy agenta letáků bez sítě a bez modelu: očištění výstupu modelu, odkazy ze stránky
zdroje, odhad řetězce a platnosti, rendering (jen s nainstalovanými requirements)."""

from __future__ import annotations

import contextlib
import io
import json
import os
import sys
import unittest
from datetime import date
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.path.append(str(HERE.parent / "upozorneni"))

import agent  # noqa: E402
import api  # noqa: E402
import fetch  # noqa: E402
import schema  # noqa: E402
import vision  # noqa: E402


class SchemaTest(unittest.TestCase):
    def setUp(self) -> None:
        data = json.loads((HERE / "testdata" / "page-model-output.json").read_text(encoding="utf-8"))
        self.header, self.items, self.dropped = schema.clean_page(data, 2)

    def test_header(self) -> None:
        self.assertEqual(self.header, {"chain": "BILLA", "title": "Akce týdne",
                                       "validFrom": "2026-12-23", "validTo": "2026-12-29"})

    def test_price_text_and_units_are_normalised(self) -> None:
        yogurt = self.items[0]
        self.assertEqual(yogurt["price"], 12.9)
        self.assertEqual(yogurt["regularPrice"], 17.9)
        self.assertEqual((yogurt["netContentValue"], yogurt["netContentUom"]), (150, "G"))
        self.assertEqual(yogurt["page"], 2)

    def test_multibuy_without_unit_price_and_percent_bbox(self) -> None:
        beer = self.items[1]
        self.assertEqual((beer["priceKind"], beer["multibuyQty"], beer["multibuyTotal"]), ("MULTIBUY", 3, 45))
        self.assertAlmostEqual(beer["x"], 0.4)
        self.assertAlmostEqual(beer["confidence"], 0.85)

    def test_variable_weight_without_content(self) -> None:
        chicken = self.items[2]
        self.assertTrue(chicken["variableWeight"])
        self.assertEqual(chicken["priceKind"], "CLUB_CARD")
        self.assertIsNone(chicken["netContentUom"])
        self.assertEqual(chicken["quantityBasis"], "PER_KG")
        self.assertIsNone(self.items[0]["quantityBasis"])

    def test_variable_weight_per_litre(self) -> None:
        item, _ = schema.clean_item({"nazev": "Mléko z automatu", "cena": 24.9, "vahove": True, "za": "L",
                                     "gramaz_hodnota": 1, "gramaz_jednotka": "L"}, 1)
        self.assertEqual(item["quantityBasis"], "PER_L")
        self.assertIsNone(item["netContentUom"])  # váhové zboží gramáž nemá

    def test_item_without_price_is_dropped_and_nonsense_cleared(self) -> None:
        self.assertEqual(len(self.items), 4)
        self.assertEqual(len(self.dropped), 1)
        butter = self.items[3]
        self.assertEqual(butter["priceKind"], "PROMO")  # neznámý druh
        self.assertIsNone(butter["regularPrice"])        # „běžná“ nižší než akční
        self.assertIsNone(butter["netContentUom"])       # „kus“ není jednotka gramáže
        self.assertIsNone(butter["x"])

    def test_invalid_page_raises(self) -> None:
        with self.assertRaises(ValueError):
            schema.clean_page({"stranka": {}}, 1)

    def test_validity_must_be_plausible(self) -> None:
        today = date(2026, 12, 20)
        self.assertEqual(schema.plausible_validity("2026-12-23", "2026-12-29", today), ("2026-12-23", "2026-12-29"))
        self.assertEqual(schema.plausible_validity("2026-12-29", "2026-12-23", today), (None, None))
        self.assertEqual(schema.plausible_validity("2024-12-23", "2024-12-29", today), (None, None))


class FetchTest(unittest.TestCase):
    def test_links_by_pattern(self) -> None:
        html = ('<a href="/letaky/tyden-51.pdf">A</a><a href="https://cdn.example.com/x.pdf?v=1&amp;a=2">B</a>'
                '<a href="http://insecure.example.com/y.pdf">C</a><a href="/letaky/tyden-51.pdf">dup</a>'
                '<a href="/o-nas">D</a>')
        self.assertEqual(fetch.links(html, "https://shop.example.com/letaky/", r"\.pdf", 5),
                         ["https://shop.example.com/letaky/tyden-51.pdf", "https://cdn.example.com/x.pdf?v=1&a=2"])
        self.assertEqual(len(fetch.links(html, "https://shop.example.com/", r"\.pdf", 1)), 1)

    def test_links_only_to_allowed_hosts(self) -> None:
        html = ('<a href="https://evil.test/x.pdf">A</a><a href="https://cdn.retail-cdn.net/y.pdf">B</a>'
                '<a href="https://www.shop.cz/z.pdf">C</a>')
        source = {"url": "https://letaky.shop.cz/", "allowedHosts": ["retail-cdn.net"]}
        allowed = fetch.allowed_hosts(source)
        self.assertEqual(allowed, ["shop.cz", "retail-cdn.net"])
        self.assertEqual(fetch.links(html, source["url"], r"\.pdf", 5, allowed),
                         ["https://cdn.retail-cdn.net/y.pdf", "https://www.shop.cz/z.pdf"])
        self.assertEqual(fetch.links(html, source["url"], r"\.pdf", 5), ["https://www.shop.cz/z.pdf"])

    def test_check_url_rejects_private_targets_and_foreign_hosts(self) -> None:
        public = lambda host: ["93.184.216.34"]  # noqa: E731
        fetch.check_url("https://cdn.shop.cz/a.pdf", ["shop.cz"], resolve=public)
        for url, resolve in [("https://shop.cz.evil.test/a.pdf", public),
                             ("http://shop.cz/a.pdf", public),
                             ("https://shop.cz/a.pdf", lambda host: ["127.0.0.1"]),
                             ("https://shop.cz/a.pdf", lambda host: ["169.254.169.254"]),
                             ("https://shop.cz/a.pdf", lambda host: ["10.0.0.5"]),
                             ("https://shop.cz/a.pdf", lambda host: ["::1"])]:
            with self.subTest(url=url), self.assertRaises(fetch.FetchError):
                fetch.check_url(url, ["shop.cz"], resolve=resolve)

    def test_redirect_is_checked(self) -> None:
        handler = fetch._CheckedRedirect(["shop.cz"])
        with self.assertRaises(fetch.FetchError):
            handler.redirect_request(None, None, 302, "Found", {}, "https://localhost/admin")

    def test_direct_source_rejects_html(self) -> None:
        source = {"fetchKind": "DIRECT_PDF", "url": "https://example.com/letak.pdf"}
        with self.assertRaises(fetch.FetchError):
            fetch.fetch_source(source, getter=lambda url: b"<html>404</html>")
        got = fetch.fetch_source(source, getter=lambda url: b"%PDF-1.7 ...")
        self.assertEqual(got[0].filename, "letak.pdf")

    def test_index_source_skips_broken_link(self) -> None:
        pages = {"https://example.com/letaky": b'<a href="a.pdf">a</a><a href="b.pdf">b</a>',
                 "https://example.com/a.pdf": b"<html>chyba</html>",
                 "https://example.com/b.pdf": b"%PDF-1.4"}
        source = {"fetchKind": "INDEX_PAGE", "url": "https://example.com/letaky", "linkPattern": r"\.pdf$",
                  "maxLinks": 5}
        got = fetch.fetch_source(source, getter=pages.__getitem__)
        self.assertEqual([d.url for d in got], ["https://example.com/b.pdf"])

    def test_only_https(self) -> None:
        with self.assertRaises(fetch.FetchError):
            fetch.http_get("http://example.com/a.pdf")


class AgentTest(unittest.TestCase):
    chains = [{"id": 1, "name": "Billa"}, {"id": 2, "name": "Lidl"}, {"id": 3, "name": "Albert"},
              {"id": 4, "name": "Albert Hypermarket"}]

    def test_chain_match_is_unambiguous_only(self) -> None:
        self.assertEqual(agent.match_chain("BILLA", self.chains), 1)
        self.assertEqual(agent.match_chain("Lidl leták", self.chains), 2)
        self.assertIsNone(agent.match_chain("Alber", self.chains))  # Albert i Albert Hypermarket
        self.assertIsNone(agent.match_chain(None, self.chains))

    def test_name_that_is_alias_of_other_chain_is_ambiguous(self) -> None:
        chains = [{"id": 1, "name": "Netto", "aliases": []},
                  {"id": 2, "name": "Netto Marken-Discount", "aliases": ["Netto"]}]
        self.assertIsNone(agent.match_chain("Netto", chains))
        self.assertEqual(agent.match_chain("Netto Marken-Discount", chains), 2)
        self.assertEqual(agent.match_chain("Netto Marken Discount", chains), 2)
        self.assertEqual(agent.match_chain("NETTO Marken-Discount Prospekt", chains), 2)
        self.assertIsNone(agent.match_chain("Netto Wochenangebote", chains))

    def test_longer_name_wins_over_its_part(self) -> None:
        chains = [{"id": 1, "name": "COOP", "aliases": ["Tuty"]}, {"id": 2, "name": "COOP TIP"},
                  {"id": 3, "name": "Lidl"}]
        self.assertEqual(agent.match_chain("COOP TIP leták", chains), 2)
        self.assertEqual(agent.match_chain("Tuty", chains), 1)
        self.assertIsNone(agent.match_chain("COOP a Lidl", chains))

    def test_chain_match_respects_country_and_whole_words(self) -> None:
        chains = [{"id": 1, "name": "Billa", "country": "CZ"}, {"id": 2, "name": "Billa", "country": "SK"},
                  {"id": 3, "name": "dm", "country": "CZ"}]
        self.assertIsNone(agent.match_chain("Billa", chains))
        self.assertEqual(agent.match_chain("Billa", agent.chains_in("SK", chains)), 2)
        self.assertEqual(agent.chains_in(None, chains), chains)
        self.assertIsNone(agent.match_chain("Admiral", agent.chains_in("CZ", chains)))
        self.assertEqual(agent.match_chain("dm drogerie", agent.chains_in("CZ", chains)), 3)

    def test_build_result_uses_majority_and_known_chain(self) -> None:
        headers = [{"chain": "Billa", "title": "Akce", "validFrom": "2026-12-23", "validTo": "2026-12-29"},
                   {"chain": "Billa", "title": None, "validFrom": None, "validTo": None},
                   {"chain": "Lidl", "title": None, "validFrom": "2026-12-23", "validTo": "2026-12-29"}]
        result = agent.build_result(headers, [], self.chains, "L", None, date(2026, 12, 20), "m")
        self.assertEqual((result["chainId"], result["validFrom"], result["title"]), (1, "2026-12-23", "Akce"))
        self.assertEqual(agent.build_result(headers, [], self.chains, "L", 9, date(2026, 12, 20), "m")["chainId"], 9)


    def test_item_inherits_differing_page_validity(self) -> None:
        week = {"chain": "Billa", "title": None, "validFrom": "2026-12-23", "validTo": "2026-12-29"}
        weekend = {"chain": "Billa", "title": None, "validFrom": "2026-12-26", "validTo": "2026-12-27"}
        items = [{"page": 1, "validFrom": None, "validTo": None},
                 {"page": 3, "validFrom": None, "validTo": None},
                 {"page": 3, "validFrom": "2026-12-26", "validTo": "2026-12-26"}]
        result = agent.build_result([week, week, weekend], items, self.chains, "L", None, date(2026, 12, 20), ["m"])
        self.assertEqual(result["validFrom"], "2026-12-23")
        got = [(i["validFrom"], i["validTo"]) for i in result["items"]]
        self.assertEqual(got, [(None, None), ("2026-12-26", "2026-12-27"), ("2026-12-26", "2026-12-26")])

    def test_failed_source_checked_does_not_stop_queue(self) -> None:
        class Api:
            leased = False

            def sources_due(self):
                return [{"id": 1, "name": "A", "fetchKind": "DIRECT_PDF", "url": "https://example.com/a.pdf"}]

            def source_checked(self, source_id, error):
                raise agent.ApiError(503, "nedostupné")

            def chains(self):
                return []

            def lease(self, limit):
                self.leased = True
                return []

        api = Api()
        original = agent.fetch.fetch_source
        agent.fetch.fetch_source = lambda source: []
        try:
            with self.assertLogs("letaky", level="ERROR"):
                summary = agent.run(api, None)
        finally:
            agent.fetch.fetch_source = original
        self.assertTrue(api.leased)
        self.assertEqual(summary["sources"]["sources"], 1)


class ReadOnceTest(unittest.TestCase):
    """docs/letaky.md, „Co se čte jen jednou" — stránku přečtenou jednou už model nedostane."""

    class Client:
        model = "m"

        def __init__(self, broken: set[bytes] = frozenset()) -> None:
            self.usage = vision.Usage()
            self.broken = set(broken)
            self.read: list[bytes] = []

        def read_page(self, image, context):
            self.read.append(image)
            if image in self.broken:
                raise vision.VisionError("nevalidní JSON")
            return {"stranka": {"retezec": "Billa"}, "polozky": [{"nazev": image.decode(), "cena": 10}]}

    class Api:
        def __init__(self) -> None:
            self.saved: dict[int, dict] = {}
            self.results: list[dict] = []
            self.failed: list[str] = []
            self.rejected: list[bool] = []
            self.replaced: list[int] = []
            self.model = "m"
            self.result_error = self.readings_error = None

        def file(self, leaflet_id):
            return b"%PDF"

        def pages(self, leaflet_id, lease_until, pages):
            pass

        def readings(self, leaflet_id, lease_until):
            if self.readings_error:
                raise self.readings_error
            return [{"page": p, "model": self.model, "data": d} for p, d in self.saved.items()]

        def save_reading(self, leaflet_id, lease_until, page, model, data, replace=False):
            if self.readings_error:
                raise self.readings_error
            if replace:
                self.replaced.append(page)
            self.saved[page] = data

        def result(self, leaflet_id, payload):
            if self.result_error:
                raise self.result_error
            self.results.append(payload)

        def fail(self, leaflet_id, error, lease_until, result_rejected=False):
            self.failed.append(error)
            self.rejected.append(result_rejected)

    def _process(self, server, client, pages=(b"p1", b"p2", b"p3"), chain=None, chains=()) -> None:
        with mock.patch.object(agent.render, "render", return_value=list(pages)), \
                mock.patch.object(agent, "PARALLEL", 1), self.assertLogs("letaky"):
            agent.process_leaflet(server, client, {"id": 7, "leaseUntil": "L", "chainName": chain}, list(chains),
                                  date(2026, 12, 28))

    def test_retry_reads_only_the_missing_page(self) -> None:
        server = self.Api()
        client = self.Client({b"p3"})
        self._process(server, client)
        self.assertEqual(len(server.failed), 1)
        client.broken.clear()
        client.read.clear()
        self._process(server, client)
        self.assertEqual(client.read, [b"p3"])
        self.assertEqual([(i["page"], i["name"]) for i in server.results[0]["items"]],
                         [(1, "p1"), (2, "p2"), (3, "p3")])
        # Dvě stránky z neúspěšného pokusu + jedna teď, dvě převzaté.
        self.assertEqual((client.usage.pages, client.usage.reused_pages), (3, 2))

    def test_failed_result_does_not_repeat_the_model(self) -> None:
        server, client = self.Api(), self.Client()
        server.result_error = api.ApiError(503, "")
        self._process(server, client)
        self.assertEqual(len(client.read), 3)
        self.assertEqual(server.rejected, [False])
        server.result_error = None
        self._process(server, client)
        self.assertEqual(len(client.read), 3)
        self.assertEqual(len(server.results), 1)

    def test_rejected_result_is_reported(self) -> None:
        server = self.Api()
        server.result_error = api.ApiError(400, "")
        self._process(server, self.Client())
        self.assertEqual(server.rejected, [True])

    def test_chain_from_context_is_not_stored(self) -> None:
        chains = [{"id": 5, "name": "Billa"}]
        for known, expected in (("Billa", None), (None, 5)):
            server, client = self.Api(), self.Client()
            self._process(server, client, chain=known, chains=chains)
            self._process(server, client, chains=chains)
            self.assertEqual(len(client.read), 3)
            self.assertEqual(server.results[1]["chainId"], expected)

    def test_identical_pages_are_read_once(self) -> None:
        server, client = self.Api(), self.Client()
        self._process(server, client, pages=(b"p1", b"p2", b"p1"))
        self.assertEqual(client.read, [b"p1", b"p2"])
        self.assertEqual([(i["page"], i["name"]) for i in server.results[0]["items"]],
                         [(1, "p1"), (2, "p2"), (3, "p1")])
        self.assertEqual((client.usage.pages, client.usage.reused_pages), (2, 1))

    def test_unusable_reading_is_replaced(self) -> None:
        server, client = self.Api(), self.Client()
        server.saved[2] = {"spatne": 1}
        self._process(server, client)
        self.assertEqual(server.replaced, [2])
        client.read.clear()
        self._process(server, client)
        self.assertEqual(client.read, [])

    def test_result_names_models_really_used(self) -> None:
        server, client = self.Api(), self.Client()
        server.model = "old"
        server.saved = {p: {"polozky": []} for p in (1, 2)}
        self._process(server, client)
        self._process(server, client)
        self.assertEqual([r["models"]["vision"] for r in server.results], ["m, old", "old"])

    def test_unavailable_readings_do_not_stop_processing(self) -> None:
        server, client = self.Api(), self.Client()
        server.readings_error = api.ApiError(404, "")
        self._process(server, client)
        self.assertEqual(len(client.read), 3)
        self.assertEqual(len(server.results), 1)


class CheckTest(unittest.TestCase):
    """`--check` po nasazení (ops/deploy.sh): kód ukončení, bez modelu a bez zpracování."""

    ENV = {"KC_LLM_PROFILE": "deepseek", "DEEPSEEK_API_KEY": "sk-test", "KC_LEAFLET_TOKEN": "kcw_test"}

    def _check(self, env: dict, **chains) -> int:
        modules = {name: mock.MagicMock() for name in ("PIL", "PIL.Image", "pypdfium2")}
        with mock.patch.dict(os.environ, env, clear=True), mock.patch.dict(sys.modules, modules), \
                mock.patch.object(api.LeafletApi, "chains", **chains):
            return agent.main(["--check"])

    def test_exit_code(self) -> None:
        self.assertEqual(self._check(self.ENV, return_value=[]), 0)
        self.assertEqual(self._check(self.ENV, side_effect=api.ApiError(401, "")), 1)
        for missing in ("DEEPSEEK_API_KEY", "KC_LEAFLET_TOKEN"):
            env = {k: v for k, v in self.ENV.items() if k != missing}
            self.assertEqual(self._check(env, return_value=[]), 1, missing)


class ApiTest(unittest.TestCase):
    def test_page_batches_respect_part_and_size_limits(self) -> None:
        pages = [(b"x" * 10, "image/jpeg")] * 55
        batches = api.page_batches(pages, max_parts=40, max_bytes=1000)
        self.assertEqual([(o, len(b)) for o, b in batches], [(0, 40), (40, 15)])
        big = [(b"x" * 600, "image/jpeg")] * 3
        self.assertEqual([(o, len(b)) for o, b in api.page_batches(big, max_parts=40, max_bytes=1000)],
                         [(0, 1), (1, 1), (2, 1)])


class VisionTest(unittest.TestCase):
    def test_parse_json_from_fenced_answer(self) -> None:
        self.assertEqual(vision.parse_json('Tady:\n```json\n{"polozky": []}\n```'), {"polozky": []})
        with self.assertRaises(vision.VisionError):
            vision.parse_json("nic")

    def test_profile_substitutes_key_from_environment(self) -> None:
        profile = vision.load_profile("deepseek", {"DEEPSEEK_API_KEY": "sk-test"})
        self.assertEqual(profile["VISION_API_KEY"], "sk-test")
        self.assertEqual(profile["VISION_MODEL"], "deepseek-flash")

    def test_request_sends_image_block(self) -> None:
        captured = {}

        class Response(io.BytesIO):
            def __enter__(self):
                return self

            def __exit__(self, *args):
                return False

        def opener(request, timeout):
            captured["body"] = json.loads(request.data)
            captured["key"] = request.get_header("X-api-key")
            return Response(json.dumps({"content": [{"type": "text", "text": '{"polozky": []}'}],
                                        "usage": {"input_tokens": 900, "output_tokens": 50}}).encode())

        os.environ["DEEPSEEK_API_KEY"] = "sk-test"
        client = vision.VisionClient("deepseek", opener=opener)
        self.assertEqual(client.read_page(b"\xff\xd8\xff", "kontext"), {"polozky": []})
        content = captured["body"]["messages"][0]["content"]
        self.assertEqual(content[0]["type"], "image")
        self.assertEqual(captured["key"], "sk-test")
        self.assertEqual(client.usage.input_tokens, 900)

    def _read(self, profile: str, payload: dict, env: dict | None = None) -> dict:
        """Tělo požadavku, který klient poslal; model odpoví `payload`."""
        captured = {}

        def opener(request, timeout):
            captured.update(json.loads(request.data))
            return contextlib.nullcontext(io.BytesIO(json.dumps(payload).encode()))

        keys = {"DEEPSEEK_API_KEY": "sk-test", "ANTHROPIC_API_KEY": "sk-test", "KC_VISION_MAX_TOKENS": ""}
        with mock.patch.dict(os.environ, {**keys, **(env or {})}):
            vision.VisionClient(profile, opener=opener).read_page(b"\xff\xd8\xff", "kontext")
        return captured

    def test_thinking_and_max_tokens(self) -> None:
        answer = {"content": [{"type": "text", "text": '{"polozky": []}'}]}
        body = self._read("deepseek", answer)
        self.assertEqual(body["thinking"], {"type": "disabled"})
        self.assertEqual(body["max_tokens"], 16000)
        self.assertNotIn("thinking", self._read("anthropic", answer))
        self.assertEqual(self._read("deepseek", answer, {"KC_VISION_MAX_TOKENS": "9000"})["max_tokens"], 9000)

    def test_truncated_answer_reports_tokens_and_blocks(self) -> None:
        with self.assertRaisesRegex(vision.VisionError, r"max_tokens=16000 .*tokenů: 16000, bloky: thinking"):
            self._read("deepseek", {"stop_reason": "max_tokens", "content": [{"type": "thinking"}],
                                    "usage": {"output_tokens": 16000}})


class RenderTest(unittest.TestCase):
    def test_image_is_downscaled_to_jpeg(self) -> None:
        try:
            from PIL import Image
            import render
        except ImportError:
            self.skipTest("Pillow není nainstalovaný (requirements.txt)")
        image = Image.new("RGB", (3200, 4000), "white")
        out = io.BytesIO()
        image.save(out, "PNG")
        pages = render.render(out.getvalue(), "png", 60)
        self.assertEqual(len(pages), 1)
        self.assertEqual(fetch.kind_of(pages[0]), "jpg")
        with Image.open(io.BytesIO(pages[0])) as result:
            self.assertEqual(result.width, render.MAX_WIDTH)

    def test_pdf_pages(self) -> None:
        try:
            import pypdfium2  # noqa: F401
            from PIL import Image
            import render
        except ImportError:
            self.skipTest("pypdfium2/Pillow nejsou nainstalované (requirements.txt)")
        out = io.BytesIO()
        Image.new("RGB", (595, 842), "white").save(out, "PDF", save_all=True,
                                                    append_images=[Image.new("RGB", (595, 842), "red")])
        pages = render.render(out.getvalue(), "pdf", 60)
        self.assertEqual(len(pages), 2)
        with self.assertRaises(ValueError):
            render.render(out.getvalue(), "pdf", 1)

    def test_regenerated_pdf_renders_to_same_bytes(self) -> None:
        """Otisk stránky je klíč uloženého přečtení — jiná metadata PDF ho změnit nesmí."""
        try:
            import pypdfium2  # noqa: F401
            from PIL import Image, ImageDraw
            import render
        except ImportError:
            self.skipTest("pypdfium2/Pillow nejsou nainstalované (requirements.txt)")

        def pdf(title: str, price: str) -> bytes:
            image = Image.new("RGB", (595, 842), "white")
            ImageDraw.Draw(image).text((50, 50), f"Maslo {price}", fill="red")
            out = io.BytesIO()
            image.save(out, "PDF", title=title)
            return out.getvalue()

        first, second = pdf("jedna", "39,90"), pdf("dva", "39,90")
        self.assertNotEqual(first, second)
        self.assertEqual(render.render(first, "pdf", 60), render.render(second, "pdf", 60))
        self.assertNotEqual(render.render(first, "pdf", 60), render.render(pdf("jedna", "39,80"), "pdf", 60))


if __name__ == "__main__":
    unittest.main()
