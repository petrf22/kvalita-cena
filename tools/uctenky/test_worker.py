#!/usr/bin/env python3
"""Testy parseru a workeru účtenek.

    python3 -m unittest discover -s tools/uctenky -p 'test_*.py'

Fixtures v testdata/ jsou ANONYMIZOVANÉ — reálné účtenky do repozitáře nepatří
(adresa provozovny + přesný čas nákupu identifikují zákazníka, docs/soukromi.md).
"""

from __future__ import annotations

import io
import json
import re
import sys
import tempfile
import urllib.error
import unittest
from datetime import date
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import ai_classify  # noqa: E402
import ai_pretty  # noqa: E402
import curate  # noqa: E402
import languages  # noqa: E402
import lines as lines_mod  # noqa: E402
import ocr as ocr_mod  # noqa: E402
import normalize  # noqa: E402
import locale_detect  # noqa: E402
import parse  # noqa: E402
import pretty  # noqa: E402
import replay  # noqa: E402
import result as result_mod  # noqa: E402
import worker  # noqa: E402
from profiles import coop as coop_profile  # noqa: E402
from profiles import generic  # noqa: E402

TESTDATA = Path(__file__).resolve().parent / "testdata"


def _text(name: str) -> str:
    return (TESTDATA / f"{name}.ocr.txt").read_text(encoding="utf-8")


class AlbertProfileTest(unittest.TestCase):
    def setUp(self):
        self.document = parse.build_document(_text("albert-plny"))
        self.lines = {line["rawLabel"]: line for line in self.document["lines"]}

    def test_soucet_sedi(self):
        self.assertEqual(self.document["profile"], "albert")
        self.assertTrue(self.document["totalMatches"])

    def test_jednotkova_cena_je_za_kilo_ne_zaplacena_castka(self):
        losos = self.lines["LOSOS FILET ASC"]
        self.assertEqual((losos["quantityBasis"], losos["unitPrice"], losos["lineTotal"]),
                         ("PER_KG", "289.00", "87.30"))

    def test_gramy_se_prepoctou_na_kilogramy(self):
        self.assertEqual(self.lines["SÝR VÁŽENÝ"]["quantity"], "0.25")

    def test_nasobnost_nemeni_cenu_baleni(self):
        self.assertEqual(self.lines["ROHLÍK43GR"]["unitPrice"], "2.90")

    def test_z_paticky_projde_jen_datum_a_castka(self):
        serialized = json.dumps(self.document, ensure_ascii=False)
        for leak in ("VISA", "SEQ ID", "Autoriz", "DPH", "Terminal", "bodů", "0000000"):
            self.assertNotIn(leak, serialized)
        self.assertEqual(self.document["purchasedAt"], "2026-09-07T10:15:00+02:00")

    def test_syrovy_text_pro_server_nema_paticku(self):
        text = parse.server_text(_text("albert-plny"))
        self.assertIn("LOSOS FILET ASC", text)
        for leak in ("VISA", "SEQ ID", "Autoriz", "Terminal", "bodů", "0000000"):
            self.assertNotIn(leak, text)

    def test_nesedici_soucet_se_hlasi(self):
        document = parse.build_document(_text("albert-nesedi"))
        self.assertFalse(document["totalMatches"])

    def test_celkem_s_castkou_na_dalsim_radku(self):
        # OCR nakloněné fotky zalomí součet: „Celkem" / „816,80" (účtenka 48).
        document = parse.build_document(
            "albert\nHlavní 12\n123 45 Vzorov\nJAHODY 250G 99,90 A\nCelkem\n99,90\n"
            "23/11/26 11:37 Účtenka číslo 00001\nPRODEJ\n99.90 Kc\n")
        self.assertEqual(document["printedTotal"], "99.90")
        self.assertTrue(document["totalMatches"], document["warnings"])
        self.assertEqual(document["warnings"], [])
        self.assertEqual(document["purchasedAt"], "2026-11-23T11:37:00+01:00")


class GenericProfileTest(unittest.TestCase):
    TEXT = """PEKÁRNA U MLÝNA s.r.o.
Hlavní 12
123 45 Vzorov
IČ: 12345678 DIČ: CZ12345678
TUK.ROHLIK 43G
10 x 3,50 Kč 35,00 B
CHLÉB ŠUMAVA 1200G 54,90 B
SLEVA KLUB -5,00
Celkem k úhradě 84,90 Kč
Platební karta **** 1234
30.09.2026 07:42:11 Účtenka 000123
"""

    def setUp(self):
        self.document = parse.build_document(self.TEXT)

    def test_neznamy_retezec_jde_obecnym_profilem(self):
        self.assertEqual(self.document["profile"], "obecny")
        self.assertTrue(self.document["totalMatches"], self.document["warnings"])
        self.assertEqual(self.document["merchant"]["ico"], "12345678")
        self.assertEqual(self.document["merchant"]["city"], "Vzorov")
        self.assertEqual(self.document["purchasedAt"], "2026-09-30T07:42:00+02:00")

    def test_hlavicka_neni_polozka(self):
        labels = [line["rawLabel"] for line in self.document["lines"]]
        self.assertEqual(labels[0], "TUK.ROHLIK 43G")
        self.assertNotIn("Platební karta", json.dumps(self.document, ensure_ascii=False))

    def test_payload_pripoji_klubovou_slevu_k_polozce(self):
        payload = result_mod.to_payload(self.document, self.TEXT, "glm-ocr")
        self.assertEqual(payload["status"], "PROCESSED")
        chleb = next(line for line in payload["lines"] if line["label"].startswith("CHLÉB"))
        self.assertEqual((chleb["discountAmount"], chleb["priceKind"]), ("5.00", "CLUB_CARD"))
        self.assertEqual(len(payload["lines"]), 2)
        self.assertEqual(payload["storeIco"], "12345678")


    def test_payload_neposila_cislo_karty_ani_v_syrovem_textu(self):
        payload = result_mod.to_payload(self.document, parse.server_text(self.TEXT), "glm-ocr")
        serialized = json.dumps(payload, ensure_ascii=False)
        self.assertNotIn("Platební karta", serialized)
        self.assertNotIn("**** 1234", serialized)
        self.assertIn("TUK.ROHLIK 43G", payload["rawText"])

    def test_soucet_bez_diakritiky_a_danovy_rozpis_nejsou_zbozi(self):
        text = """ČAJOVNA U MLÝNA s.r.o.
Hlavní 12
123 45 Vzorov
IČ: 12345678 DIČ: CZ12345678
08.12.2026 15:37:28 K129018
caj por 85,00
medovnik por 216,00
Soucet s DPH/VAT 301,00
Z toho DPH/VAT 12% 9,11
Dan zakl.12% 75,89
Z toho DPH/VAT 21% 37,49
Dan zakl.21% 178,51
Celkem 301,00
"""
        document = parse.build_document(text)
        self.assertEqual([line["rawLabel"] for line in document["lines"]], ["caj por", "medovnik por"])
        self.assertTrue(document["totalMatches"])
        self.assertEqual(document["warnings"], [])
        self.assertEqual(document["purchasedAt"], "2026-12-08T15:37:00+01:00")

    def test_dilci_soucet_neni_celkova_castka(self):
        head = "OBCHOD\nIČO: 12345679\nCHLEB 60,00 A\n"
        for partial in ("Mezisoučet 60,00\nSoucet bez DPH 53,57\nDPH 6,43\nSoucet s DPH 60,00\n",
                        "Soucet bez DPH 53,57\nDPH 6,43\n", "Součet bez DPH 53,57\n", "Celkem bez DPH 53,57\n",
                        "Celkem DPH 6,43\n", "Celkem základ daně 53,57\n", "Soucet DPH 6,43\n"):
            with self.subTest(partial=partial):
                document = parse.build_document(head + partial + "Celkem 60,00\n")
                self.assertEqual((document["printedTotal"], document["totalMatches"]), ("60.00", True))
                self.assertEqual([line["rawLabel"] for line in document["lines"]], ["CHLEB"])

    def test_tvary_celkove_castky(self):
        for label in ("Soucet s DPH/VAT", "Součet", "Součet Kč", "Součet vč. DPH:", "Soucet CZK", "Celkem s DPH",
                      "Celkem včetně DPH", "Celkem k uhrade", "K ÚHRADĚ", "Celkem Kč:", "Total DPH/VAT incl."):
            with self.subTest(label=label):
                document = parse.build_document(f"OBCHOD\nIČO: 12345679\nCHLEB 301,00 A\n{label} 301,00\n")
                self.assertEqual(document["printedTotal"], "301.00")

    def test_bez_celkove_castky_se_syrovy_text_neposila(self):
        self.assertIsNone(parse.server_text("TUK.ROHLIK 43G 3,50 B\nPlatební karta **** 1234"))

    def test_maskovane_cislo_karty_vypadne_i_nad_patickou(self):
        text = parse.server_text("CHLÉB 54,90 B\nKarta XXXXXXXXXXXX1234\nCelkem k úhradě 54,90 Kč")
        self.assertNotIn("1234", text)


class LocaleTest(unittest.TestCase):
    """Země a měna z textu účtenky (locale_detect.py)."""

    def check(self, text, country, currency, printed):
        found = locale_detect.detect([text])
        self.assertEqual((found.country, found.currency, found.currency_printed), (country, currency, printed))

    def test_mena_u_souctu(self):
        self.check("CELKOM: 9.91 EUR", None, "EUR", True)
        self.check("Celkem k úhradě 49,90 Kč", "CZ", "CZK", True)

    def test_mena_z_hlavicky_sloupce(self):
        # normalize.is_noise takový řádek zahazuje, proto detect čte syrový text.
        self.check("REWE\nUID Nr.: DE349453536\nEUR\nBROT 1,99", "DE", "EUR", True)
        self.check("-------Kč---\nROHLIK 3,90 A", "CZ", "CZK", True)

    def test_prepocet_na_eura_neni_mena_ceske_uctenky(self):
        self.check("IČO: 64945880 DIČ: CZ64945880\nROHLIK 3,90 A\nCelkem 249,00\nZaplaceno 249,00 Kč\n"
                   "Celkem EUR 9,96", "CZ", "CZK", True)
        self.check("2 ks x 3,90 Kč/ks 7,80\nCelkem 7,80\nCelkem EUR 0,31", "CZ", "CZK", True)

    def test_eur_mimo_castku_menu_neurci(self):
        self.check("ROHLIK 3,90 A\nCelkem 3,90\nKurz 1 EUR = 25,00", None, "CZK", False)
        # Popisek IČO sám nerozhodne a kurz není důkaz Slovenska.
        self.check("IČO: 12345678\nROHLIK 5,00 A\nCelkem 5,00\nKurz 1 EUR = 25,00", None, "CZK", False)

    def test_mena_ze_statu_kdyz_neni_vytistena(self):
        self.check("IČ DPH: SK2020123456\nRožok 0,14", "SK", "EUR", False)

    def test_slovensko_bez_dic_podle_ico_psc_a_slov(self):
        header = "NK.SERVIS s.r.o.\nSmolník 477\n05566 Smolník\nIČO: 45656789\n"
        self.check(header + "CELKOM: 9.91 EUR", "SK", "EUR", True)
        self.check(header + "Rožok 0,14", "SK", "EUR", False)
        self.check("Vzor\nIČO: 45656789\nCELKOM: 9.91 EUR", "SK", "EUR", True)
        self.check("Vzor\nPrevádzka:\nCELKOM: 9.91 EUR", "SK", "EUR", True)
        merchant = parse.build_document(header + "Rožok 1 KS 0.14 A\nCELKOM: 0.14 EUR")["merchant"]
        self.assertEqual((merchant["country"], merchant["postalCode"], merchant["ico"]), ("SK", "05566", "45656789"))

    def test_slovenske_ic_dph_i_se_zkomolenym_popiskem(self):
        for line in ("IČ DPH: SK2020123456", "lČ DPH: SK2020123456", "IČ. DPH: SK2020123456",
                     "DlČ: SK2020123456", "DIČ:SK 2020 123 456", "SK2020123456"):
            with self.subTest(line=line):
                self.check(f"Vzor\n{line}\nCELKOM: 9.91 EUR", "SK", "EUR", True)
        self.check("Vzor\nIBAN SK31 1200 0000 1987 4263 7541\nCELKOM: 9.91 EUR", None, "EUR", True)
        self.check("Vzor\nIBAN SK3112000000198742637541\nCELKOM: 9.91 EUR", None, "EUR", True)

    def test_stat_z_dic_pod_popiskem_v_jinem_jazyce_i_bez_nej(self):
        cases = {
            "ATU12345678": "AT", "BTW BE 0123.456.789": "BE", "BG123456789": "BG", "DE123456789": "DE",
            "CVR/moms DK12345678": "DK", "NIF: ESB12345678": "ES", "ALV FI12345678": "FI",
            "N° TVA: FR40303265045": "FR", "TVA FR 40 303265045": "FR", "PDV ID: HR12345678901": "HR",
            "OIB: 12345678901": "HR", "Adószám: HU12345678": "HU", "P.IVA IT12345678901": "IT",
            "Partita IVA: 12345678901": "IT", "PVM LT123456789": "LT", "PVN LV12345678901": "LV",
            "BTW NL123456789B01": "NL", "NIP: 123-456-78-90": "PL", "NIF PT123456789": "PT",
            "CIF: RO12345678": "RO", "SE123456789001": "SE", "ID za DDV: SI12345678": "SI", "EL123456789": "GR",
            "VAT No GB 123 4567 89": "GB", "CHE-123.456.789 MWST": "CH",
            "CZ64945880": "CZ", "CZ1234567890": "CZ", "IE1234567T": "IE", "IE1234567TW": "IE", "IE1X23456T": "IE",
        }
        for line, country in cases.items():
            with self.subTest(line=line):
                self.assertEqual(locale_detect.detect([f"Vzor\n{line}\nX 1,00"]).country, country)

    def test_mena_a_pasmo_kazdeho_statu_z_dic(self):
        for country in set(normalize.VAT_PREFIX_COUNTRY.values()):
            self.assertIn(country, locale_detect._RECEIPT_CURRENCY)  # noqa: SLF001
        self.check("Vzor\nNIF PT123456789\nX 1,00", "PT", "EUR", False)
        self.check("Vzor\nSE123456789001\nX 1,00", "SE", "SEK", False)
        self.check("Vzor\nmoms DK12345678\nX 1,00", "DK", "DKK", False)
        # Euro u ceny švédskému DIČ odporuje — může být dodavatele.
        self.check("Vzor\nSE123456789001\nTotal 1,00 EUR", None, "EUR", True)

    def test_rodne_cislo_z_dic_se_neposila(self):
        merchant = parse.build_document("Vzor\nCZ1234567890\nROHLIK 5,00 A\nCelkem 5,00")["merchant"]
        self.assertEqual(merchant["country"], "CZ")
        self.assertNotIn("ico", merchant)

    def test_cislo_podobne_dic_stat_neurci(self):
        for line in ("IE12345678", "Doklad SI12345678", "DE89370400440532013000", "Tel de 912 345 678", "KOD123456789"):
            with self.subTest(line=line):
                self.assertIsNone(locale_detect.detect([f"Vzor\n{line}\nX 1,00"]).country)
        # DIČ německého dodavatele na české účtence.
        self.check("Vzor\nDE123456789\nCelkem 49,90 Kč", "CZ", "CZK", True)

    def test_ceska_uctenka_bez_dic_neni_slovenska(self):
        self.check("Vzor\n111 11 Praha\nIČO: 45656789\nROHLIK 3,90\nCelkem 3,90", None, "CZK", False)
        self.check("Vzor\n111 11 Praha\nIČO: 45656789\nCelkem EUR 0,31", None, "EUR", True)
        self.check("Vzor\nIČO: 45656789\nCelkem 249,00 Kč\nCelkem EUR 9,96", "CZ", "CZK", True)

    def test_cas_nakupu_je_v_pasmu_statu(self):
        cases = {
            ("DIČ: CZ64945880", "15.12.2026 14:57"): "2026-12-15T14:57:00+01:00",
            ("IČ DPH: SK2020123456", "15-12-2026 14:57"): "2026-12-15T14:57:00+01:00",
            ("VAT No. GB123456789", "15/12/2026 14:57"): "2026-12-15T14:57:00+00:00",
            ("VAT No. GB123456789", "15/07/2026 14:57"): "2026-07-15T14:57:00+01:00",
            ("VAT No. RO12345678", "15.12.2026 14:57"): "2026-12-15T14:57:00+02:00",
            ("VAT No. BG123456789", "15.12.2026 14:57"): "2026-12-15T14:57:00+02:00",
            ("VAT No. HU12345678", "2026.12.15. 14:57"): "2026-12-15T14:57:00+01:00",
            ("VAT No. HU12345678", "2026. 12. 15. 14:57"): "2026-12-15T14:57:00+01:00",
            ("NIF PT123456789", "15.12.2026 14:57"): "2026-12-15T14:57:00+00:00",
            ("VAT IE1234567T", "15.12.2026 14:57"): "2026-12-15T14:57:00+00:00",
            ("ALV FI12345678", "15.12.2026 14:57"): "2026-12-15T14:57:00+02:00",
            ("EL123456789", "15.12.2026 14:57"): "2026-12-15T14:57:00+02:00",
            ("CY12345678X", "15.12.2026 14:57"): "2026-12-15T14:57:00+02:00",
            ("PVM LT123456789", "15.12.2026 14:57"): "2026-12-15T14:57:00+02:00",
            ("Obchod bez DIČ", "15.12.2026 14:57"): "2026-12-15T14:57:00+01:00",
        }
        for (vat, printed), expected in cases.items():
            with self.subTest(vat=vat, printed=printed):
                document = parse.build_document(f"Obchod\n{vat}\nX 1,00 A\nSuma 1,00\n{printed}")
                self.assertEqual(document["purchasedAt"], expected)

    def test_dic_az_v_paticce(self):
        self.check("LIDL\n" + "Brot 1,99 B\n" * 20 + "UST-ID-NR: DE813758711\nBetrag 2,16 EUR", "DE", "EUR", True)


class SlovakTest(unittest.TestCase):
    HEADER = "VZOR s.r.o.\nSídlo 1\n11111 Hlavné\nIČ DPH: SK2020123456\n"

    def document(self, body):
        return parse.build_document(self.HEADER + body)

    def test_adresa_prodejny_ne_sidla(self):
        merchant = self.document("Prevádzka:\nHlavná 2\n22222 Vzorovce\nRožok 1 KS 0.14 A\nCELKOM: 0.14 EUR")["merchant"]
        self.assertEqual((merchant["street"], merchant["postalCode"], merchant["city"]), ("Hlavná 2", "22222", "Vzorovce"))

    def test_spolu_z_rozpisu_dph_neni_soucet(self):
        document = self.document("Rožok 4 ks * 0,14 0,56 E\nNA UHRADU EUR 0,56\nSPOLU: 0,53 0,03")
        self.assertEqual(document["printedTotal"], "0.56")
        self.assertTrue(document["totalMatches"])

    def test_zaokruhlenie_je_v_souctu(self):
        document = self.document("Rožok 1 KS 0.14 A\nSPOLU 0.14\nZAOKRÚHLENIE 0.01\nK ÚHRADE 0.15 EUR")
        self.assertEqual([line["rawLabel"] for line in document["lines"]], ["Rožok"])
        self.assertTrue(document["totalMatches"], document["warnings"])

    def test_vahove_zbozi_ma_cenu_za_kg_v_obou_poradich(self):
        for line in ("0,774 KG * 2,50 1,94 B", "2.50 * 0.774 KG 1.94 B"):
            with self.subTest(line=line):
                item = self.document(f"Mandarínky (KG)\n{line}\nCELKOM: 1.94 EUR")["lines"][0]
                self.assertEqual((item["rawLabel"], item["quantity"], item["quantityBasis"], item["unitPrice"]),
                                 ("Mandarínky (KG)", "0.774", "PER_KG", "2.50"))

    def test_nesedici_nasobek_je_varovani(self):
        document = self.document("Rožok\n2 KS * 0,14 0,56 A\nCELKOM: 0.56 EUR")
        self.assertTrue(any("neodpovídá zaplacené" in warning for warning in document["warnings"]))

    def test_slovenske_tesco_necte_cesky_profil(self):
        document = parse.build_document("TESCO STORES SR\nIČ DPH: SK2020123456\nRožok 1 KS 0.14 A\nCELKOM: 0.14 EUR")
        self.assertEqual((document["profile"], document["currency"]), ("obecny-sk", "EUR"))

    def test_paticka_se_na_server_neposila(self):
        for total in ("CELKOM: 0.14 EUR", "NA ÚHRADU EUR 0,14"):
            text = parse.server_text(f"{self.HEADER}Rožok 1 KS 0.14 A\n{total}\nPAN: ####1234\nAUTCOD:ABC")
            self.assertTrue(text.endswith(total), text)

    def test_cislo_karty_neni_radek_ani_bez_souctu(self):
        document = self.document("Rožok 1 KS 0.14 A\nOnline ############1234\nPAN: [L] *********1234")
        self.assertEqual([line["rawLabel"] for line in document["lines"]], ["Rožok"])

    def test_payload_nese_zemi_a_vytistenou_menu(self):
        payload = result_mod.to_payload(self.document("Rožok 1 KS 0.14 A\nCELKOM: 0.14 EUR"), None, "test")
        self.assertEqual((payload["storeCountry"], payload["currency"], payload["currencyPrinted"]), ("SK", "EUR", True))

    def test_citelny_nazev_bez_cisla_zbozi(self):
        self.assertEqual(pretty.pretty_label("1052 - Horalka 50 g", None, pretty.load_dictionary("cs")).text, "Horalka 50 g")


class HeaderIdTest(unittest.TestCase):
    """IČO, DIČ a název obchodu z hlavičky, i když je useknutá nebo ji OCR zkomolí."""

    # Horní okraj useknutý — název chybí a OCR přečetlo „IČO" jako „ICU" (2026-11-08).
    CUT = """ICU: 64945880
DIČ: CZ64945880
MŠT. SOUD PRAHA C/42812
TUK.ROHLIK 43G
10 x 3,50 Kč 35,00 B
Celkem k úhradě 35,00 Kč
30.09.2026 07:42:11
"""

    def test_useknuta_hlavicka_ico_ze_zkomoleneho_popisku_a_bez_nazvu(self):
        document = parse.build_document(self.CUT)
        merchant = document["merchant"]
        self.assertEqual(merchant["ico"], "64945880")
        self.assertEqual(merchant["country"], "CZ")
        self.assertNotIn("rawName", merchant)
        self.assertEqual([line["rawLabel"] for line in document["lines"]], ["TUK.ROHLIK 43G"])
        self.assertEqual(document["warnings"], [])

    def test_ulice_nad_psc_neni_nazev(self):
        document = parse.build_document("Hlavní 12\n123 45 Vzorov\n" + self.CUT)
        merchant = document["merchant"]
        self.assertNotIn("rawName", merchant)
        self.assertEqual((merchant["street"], merchant["city"]), ("Hlavní 12", "Vzorov"))

    def test_zkomoleny_popisek_bez_platne_kontrolni_cislice_ico_neni(self):
        self.assertIsNone(generic.find_ico(["ICU: 64945881"]))
        self.assertEqual(generic.find_ico(["JČO: 27160840"]), "27160840")
        self.assertEqual(generic.find_ico(["IC0: 00031747"]), "00031747")

    def test_dic_fyzicke_osoby_neni_ico_a_neodchazi(self):
        document = parse.build_document(self.CUT.replace("ICU: 64945880\nDIČ: CZ64945880",
                                                         "Řeznictví Novák\nDIČ: CZ7801011234"))
        self.assertNotIn("ico", document["merchant"])
        self.assertEqual(document["merchant"]["country"], "CZ")
        self.assertNotIn("7801011234", json.dumps(document))

    def test_stat_podle_prefixu_dic_v_ruznych_jazycich(self):
        cases = {"USt-IdNr.: DE123456789": "DE", "UID: ATU12345678": "AT", "IČ DPH: SK2020123456": "SK",
                 "VAT No. GB123456789": "GB", "VAT Number: EL123456789": "GR", "DIC: CZ64945880": "CZ",
                 "NIP: 5260250929": None, "Tel: 123456789": None}
        for line, country in cases.items():
            with self.subTest(line=line):
                self.assertEqual(generic.find_vat_country([line]), country)

    def test_dic_statu_bez_profilu_je_varovani(self):
        document = parse.build_document(self.CUT.replace("ICU: 64945880\nDIČ: CZ64945880",
                                                         "Sklep Vzor\nNIP: PL5260250995"))
        self.assertEqual(document["merchant"]["country"], "PL")
        self.assertTrue(any("ze státu PL" in warning for warning in document["warnings"]), document["warnings"])

    def test_polozka_s_kratkym_cislem_za_nip_neni_dic(self):
        # „NIP" je tu název zboží a 250ML gramáž — položka nesmí zmizet v hlavičce.
        document = parse.build_document("NIP 250ML 49,90 A\nCelkem k úhradě 49,90 Kč\n30.09.2026 07:42:11\n")
        self.assertEqual([line["rawLabel"] for line in document["lines"]], ["NIP 250ML"])
        self.assertTrue(document["totalMatches"], document["warnings"])
        self.assertEqual(generic.find_vat_country(["VAT No. IE1234567X"]), "IE")

    def test_kontrolni_cislice_ica(self):
        for code in ("64945880", "27160840", "00031747"):
            self.assertTrue(normalize.is_valid_ico(code), code)
        self.assertFalse(normalize.is_valid_ico("12345678"))
        self.assertFalse(normalize.is_valid_ico("6494588"))


class InfoLineTest(unittest.TestCase):
    """Tištěné poznámky bez údaje o zboží nejsou položky ani varování."""

    BILLA = """OBCHOD VZOR
Hlavní 12
123 45 Vzorov
IČ: 12345678
SIRUP CERNY BEZ B 94,90
SLEVA -35,00
(SIRUP CERNY BEZ 59,90)
SIRUP CERNY BEZ B 94,90
SLEVA -35,00
(SIRUP CERNY BEZ 59,90)
KOLONÁDA B 104,90
Celkem Kč 224,70
30.09.2026 07:42:11
"""

    ALBERT = """albert
Hlavní 12
123 45 Vzorov
WHISKY 0,7L
2 x 499,00 Kč 998,00 B
Věkový limit
Celkem 998,00
30/09/26 07:42 Účtenka číslo 00001
"""

    def _kinds(self, document: dict) -> list[str]:
        return [line["kind"] for line in document["lines"]]

    def test_cena_po_sleve_v_zavorce_neni_polozka(self):
        document = parse.build_document(self.BILLA)
        self.assertTrue(document["totalMatches"], document["warnings"])
        self.assertEqual(document["warnings"], [])
        self.assertNotIn(lines_mod.UNKNOWN, self._kinds(document))
        payload = result_mod.to_payload(document, self.BILLA, "glm-ocr")
        self.assertEqual([line["discountAmount"] for line in payload["lines"]], ["35.00", "35.00", None])

    def test_nesedici_cena_po_sleve_se_hlasi(self):
        document = parse.build_document(self.BILLA.replace("(SIRUP CERNY BEZ 59,90)", "(SIRUP CERNY BEZ 50,00)", 1))
        self.assertEqual(document["warnings"], ["cena po slevě '(SIRUP CERNY BEZ 50,00)' nesedí s položkou nad ní"])

    def test_vekovy_limit_neni_polozka(self):
        document = parse.build_document(self.ALBERT)
        self.assertEqual(document["profile"], "albert")
        self.assertTrue(document["totalMatches"], document["warnings"])
        self.assertEqual(document["warnings"], [])
        self.assertEqual(self._kinds(document), [lines_mod.ITEM])

    def test_vekovy_limit_neschova_nazev_bez_ceny(self):
        document = parse.build_document(self.ALBERT.replace("2 x 499,00 Kč 998,00 B\n", ""))
        self.assertEqual(self._kinds(document), [lines_mod.UNKNOWN])
        self.assertEqual(document["warnings"][0], "nerozpoznaný tvar řádku: 'WHISKY 0,7L'")


class WeightUnitTest(unittest.TestCase):
    """Základ PER_KG/PER_L znamená cenu za kg/l — g a ml se převádí v množství i v ceně."""

    def _item(self, raw: str) -> lines_mod.ParsedLine:
        return lines_mod.parse_item_lines([raw]).lines[0]

    def test_cena_za_gram_se_prevede_na_cenu_za_kilo(self):
        line = self._item("Syr 200 g x 0,25 Kč/g 50,00 A")
        self.assertEqual((line.quantity, line.quantity_basis, line.unit_price),
                         (Decimal("0.2"), lines_mod.PER_KG, Decimal("250.00")))

    def test_kilogramy_zustanou_beze_zmeny(self):
        line = self._item("SYR EIDAM 0,200 kg x 250,00 Kč/kg 50,00 A")
        self.assertEqual((line.quantity, line.unit_price), (Decimal("0.200"), Decimal("250.00")))

    def test_cena_za_mililitr_se_prevede_na_cenu_za_litr(self):
        line = self._item("OLEJ 500 ml x 0,05 Kč/ml 25,00 A")
        self.assertEqual((line.quantity, line.quantity_basis, line.unit_price),
                         (Decimal("0.5"), lines_mod.PER_L, Decimal("50.00")))

    def test_mnozstvi_krat_cena_dal_sedi_na_zaplacenou_castku(self):
        line = self._item("Syr 200 g x 0,25 Kč/g 50,00 A")
        self.assertEqual(line.quantity * line.unit_price, line.line_total)

    def test_znacka_vahoveho_zbozi_na_vlastnim_radku_patri_k_nazvu(self):
        # OCR zalomilo značku „E" z konce názvu na samostatný řádek (Albert).
        parsed = lines_mod.parse_item_lines(
            ["KURECI PRSNI RIZKY", "E", "0,929 kg x 229,00 Kč/kg 212,70 A"])
        self.assertEqual(parsed.warnings, [])
        self.assertEqual([(line.kind, line.raw_label, line.quantity) for line in parsed.lines],
                         [(lines_mod.ITEM, "KURECI PRSNI RIZKY", Decimal("0.929"))])

    def test_osamocena_znacka_bez_nazvu_se_dal_hlasi(self):
        parsed = lines_mod.parse_item_lines(["BOROVKY 250G 69,90 A", "E"])
        self.assertEqual(parsed.warnings, ["nerozpoznaný tvar řádku: 'E'"])


class DetachedPriceTest(unittest.TestCase):
    """Nakloněná fotka: OCR vypíše ceny na samostatné řádky nad název i pod něj (účtenka 48)."""

    BLOCK = [
        "99,90 A", "E", "JAHODY 250G",
        "132,90 A", "KURECI PRSNI RIZKY", "1,023 kg x 129,90 Kc/kg",
        "119,90 A", "BORUVKY 250G",
        "54,90 A", "TOUST VICE.B500G",
        "NP BIO TVAR.ODT.250G", "4 x 19,90 Kc", "79,60 A",
        "KURECI SUNKA ZAUZ.NJ", "0,198 kg x 229,00 Kc/kg", "45,30 A",
        "MONSTER UL.STRA.0,5L", "44,90 B",
        "MALINY 125G", "2 x 69,90 Kc", "139,80 A",
    ]

    def _summary(self, parsed):
        return [(line.kind, line.raw_label, line.quantity, line.quantity_basis, line.unit_price,
                 line.line_total, line.vat_code) for line in parsed.lines]

    def test_ceny_se_prirazuji_podle_poradi(self):
        parsed = lines_mod.parse_item_lines(self.BLOCK)
        D, ITEM, PKG, KG = Decimal, lines_mod.ITEM, lines_mod.PACKAGE, lines_mod.PER_KG
        self.assertEqual(self._summary(parsed), [
            (ITEM, "JAHODY 250G", D(1), PKG, D("99.90"), D("99.90"), "A"),
            (ITEM, "KURECI PRSNI RIZKY", D("1.023"), KG, D("129.90"), D("132.90"), "A"),
            (ITEM, "BORUVKY 250G", D(1), PKG, D("119.90"), D("119.90"), "A"),
            (ITEM, "TOUST VICE.B500G", D(1), PKG, D("54.90"), D("54.90"), "A"),
            (ITEM, "NP BIO TVAR.ODT.250G", D(4), PKG, D("19.90"), D("79.60"), "A"),
            (ITEM, "KURECI SUNKA ZAUZ.NJ", D("0.198"), KG, D("229.00"), D("45.30"), "A"),
            (ITEM, "MONSTER UL.STRA.0,5L", D(1), PKG, D("44.90"), D("44.90"), "B"),
            (ITEM, "MALINY 125G", D(2), PKG, D("69.90"), D("139.80"), "A"),
        ])
        self.assertEqual(parsed.warnings,
                         ["8 cen odtržených od názvů (nakloněná fotka) přiřazeno podle pořadí"])

    def test_nesedi_pocet_cen_a_polozek_blok_zustane(self):
        block = [raw for raw in self.BLOCK if raw != "MONSTER UL.STRA.0,5L"]
        parsed = lines_mod.parse_item_lines(block)
        self.assertEqual(parsed.warnings[0],
                         "8 cen bez názvu a 7 položek bez ceny — ceny se nedají přiřadit podle pořadí")
        self.assertIn(lines_mod.UNKNOWN, [line.kind for line in parsed.lines])

    def test_nesedi_mnozstvi_s_cenou_blok_zustane(self):
        block = [("79,00 A" if raw == "79,60 A" else raw) for raw in self.BLOCK]
        parsed = lines_mod.parse_item_lines(block)
        self.assertEqual(parsed.warnings[0],
                         "cena '79,00 A' nesedí s množstvím u '4 x 19,90 Kc' — "
                         "ceny se nedají přiřadit podle pořadí")
        self.assertIn(lines_mod.UNKNOWN, [line.kind for line in parsed.lines])

    def test_vazene_zbozi_mimo_zaokrouhleni_neprojde(self):
        # 0,198 × 229,00 = 45,342; 45,50 už není zaokrouhlení na 0,10 Kč.
        block = [("45,50 A" if raw == "45,30 A" else raw) for raw in self.BLOCK]
        self.assertIn("nesedí s množstvím", lines_mod.parse_item_lines(block).warnings[0])

    def test_blok_bez_odtrzene_ceny_se_nemeni(self):
        block = ["KURECI PRSNI RIZKY", "E", "0,929 kg x 229,00 Kč/kg 212,70 A",
                 "3.000 ks x 36.90 Kč /ks", "Balsýr bloček 200g C 110.70"]
        self.assertEqual(lines_mod.reattach_detached_prices(block), (block, []))

    def test_cela_uctenka_albert(self):
        text = "\n".join(["albert", "Hlavní 12", "123 45 Vzorov", *self.BLOCK, "Celkem", "717,20",
                          "23/11/26 11:37 Účtenka číslo 00001"])
        document = parse.build_document(text)
        self.assertTrue(document["totalMatches"], document["warnings"])
        self.assertEqual(len(document["lines"]), 8)
        self.assertEqual(document["purchasedAt"], "2026-11-23T11:37:00+01:00")


class PreQuantityTest(unittest.TestCase):
    """Penny tiskne množství NAD název a sazbu DPH PŘED částku (anonymizovaný tvar)."""

    TEXT = """PENNY.
PENNY MARKET S.R.O.
Nádražní 1, 10000 Vzorov
IČO: 12345678
DIČ: CZ12345678
MĚST. SOUD PRAHA C/00000
Datum: 06.09.2026    Čas: 13:07:15
Kč
3.000 ks x 36.90 Kč /ks
Balsýr bloček 47% 200g C 110.70
0.512 kg x 49.90 Kč /kg
Banány C 25.55
Celkem Kč 136.25
PRIJATO plateb.karta 136.25
06.09.2026 13:07:26
xxxx xxxx xxxx 0000
"""

    def test_cena_za_kus_ne_zaplacena_castka(self):
        document = parse.build_document(self.TEXT)
        self.assertTrue(document["totalMatches"], document["warnings"])
        balsyr, banany = [line for line in document["lines"] if line["kind"] == lines_mod.ITEM]
        self.assertEqual((balsyr["rawLabel"], balsyr["quantity"], balsyr["unitPrice"]),
                         ("Balsýr bloček 47% 200g", "3", "36.90"))
        self.assertEqual((banany["quantityBasis"], banany["unitPrice"], banany["lineTotal"]),
                         ("PER_KG", "49.90", "25.55"))
        self.assertEqual(document["purchasedAt"], "2026-09-06T13:07:00+02:00")
        self.assertNotIn("xxxx", json.dumps(document))

    # Vážené zboží se značkou zadání hmotnosti, datum a čas na dvou řádcích, mezisoučet
    # a zaokrouhlení nad celkovou částkou (hotovost) — anonymizovaný tvar reálné účtenky.
    WEIGHED = """PENNY.
PENNY MARKET S.R.O.
Nádražní 1, 10000 Vzorov
000 VZOROV
IČO: 12345678
DIČ: CZ12345678
MĚST. SOUD PRAHA C/00000
Datum: 07.09.2026
Cas: 10:15:00
Kč
0.526 kg (E) x 109.90 Kč /kg
Kuř. prs.řízkyDM C 57.81
0.575 kg (V) x 109.90 Kč /kg
Kuř. prs.řízkyDM C 63.19
6.000 ks x 2.90 Kč /ks
Rohlík 43g C 17.40
Mezisoučet Kč 138.40
Zaokrouhlení Kč -0.40
Celkem Kč 138.00
PRIJATO v hotovosti 200.00
VRACENO Kč 62.00
Vážená položka byla zadána:
(V) = z pokladní váhy
"""

    def test_vazene_zbozi_se_znackou_zadani_a_zaokrouhleni(self):
        document = parse.build_document(self.WEIGHED)
        self.assertEqual(document["warnings"], [])
        # Zaokrouhlení (-0,40) je víc než tolerance součtu — musí se připočíst, ne tolerovat.
        self.assertTrue(document["totalMatches"])
        self.assertEqual((document["computedTotal"], document["printedTotal"]), ("138.00", "138.00"))
        items = document["lines"]
        self.assertEqual([line["kind"] for line in items], [lines_mod.ITEM] * 3)
        self.assertEqual([(line["quantity"], line["quantityBasis"], line["unitPrice"]) for line in items],
                         [("0.526", "PER_KG", "109.90"), ("0.575", "PER_KG", "109.90"),
                          ("6", "PACKAGE", "2.90")])
        self.assertEqual(document["purchasedAt"], "2026-09-07T10:15:00+02:00")

    # Účtenka 47 (2026-11-17): hotovost, takže v patičce chybí řádek s datem a čas je jen
    # v hlavičce na stejném řádku jako datum; vážené zboží se dvěma značkami a tárou pod nimi.
    WEIGHED_TARE = """PENNY.
PENNY MARKET S.R.O.
Nádražní 1, 10000 Vzorov
IČO: 12345678
DIČ: CZ12345678
MĚST. SOUD PRAHA C/00000
Datum: 05.09.2026 Čas: 11:29:08
1.000 ks x 18.90 Kč /ks
Salát rybí s jogurt.135g C 18.90
0.800 kg (N)(V) x 69.90 Kč /kg
0.002 kg (PT)
Citrony C 55.92
SLEVA -28.00
(Citrony 27.92)
Mezisoučet Kč 46.82
Zaokrouhlení Kč 0.18
Celkem Kč 47.00
PRIJATO v hotovosti 100.00
VRÁCENO Kč 53.00
Vážená položka byla zadána:
(V) = z pokladní váhy
"""

    def test_vazene_zbozi_s_tarou_a_datum_s_casem_na_jednom_radku(self):
        document = parse.build_document(self.WEIGHED_TARE)
        self.assertEqual(document["warnings"], [])
        self.assertTrue(document["totalMatches"])
        self.assertEqual([line["kind"] for line in document["lines"]],
                         [lines_mod.ITEM, lines_mod.ITEM, lines_mod.DISCOUNT])
        citrony = document["lines"][1]
        # Cena za kg, ne zaplacených 55,92 za „balení".
        self.assertEqual((citrony["rawLabel"], citrony["quantity"], citrony["quantityBasis"],
                          citrony["unitPrice"], citrony["lineTotal"]),
                         ("Citrony", "0.8", "PER_KG", "69.90", "55.92"))
        self.assertEqual(document["purchasedAt"], "2026-09-05T11:29:00+02:00")


    def test_dvojtecka_misto_desetinne_tecky_v_cene_za_jednotku(self):
        # Účtenka 24 (2026-11-08): OCR přečetlo „49.90" jako „49:90" a řádek se ztratil.
        document = parse.build_document(self.TEXT.replace("3.000 ks x 36.90", "3.000 ks x 36:90"))
        self.assertEqual(document["warnings"], [])
        balsyr = next(line for line in document["lines"] if line["kind"] == lines_mod.ITEM)
        self.assertEqual((balsyr["quantity"], balsyr["unitPrice"], balsyr["lineTotal"]), ("3", "36.90", "110.70"))
        self.assertEqual([line["kind"] for line in document["lines"]], [lines_mod.ITEM] * 2)

    def test_mnozstvi_krat_cena_nesedi_s_castkou(self):
        document = parse.build_document(self.TEXT.replace("3.000 ks x 36.90", "3.000 ks x 38.90"))
        self.assertTrue(any("nesedí s částkou u 'Balsýr bloček 47% 200g'" in warning
                            for warning in document["warnings"]), document["warnings"])

    def test_cas_s_dvojteckou_neni_castka(self):
        self.assertIsNone(normalize.AMOUNT_RE.search("Čas: 13:07:15"))
        self.assertEqual(normalize.parse_amount("49:90"), Decimal("49.90"))


class SegmentsTest(unittest.TestCase):
    def test_prekryv_dvou_casti_se_nezapocita_dvakrat(self):
        first = "albert\nNádražní 1\n100 00 Vzorov\nROHLÍK43GR\n5 x 2,90 Kč 14,50 A\nGRAN MORAV.STR.100G 59,90 A"
        second = "5 x 2,90 Kč 14,50 A\nGRAN MORAV.STR.100G 59,90 A\nMLÉKO 1L 24,90 A\nCelkem 99,30\n07/09/26 10:15"
        document = parse.build_document([first, second])
        self.assertTrue(document["totalMatches"], document["warnings"])
        self.assertEqual(len(document["lines"]), 3)


    def test_prekryv_precteny_ocr_trochu_jinak_se_take_pozna(self):
        first = "BILLA\n251 01 ŘÍCANY U PRAHY\nČF ŽAMPIONY 300G 47,90 B\nORBIT REFRESHER 69,90 B"
        second = "ČF ZAMPIONY 300G 47,90 B\nORBIT REFRESHER 69,90 B\nPIZZA SE SUNKOU 19,90 B\nCelkem 137,70\n30.08.2026 11:10"
        document = parse.build_document([first, second])
        self.assertTrue(document["totalMatches"], document["warnings"])

    def test_ruzna_cena_neni_tentyz_radek(self):
        merged = parse.merge_segments(["A\nROHLIK 3,90 A", "ROHLIK 4,90 A\nB"])
        self.assertEqual(merged, ["A", "ROHLIK 3,90 A", "ROHLIK 4,90 A", "B"])

    def test_horni_okraj_dilu_useknul_castku(self):
        # Druhý díl začíná řádkem, kterému okraj snímku usekl částku slevy (Billa).
        first = "BILLA\n251 01 Vzorov\nSIRUP B 94,90\nSLEVA -35,00\nKOLONÁDA B 104,90\nLAZ. OP. B 104,90"
        second = "SLEVA\nKOLONADA B 104,90\nLAZ. OP. B 104,90\nPIZZA B 19,90\nCelkem 289,60\n30.08.2026 11:10"
        document = parse.build_document([first, second])
        self.assertTrue(document["totalMatches"], document["warnings"])
        self.assertEqual(document["warnings"], [])
        self.assertEqual([line["rawLabel"] for line in document["lines"]],
                         ["SIRUP", "SLEVA", "KOLONÁDA", "LAZ. OP.", "PIZZA"])

    def test_spodni_okraj_dilu_useknul_castku(self):
        merged = parse.merge_segments(["A\nROHLIK 3,90 A\nMLEKO 24,90 A\nSLEVA",
                                       "ROHLIK 3,90 A\nMLEKO 24,90 A\nSLEVA -5,00\nB"])
        self.assertEqual(merged, ["A", "ROHLIK 3,90 A", "MLEKO 24,90 A", "SLEVA -5,00", "B"])

    def test_useknuty_radek_s_jinou_castkou_neni_prekryv(self):
        merged = parse.merge_segments(["A\nSLEVA -35,00\nROHLIK 3,90 A\nMLEKO 24,90 A",
                                       "SLEVA -20,00\nROHLIK 3,90 A\nMLEKO 24,90 A\nB"])
        self.assertEqual(len(merged), 8)

    def test_useknuty_radek_s_jedinou_shodou_neni_prekryv(self):
        # Jeden shodný řádek je na spárování useknutého okraje málo — mohla by to být náhoda.
        merged = parse.merge_segments(["A\nSLEVA -35,00\nROHLIK 3,90 A", "SLEVA\nROHLIK 3,90 A\nB"])
        self.assertEqual(merged, ["A", "SLEVA -35,00", "ROHLIK 3,90 A", "SLEVA", "ROHLIK 3,90 A", "B"])


class StatusTest(unittest.TestCase):
    def test_obrazek_bez_castek_neni_uctenka(self):
        document = parse.build_document("Kočka na gauči\nnějaký text")
        self.assertEqual(result_mod.status_of(document), "NOT_A_RECEIPT")

    def test_castky_bez_polozek_jsou_necitelne(self):
        document = parse.build_document("Celkem 120,00")
        self.assertEqual(result_mod.status_of(document), "UNREADABLE")


class FakeApi:
    def __init__(self, jobs):
        self.jobs = jobs
        self.results = {}
        self.failed = {}

    def lease(self, limit):
        jobs, self.jobs = self.jobs, []
        return jobs

    def image(self, path):
        if "broken" in path:
            raise OSError("nelze stáhnout")
        return path.encode()

    def result(self, receipt_id, payload):
        self.results[receipt_id] = payload

    def fail(self, receipt_id, error, lease_until=None):
        self.failed[receipt_id] = (error, lease_until)


class FakeOcr:
    model = "fake"

    def ocr(self, image):
        return _text("albert-plny")


class WorkerLoopTest(unittest.TestCase):
    def test_vadna_uctenka_nezastavi_davku(self):
        api = FakeApi([{"receiptId": 1, "imagePaths": ["/x/broken"], "leaseUntil": "2026-10-24T10:15:00.123+02:00"},
                       {"receiptId": 2, "imagePaths": ["/x/ok"]}])
        worker.run_batch(api, FakeOcr(), 5, log=lambda *_: None)
        # Chyba nese pronájem, ke kterému patří — server podle něj ignoruje opožděná hlášení.
        self.assertEqual(api.failed[1][1], "2026-10-24T10:15:00.123+02:00")
        self.assertEqual(api.results[2]["status"], "PROCESSED")
        self.assertTrue(all(isinstance(v, (str, type(None))) for line in api.results[2]["lines"]
                            for v in (line["unitPrice"], line["quantity"])))

    def test_davka_nejdriv_ocr_vsech_pak_textovy_model(self):
        # Každé přepnutí OCR ↔ textový model = nahrání modelu do VRAM (docs/ai.md).
        calls = []

        class CategoriesApi(FakeApi):
            def categories(self):
                return [{"slug": "pecivo", "path": "Potraviny › Pečivo"}]

        class LoggingOcr(FakeOcr):
            def ocr(self, image):
                calls.append("ocr")
                return super().ocr(image)

        class LoggingClassifier:
            def complete(self, categories, items, language):
                calls.append("model")
                return {}

        api = CategoriesApi([{"receiptId": 1, "imagePaths": ["/x/a"]}, {"receiptId": 2, "imagePaths": ["/x/b"]},
                             {"receiptId": 3, "imagePaths": ["/x/broken"]}])
        worker.run_batch(api, LoggingOcr(), 5, log=lambda *_: None, classifier=LoggingClassifier())
        self.assertEqual(calls, ["ocr", "ocr", "model", "model"])
        self.assertEqual(sorted(api.results), [1, 2])
        self.assertEqual(list(api.failed), [3])

    def test_chyba_ve_druhe_fazi_nezastavi_davku(self):
        class FailingOnceApi(FakeApi):
            def result(self, receipt_id, payload):
                if receipt_id == 1:
                    raise ValueError("server odmítl výsledek")
                super().result(receipt_id, payload)

        api = FailingOnceApi([{"receiptId": 1, "imagePaths": ["/x/a"], "leaseUntil": "L1"},
                              {"receiptId": 2, "imagePaths": ["/x/b"]}])
        worker.run_batch(api, FakeOcr(), 5, log=lambda *_: None)
        self.assertEqual(api.failed[1], ("ValueError: server odmítl výsledek", "L1"))
        self.assertEqual(api.results[2]["status"], "PROCESSED")


class KnownLabelsTest(unittest.TestCase):
    """Řádek, který katalog zná, se modelu na název neposílá (docs/ai.md, „Známé označení")."""

    class Ocr:
        model = "fake"

        def ocr(self, image):
            return "TATRA XASLO 19,90 A\nNOVY SYR 29,90 A\nCelkem k úhradě 49,80 Kč\n30.09.2026 07:42:11\n"

    class Prettifier:
        model = "p"

        def __init__(self):
            self.sent = []

        def complete(self, names, language):
            self.sent.append(names)
            return {}

    def _run(self, known_labels):
        api = FakeApi([{"receiptId": 1, "imagePaths": ["/x/ok"]}])
        api.known_labels = known_labels
        prettifier, logged = self.Prettifier(), []
        worker.run_batch(api, self.Ocr(), 5, log=logged.append, dictionary=pretty.Dictionary(language="cs"),
                         prettifier=prettifier)
        self.assertEqual([line["labelDisplay"] for line in api.results[1]["lines"]], ["Tatra xaslo", "Novy syr"])
        return prettifier.sent, logged

    def test_model_dostane_jen_neznamy_radek(self):
        asked = []

        def known_labels(receipt_id, body):
            asked.append((receipt_id, body))
            return [0]

        sent, _ = self._run(known_labels)
        self.assertEqual(sent, [{"1": "Novy syr"}])
        self.assertEqual(asked[0][0], 1)
        self.assertEqual([line["label"] for line in asked[0][1]["lines"]], ["TATRA XASLO", "NOVY SYR"])

    def test_vse_zname_model_nevola(self):
        self.assertEqual(self._run(lambda *_: [0, 1])[0], [])

    def test_starsi_server_bez_dotazu_neni_chyba(self):
        def missing(receipt_id, body):
            raise worker.api_mod.ApiError(404, "")

        sent, logged = self._run(missing)
        self.assertEqual(sent, [{"0": "Tatra xaslo", "1": "Novy syr"}])
        self.assertTrue(any("známá označení nedostupná (nasazený server je starší" in line for line in logged))


class CategoryDictionaryWorkerTest(unittest.TestCase):
    def test_slovnik_kategorii_plati_i_bez_modelu(self):
        class CategoriesApi(FakeApi):
            def categories(self):
                return [{"slug": "zmrzlina", "path": "Potraviny › Mražené › Zmrzlina"}]

        class NanukOcr:
            model = "fake"

            def ocr(self, image):
                return "NANUK 50ML 19,90 A\nCelkem k úhradě 19,90 Kč\n30.09.2026 07:42:11\n"

        dictionary = pretty.Dictionary()
        dictionary.add_category("nanuk", "zmrzlina")
        api = CategoriesApi([{"receiptId": 1, "imagePaths": ["/x/ok"]}])
        worker.run_batch(api, NanukOcr(), 5, log=lambda *_: None, dictionary=dictionary, classifier=None)
        self.assertEqual([line["categoryHint"] for line in api.results[1]["lines"]], ["zmrzlina"])

    def test_misa_v_kuchynskem_nadobi_neni_zmrzlina(self):
        dictionary = pretty.load_dictionary("cs")
        self.assertIsNone(dictionary.category("MÍSA PLASTOVÁ 2L", None))
        self.assertEqual(dictionary.category("MÍšA TVAROHOVY6X45ML", None), "zmrzlina")


class LanguageTest(unittest.TestCase):
    """Zadání modelů, slovník a povolená diakritika podle jazyka účtenky (languages.py)."""

    def test_stat_urci_jazyk(self):
        for country, code in (("CZ", "cs"), ("SK", "sk"), ("DE", "de"), ("AT", "de"), ("PL", "pl"), ("GB", "en")):
            self.assertEqual(languages.detect([], country), code)

    def test_bez_statu_nebo_ve_vicejazycnem_rozhodnou_slova(self):
        german = ["Summe EUR 12,90", "Gegeben BAR 20,00", "Rückgeld 7,10"]
        self.assertEqual(languages.detect(german, None), "de")
        self.assertEqual(languages.detect(german, "CH"), "de")
        self.assertEqual(languages.detect(["TOTAL 12,90", "TVA 5,5%", "MERCI"], "CH"), "fr")
        self.assertEqual(languages.detect(["Celkem 12,90", "Děkujeme za nákup"], None), "cs")

    def test_nejasny_jazyk_je_none(self):
        self.assertIsNone(languages.detect(["Cena 12,90"], None))
        self.assertIsNone(languages.detect(["DPH", "Cena", "Hotovosť"], None))  # česky i slovensky stejně
        self.assertIsNone(languages.detect(["Summe 1,00", "MwSt"], "GR"))

    def test_ceska_uctenka_bez_statu_neprijde_o_slovnik(self):
        def language(text):
            return parse.build_document(text)["locale"]["language"]

        self.assertEqual(language("TUK.ROHLIK 3,50 B\nCHLÉB 54,90 B\n"), "cs")
        self.assertIsNone(language("BREAD 1,00\nCHANGE 2,00\n"))      # anglické slovo proti žádnému českému
        self.assertIsNone(language("CHLEB 1,00\nCENA 1,00 EUR/kg\n"))  # v eurech česká být nemůže

    def test_kazdy_stat_ma_znamy_jazyk(self):
        self.assertLessEqual(set(languages.COUNTRY_LANGUAGE.values()), set(languages.LANGUAGES))
        self.assertLessEqual(set(languages._WORDS), set(languages.LANGUAGES))

    def test_zadani_modelu_mluvi_o_jazyku_uctenky(self):
        for code, language in languages.LANGUAGES.items():
            with self.subTest(code):
                for prompt in (ai_pretty.system_prompt(language), ai_classify.system_prompt(code)):
                    self.assertIn(language.adjective, prompt)
                    self.assertNotIn("%(", prompt)
                    self.assertEqual("českých" in prompt, code == "cs")
        self.assertNotIn("diakritiku", ai_pretty.system_prompt(languages.LANGUAGES["en"]))
        self.assertNotIn("češtin", ocr_mod.DEFAULT_PROMPT)

    def test_doplnit_jde_jen_diakritiku_jazyka_uctenky(self):
        sk, de, pl, en = (languages.LANGUAGES[code] for code in ("sk", "de", "pl", "en"))
        self.assertIsNone(ai_pretty.accept("Mliecna cokolada", "Mliečna čokoláda", sk))
        self.assertIn("slovo", ai_pretty.accept("Kureci rizky", "Kuřecí řízky", sk))
        self.assertIsNone(ai_pretty.accept("Zolty ser", "Żółty ser", pl))
        self.assertIsNone(ai_pretty.accept("Kase", "Käse", de))
        self.assertIn("slovo", ai_pretty.accept("Kase", "Káse", de))
        self.assertIn("slovo", ai_pretty.accept("Cafe", "Café", en))
        self.assertIn("slovo", ai_pretty.accept("Kur.", "Kuřecí", sk))
        self.assertIn("slovo", ai_pretty.accept("Mor.", "Morčacíř", sk))

    def test_nemecky_prepis_bez_prehlasky(self):
        de = languages.LANGUAGES["de"]
        self.assertIsNone(ai_pretty.accept("Weissbrot kaese", "Weißbrot Käse", de))
        self.assertIn("slovo", ai_pretty.accept("Kaese", "Käsee", de))
        self.assertIn("slovo", ai_pretty.accept("Kaese", "Käs", de))
        self.assertIn("slovo", ai_pretty.accept("Weissbrot", "Weißbrot", CS))

    def test_ceska_zkratka_se_na_slovenske_uctence_nerozepise(self):
        dictionaries = pretty.Dictionaries()
        self.assertEqual(pretty.pretty_label("KUŘ. X", None, dictionaries.for_language("cs")).text, "Kuřecí x")
        self.assertEqual(pretty.pretty_label("KUR. X", None, dictionaries.for_language("sk")).text, "Kur. x")
        # Značky ze společné části platí všude, i když se jazyk nepozná.
        for code in ("cs", "sk", "de", None):
            self.assertEqual(pretty.pretty_label("BIO KOFOLA", None, dictionaries.for_language(code)).text,
                             "BIO Kofola")

    def test_desetinny_oddelovac_podle_jazyka(self):
        for code, expected in (("cs", "Milk 0,5l"), ("en", "Milk 0.5l"), (None, "Milk 0.5l")):
            result = pretty.pretty_label("MILK 0.5L", None, pretty.Dictionary(language=code))
            self.assertEqual((result.text, result.net_content), (expected, ("0.5", "L")))

    def test_bez_jazyka_se_model_nepta(self):
        class Model:
            def complete(self, names, language):
                raise AssertionError("model se bez jazyka nesmí volat")

        items = [pretty.pretty_label("NECO", None, pretty.Dictionary())]
        self.assertEqual(ai_pretty.polish(items, Model(), None), items)

    def test_slovenska_uctenka_posle_modelum_slovencinu(self):
        seen = []

        class Prettifier:
            model = "p"

            def complete(self, names, language):
                seen.append(language.code)
                return {}

        class Classifier:
            model = "c"

            def complete(self, categories, items, language):
                seen.append(language)
                return {}

        text = "Prevádzka: Smolník\nIČ DPH: SK2023456789\nMLIEKO 1,00 A\nSPOLU 1,00 EUR\n"
        document = parse.build_document(text)
        self.assertEqual(document["locale"]["language"], "sk")
        result_mod.to_payload(document, None, "test", pretty.Dictionaries(), Prettifier(), lambda *_: None,
                              Classifier(), [{"slug": "mleko", "path": "Mléko"}])
        self.assertEqual(set(seen), {"sk"})


class PaymentFooterTest(unittest.TestCase):
    """Bez nalezeného součtu nesmí údaje o platbě kartou odejít ani jako řádky (docs/soukromi.md)."""

    SECRETS = ("12345670", "765432", "VZOR99", "A0000000041010", "9876")

    def _payload(self, text):
        return json.dumps(result_mod.to_payload(parse.build_document(text), parse.server_text(text), "t"),
                          ensure_ascii=False)

    def test_udaje_terminalu_neodejdou_bez_souctu_v_zadne_zemi(self):
        footer = ("T-ID 12345670\nTA-Nr. 765432 Beleg-Nr. 0000\nKartennr. ####9876\n"
                  "Autorisierungsnummer VZOR99\nEMV-Daten: A0000000041010/00\n")
        for name, head in (("CZ", "OBCHOD\nDIČ: CZ64945880\nCHLÉB 54,90 B\nPlatební karta 54,90\n"),
                           ("SK", "OBCHOD\nIČ DPH: SK2023456789\nCHLIEB 1,90 B\nPlatobná karta 1,90\n"),
                           ("DE", "MARKT\nUID Nr.: DE123456789\nBROT 1,90 B\nKreditkarte 1,90\n"),
                           ("PL", "SKLEP\nNIP: PL5260250995\nCHLEB 4,90 C\nKarta platnicza 4,90\n")):
            with self.subTest(name):
                document = parse.build_document(head + footer)
                self.assertIsNone(document["printedTotal"])
                self.assertEqual(len(document["lines"]), 1)
                payload = self._payload(head + footer)
                for secret in self.SECRETS:
                    self.assertNotIn(secret, payload)

    def test_udaje_terminalu_neodejdou_ani_bez_radku_o_platbe(self):
        payload = self._payload("OBCHOD\nTerminal ID: 12345670\nAutorizační kód: VZOR99\nPRODEJ 54,90 Kč")
        self.assertNotIn("12345670", payload)
        self.assertNotIn("VZOR99", payload)

    def test_soucet_z_bloku_terminalu_neplati_v_zadnem_profilu(self):
        """OCR vynechalo součet a částka terminálu ho napodobuje — ve všech profilech regresní sady."""
        terminal = ("Platba kartou {0}\nTID:12345670 MID:53330000\nVisa Debit\nRRN:9876 AUTCOD:765432\n"
                    "AID: A0000000041010\n{1} {0}\n")
        seen = set()
        for case in sorted((Path(__file__).parent / "testdata/regrese").iterdir()):
            texts = [part.read_text(encoding="utf-8") for part in sorted(case.glob("*.ocr.txt"))]
            original, raw = parse.build_document(texts), parse.merge_segments(texts)
            profile = original["profile"]
            _, footer = parse.profiles.by_name(profile).split_body(raw)
            head = "\n".join(raw[:footer.total_index]) + "\n"
            seen.add(profile)
            for label in ("Total", "Celkem", "Celkem Kč", "Součet", "Suma", "NA UHRADU EUR", "Gesamtbetrag"):
                with self.subTest(case=case.name, label=label):
                    text = head + terminal.format("257,14", label)
                    document = parse.build_document(text, profile)
                    payload = json.dumps(result_mod.to_payload(document, parse.server_text(text, profile), "t"),
                                         ensure_ascii=False)
                    self.assertIsNone(document["printedTotal"])
                    for secret in (*self.SECRETS, "Visa", "Platba kartou"):
                        self.assertNotIn(secret, payload)
        self.assertGreaterEqual(len(seen), 8)

    HEAD = "OBCHOD\nIČO: 12345679\n"

    def _labels(self, text, profile=None):
        """Názvy řádků; cestou ověří, že platba neodešla nikde — ani v textu, ani ve varování."""
        document = parse.build_document(text, profile)
        payload = json.dumps(result_mod.to_payload(document, parse.server_text(text, profile), "t"), ensure_ascii=False)
        for secret in (*self.SECRETS, "53330000", "RRN", "KARTOU", "Placeno"):
            self.assertNotIn(secret, payload)
        return document, [line["rawLabel"] for line in document["lines"]]

    def test_terminal_pod_cenami_v_celych_korunach(self):
        terminal = "TID:12345670 MID:53330000\nRRN:9876 AUTCOD:765432\nCELKEM 5,00\n"
        for payment in ("KARTOU 5\n", ""):
            with self.subTest(payment=payment):
                document, labels = self._labels(self.HEAD + "ROHLIK\n12% 1x 5 5\n" + payment + terminal, "pocet-cena")
                self.assertIsNone(document["printedTotal"])
                self.assertEqual(labels, ["ROHLIK"])

    def test_polozky_konci_na_hranici_ktera_zneplatnila_soucet(self):
        for body, expected in (("CHLEB 45,00 A\nPlaceno 45,00\nRRN:9876\nTotal 45,00\n", ["CHLEB"]),
                               ("CHLEB 45,00 A\nRRN:9876\nTotal 45,00\n", ["CHLEB"]),
                               ("Hotové jídlo 79,90\nROHLIK 2,90 A\nPlatba kartou 82,80\nTID:12345670\nTotal 82,80\n",
                                ["Hotové jídlo", "ROHLIK"])):
            with self.subTest(body=body):
                document, labels = self._labels(self.HEAD + body)
                self.assertIsNone(document["printedTotal"])
                self.assertEqual(labels, expected)

    def test_platba_bez_castky_na_radku_zneplatni_soucet_pod_ni(self):
        """Částka platby chybí nebo stojí jinde; součet pod ní je z terminálu, i když sedí."""
        for payment in ("Platba kartou\nVisa Debit\nTRX:000001 REC:0123\n", "Platba kartou:\nREC:0123\n",
                        "Platební karta\nREC:0123\n", "Visa Debit\nREC:0123\n", "TRX:000001 REC:0123\n"):
            for total in ("Soucet 60,00", "Součet 60,00", "Celkem 60,00"):
                with self.subTest(payment=payment, total=total):
                    text = f"{self.HEAD}CHLEB 60,00 A\n{payment}{total}\n"
                    document, labels = self._labels(text)
                    self.assertEqual((document["printedTotal"], labels), (None, ["CHLEB"]))
                    self.assertIsNone(parse.server_text(text))
                    self.assertNotRegex(self._payload(text), "TRX|REC|Visa")

    def test_skutecny_soucet_nad_platbou_ma_prednost(self):
        """Slovenský profil bere „NA ÚHRADU" před „CELKOM", i když stojí až pod terminálem."""
        document, labels = self._labels("OBCHOD\nIČ DPH: SK2023456789\nCHLIEB 1,90 B\nCELKOM 1,90\nKarta 1,90\n"
                                        "TID:12345670\nNA UHRADU 1,90\n")
        self.assertTrue(document["totalMatches"])
        self.assertEqual(labels, ["CHLIEB"])

    def test_slovenska_karta_s_puvodni_patickou(self):
        case = Path(__file__).parent / "testdata/regrese/sk-kaufland"
        texts = [part.read_text(encoding="utf-8") for part in sorted(case.glob("*.ocr.txt"))]
        full = parse.build_document(texts)
        kept = [re.sub(r"(?m)^NA UHRADU.*\n", "", text) for text in texts]
        self.assertNotEqual(kept, texts)
        for tax_total in ("SPOLU: 2,05", "SPOLU 11,84 2,05", "DPH"):
            with self.subTest(tax_total=tax_total):
                document = parse.build_document([re.sub(r"(?m)^SPOLU.*$", tax_total, text) for text in kept])
                self.assertEqual(document["profile"], "obecny-sk")
                self.assertIsNone(document["printedTotal"])
                self.assertEqual(document["lines"], full["lines"])

    def test_puvodni_paticka_bez_souctu_neposle_platbu(self):
        """Každý případ regresní sady se skutečnou patičkou, jen bez řádku se součtem."""
        for case in sorted((Path(__file__).parent / "testdata/regrese").iterdir()):
            with self.subTest(case=case.name):
                raw = parse.merge_segments([part.read_text(encoding="utf-8") for part in sorted(case.glob("*.ocr.txt"))])
                profile = parse.build_document("\n".join(raw))["profile"]
                _, footer = parse.profiles.by_name(profile).split_body(raw)
                text = "\n".join(raw[:footer.total_index] + raw[footer.total_index + 1:])
                document = parse.build_document(text, profile)
                self.assertIsNone(document["printedTotal"])
                sent = normalize.fold(json.dumps([document["lines"], document["warnings"]], ensure_ascii=False))
                self.assertNotRegex(sent, r"kart[aou]|mastercard|visa|hotovost|terminal|tid:|mid:|rrn|autcod|a0{5}")

    def test_zbozi_podobne_platbe_soucet_nezneplatni(self):
        for goods in ("KOOL-AID 20,00 A", "KOOL-AID 1000 ml 20,00 A", "Karta 20,00", "Bezkontaktní teploměr 20,00 A",
                      "Pan Tadeusz 20,00 A"):
            for first in ("", "ROHLIK 2,90 A\n"):
                with self.subTest(goods=goods, first=first):
                    total = "22,90" if first else "20,00"
                    document = parse.build_document(f"{self.HEAD}{first}{goods}\nCelkem {total} Kč\n")
                    self.assertTrue(document["totalMatches"])
                    self.assertEqual(len(document["lines"]), 2 if first else 1)

    def test_terminal_v_hlavicce_soucet_nezneplatni(self):
        document, labels = self._labels(self.HEAD + "TID: 12345670\nROHLIK 2,90 A\nCelkem 2,90 Kč\n")
        self.assertEqual(document["printedTotal"], "2.90")

    def test_hotove_jidlo_nad_souctem_neni_platba(self):
        document = parse.build_document("OBCHOD\nIČO: 12345679\nHotové jídlo 79,90\nVISACKA 10,00 A\nCelkem 89,90 Kč\n"
                                        "Platba kartou 89,90\nTID:12345670\n")
        self.assertTrue(document["totalMatches"])
        self.assertEqual([line["rawLabel"] for line in document["lines"]], ["Hotové jídlo", "VISACKA"])

    def test_datum_z_bloku_terminalu_zustane(self):
        document = parse.build_document("OBCHOD\nIČO: 12345679\nROHLIK 2,90 A\nPlatba kartou 2,90\nTID:12345670\n"
                                        "01.10.2026 12:00\nTotal 2,90\n")
        self.assertEqual(document["purchasedAt"], "2026-10-01T12:00:00+02:00")
        self.assertEqual([line["rawLabel"] for line in document["lines"]], ["ROHLIK"])

    def test_zbozi_podobne_slovum_z_paticky_zustane(self):
        body = ["Hotovost", "KREM VISAGE 99,90 A", "CASHEW KESU 59,90 A", "TIDE GEL 199,00 A", "Hotově 358,80"]
        self.assertEqual(normalize.without_payment_footer(body), body[:4])


class GermanTest(unittest.TestCase):
    """Německý profil (profiles/german.py); celé účtenky hlídá testdata/regrese/de-*."""

    HEAD = "MARKT\nMusterstraße 1\n12345 Musterstadt\nUID Nr.: DE123456789\n"

    def _parse(self, items, head=None):
        return parse.build_document((head or self.HEAD) + items)

    def test_vazene_zbozi_je_cena_za_kg_pod_i_nad_nazvem(self):
        for items in ("BANANE 1,12 B\n0,662 kg x 1,69 EUR/kg\n", "0,662 kg x 1,69 EUR/kg\nBANANE 1,12 B\n"):
            document = self._parse(items + "SUMME EUR 1,12\n")
            self.assertEqual(document["warnings"], ["na účtence se nenašlo datum nákupu"])
            line = document["lines"][0]
            self.assertEqual((line["rawLabel"], line["quantity"], line["quantityBasis"], line["unitPrice"]),
                             ("BANANE", "0.662", "PER_KG", "1.69"))

    def test_mnozstvi_ktere_nesedi_se_neprilepi(self):
        document = self._parse("MILCH 1,09 B\n3 Stk x 0,50\nBROT 2,00 B\nSUMME EUR 3,09\n")
        self.assertEqual([line["quantity"] for line in document["lines"]], ["1", "1"])
        self.assertTrue(any("množství nepatří" in warning for warning in document["warnings"]))

    def test_sleva_patri_zbozi_vracene_lahve_ne(self):
        document = self._parse("KAESE 3,00 B\nRabatt -0,50 B\nZwischensumme 2,50\nLeergut -0,25 A\n"
                               "BROT 1.234,00 B\nSUMME EUR 1.236,25\n")
        self.assertTrue(document["totalMatches"])
        discounts = [line for line in document["lines"] if line["kind"] == "DISCOUNT"]
        self.assertEqual([line.get("appliesToLineNo") for line in discounts], [1, None])

    def test_cas_v_utc_se_za_nakup_nebere(self):
        only_utc = self._parse("BROT 1,00 B\nSUMME EUR 1,00\n2026-08-03T10:15:30.000Z\n")
        self.assertIsNone(only_utc["purchasedAt"])
        split = self._parse("BROT 1,00 B\nSUMME EUR 1,00\n2026-08-03T10:15:30.000Z\n"
                            "Datum: 03.08.2026\nUhrzeit: 12:15:05 Uhr\n")
        self.assertEqual(split["purchasedAt"], "2026-08-03T12:15:00+02:00")

    def _rewe(self):
        return (Path(__file__).parent / "testdata/regrese/de-rewe/00.ocr.txt").read_text(encoding="utf-8")

    def test_soucet_se_nehleda_za_platbou_a_text_nenese_terminal(self):
        text = self._rewe().replace("Gesamtbetrag 4,94 0,48 5,42", "Gesamtbetrag 5,42")
        for changed, total in ((text, "35.39"), (text.replace("SUMME EUR 35,39\n", ""), None)):
            with self.subTest(total):
                self.assertEqual(parse.build_document(changed)["printedTotal"], total)
                sent = json.dumps(result_mod.to_payload(parse.build_document(changed), parse.server_text(changed), "t"))
                self.assertNotIn("Terminal", sent)
                self.assertNotIn("Trace", sent)

    def test_hotovost_ukonci_hledani_souctu(self):
        document = self._parse("BROT 1,00 B\nSUMME EUR 1,00\nBAR EUR 5,00\nGesamtbetrag 0,07\n")
        self.assertEqual(document["printedTotal"], "1.00")

    def test_mnozstvi_na_radku_zbozi(self):
        cases = (
            ("BANANE 0,662 kg x 1,69 EUR/kg 1,12 B", ("BANANE", "0.662", "PER_KG", "1.69")),
            ("BANANE\n0,662 kg x 1,69 EUR/kg 1,12 B", ("BANANE", "0.662", "PER_KG", "1.69")),
            ("BROT 2 x 0,50 EUR 1,00 B", ("BROT", "2", "PACKAGE", "0.50")),
            ("BROT\n2 x 0,50 1,00 B", ("BROT", "2", "PACKAGE", "0.50")),
            ("WASSER 0,29 x 2 0,58 B", ("WASSER", "2", "PACKAGE", "0.29")),
            ("KAESE 200 g x 0,02 EUR/g 4,00 B", ("KAESE", "0.2", "PER_KG", "20.00")),
            # Násobné balení není množství — výpočet nesedí, název zůstane celý.
            ("BIER 6 x 0,50 3,99 B", ("BIER 6 x 0,50", "1", "PACKAGE", "3.99")),
        )
        for text, expected in cases:
            with self.subTest(text):
                lines = self._parse(text + "\nSUMME EUR 9,99\n")["lines"]
                self.assertEqual(len(lines), 1)
                self.assertEqual(tuple(lines[0].get(key) for key in
                                       ("rawLabel", "quantity", "quantityBasis", "unitPrice")), expected)

    def test_jednotka_za_lomitkem(self):
        def item(quantity):
            document = self._parse(f"BANANE 1,12 B\n{quantity}\nSUMME EUR 1,12\n")
            line = document["lines"][0]
            return line["quantity"], line["quantityBasis"], document["warnings"]

        self.assertEqual(item("0,662 x 1,69 EUR/kg")[:2], ("0.662", "PER_KG"))
        self.assertEqual(item("662 g x 1,69 EUR/kg")[:2], ("0.662", "PER_KG"))
        # Bez jediné jednotky je desetinné množství hmotnost (jako u profilu pocet-cena), ne 0,662 kusu.
        self.assertEqual(item("0,662 x 1,69")[:2], ("0.662", "PER_KG"))
        for conflict in ("0,662 kg x 1,69 EUR/Stk", "0,662 kg x 1,69 EUR/l"):
            quantity, basis, warnings = item(conflict)
            self.assertEqual((quantity, basis), ("1", "PACKAGE"))
            self.assertTrue(any("množství nepatří" in warning for warning in warnings))

    def test_zaporna_zaloha_neni_sleva_na_zbozi(self):
        for label in ("Pfand", "Leergut", "Einwegpfand", "Pfandrückgabe"):
            document = self._parse(f"BROT 1,00 B\n{label} -0,25 A\nSUMME EUR 0,75\n")
            self.assertTrue(document["totalMatches"])
            payload = result_mod.to_payload(document, None, "t")
            self.assertEqual([line["discountAmount"] for line in payload["lines"]], [None], label)

    def test_prvni_polozka_neni_hlavicka(self):
        for first, label in (("4011 BANANEN 1,12 B", "4011 BANANEN"), ("KASSELER 2,00 B", "KASSELER"),
                             ("4011 BANANEN\n0,662 kg x 1,69 EUR/kg 1,12 B", "4011 BANANEN")):
            for head, city in ((self.HEAD, "Musterstadt"), ("", None)):
                with self.subTest(first, head=bool(head)):
                    document = parse.build_document(head + first + "\nSUMME EUR 1,12\nUID Nr.: DE123456789\n")
                    self.assertEqual([line["rawLabel"] for line in document["lines"]], [label])
                    self.assertEqual(document["merchant"].get("city"), city)

    def test_adresa_tesne_nad_mnozstvim_zustane_adresou(self):
        document = parse.build_document("MARKT\nRing 1\n1010 Wien\n0,662 kg x 1,69 EUR/kg\nBANANE 1,12 B\n"
                                        "SUMME EUR 1,12\nUID: ATU12345678\n")
        self.assertEqual((document["merchant"]["city"], document["lines"][0]["quantity"]), ("Wien", "0.662"))

    def test_oteviraci_doba_neni_polozka(self):
        document = self._parse("BROT 1,00 B\nSUMME EUR 1,00\n", self.HEAD + "Mo-Sa 7.00 - 22.00\n")
        self.assertEqual([line["rawLabel"] for line in document["lines"]], ["BROT"])

    def test_pobocka_ma_prednost_pred_sidlem(self):
        headquarters, branch = "Zentralweg 9\n80331 München\n", "Filiale 321\nHauptstr. 5\n10115 Berlin\n"
        for head in (headquarters + branch, branch + "MARKT GmbH\n" + headquarters):
            merchant = self._parse("BROT 1,00 B\nSUMME EUR 1,00\n",
                                   "MARKT\n" + head + "UID Nr.: DE123456789\n")["merchant"]
            self.assertEqual((merchant["street"], merchant["postalCode"], merchant["city"],
                              merchant["headquartersPostalCode"]), ("Hauptstr. 5", "10115", "Berlin", "80331"))
        single = self._parse("BROT 1,00 B\nSUMME EUR 1,00\n", self.HEAD + "Filiale 321\n")["merchant"]
        self.assertEqual((single["street"], single["postalCode"]), ("Musterstraße 1", "12345"))
        self.assertNotIn("headquartersPostalCode", single)

    def test_mena_u_vsech_popisku_souctu(self):
        for label in ("GESAMT", "Gesamtsumme", "Gesamtbetrag", "SUMME", "Zu zahlen"):
            document = self._parse(f"BROT 1,25 B\n{label} EUR 1,25\nGegeben BAR 5,00\nRückgeld 3,75\n", "MARKT\n")
            self.assertEqual((document["currency"], document["locale"]["currencyPrinted"], document["profile"]),
                             ("EUR", True, "obecny-de"), label)

    def test_rakousko_cte_nemecky_profil_s_varovanim(self):
        document = self._parse("SEMMEL 0,39 B\nSUMME EUR 0,39\n",
                               "MARKT\nRing 1\n1010 Wien\nUID: ATU12345678\n")
        self.assertEqual((document["profile"], document["merchant"]["country"]), ("obecny-de", "AT"))
        self.assertEqual((document["merchant"]["street"], document["merchant"]["postalCode"],
                          document["merchant"]["city"]), ("Ring 1", "1010", "Wien"))
        self.assertTrue(document["totalMatches"])
        self.assertTrue(any("ze státu AT" in warning for warning in document["warnings"]))

    def test_nemecky_tisk_bez_statu_pozna_jazyk(self):
        document = self._parse("BROT 1,00 B\nSUMME EUR 1,00\nGegeben BAR 2,00\nRückgeld 1,00\n", "MARKT\n")
        self.assertEqual((document["profile"], document["locale"]["country"]), ("obecny-de", None))


class ReprocessTest(unittest.TestCase):
    """Nové rozpoznání (README.md, „Nové rozpoznání")."""

    def test_bez_obrazku_se_znovu_rozebere_ulozeny_text_bez_ocr(self):
        class NoOcr:
            model = "nesmí se volat"

            def ocr(self, image):
                raise AssertionError("OCR v textovém režimu")

        raw_text = parse.server_text(_text("albert-plny"))
        api = FakeApi([{"receiptId": 7, "imagePaths": [], "rawText": raw_text}])
        worker.run_batch(api, NoOcr(), 5, log=lambda *_: None)
        self.assertEqual(api.results[7]["status"], "PROCESSED")
        self.assertIsNone(api.results[7]["model"])
        self.assertTrue(api.results[7]["lines"])

    def test_ulozeny_text_da_stejne_radky_jako_cela_uctenka(self):
        """Text pro server nemá patičku s DIČ ani hlavičku sloupce — stát a jazyk proto dodá server."""
        root = Path(__file__).parent / "testdata" / "regrese"
        for case in sorted(path for path in root.iterdir() if path.is_dir()):
            with self.subTest(case.name):
                texts = [path.read_text(encoding="utf-8") for path in sorted(case.glob("*.ocr.txt"))]
                full = parse.build_document(texts)
                stored = parse.server_text(texts)
                if stored is None:
                    continue
                locale = full["locale"]
                job = {"receiptId": 7, "imagePaths": [], "rawText": stored, "storeCountry": locale["country"],
                       "printedCurrency": full["currency"] if locale["currencyPrinted"] else None,
                       "language": locale["language"]}
                api = FakeApi([job])
                worker.run_batch(api, None, 5, log=lambda *_: None)
                again = api.results[7]
                self.assertEqual(again["lines"], result_mod.to_payload(full, None, "t")["lines"])
                self.assertEqual((again["extraction"]["profile"], again["storeCountry"], again["currency"]),
                                 (full["profile"], locale["country"], full["currency"]))
                self.assertEqual(again["extraction"]["locale"]["language"], locale["language"])

    def test_jednorazovy_beh_po_requeue_docte_vsechny_vracene(self):
        def batches(sizes, requeued):
            left, calls = list(sizes), []

            def batch():
                calls.append(left.pop(0))
                return calls[-1]

            worker.run_once(batch, requeued)
            return calls

        self.assertEqual(batches([5, 1, 9], 6), [5, 1])
        self.assertEqual(batches([5, 5], 5), [5])
        # Bez --requeue jen jedna dávka, prázdná fronta nebo výpadek serveru končí hned.
        self.assertEqual(batches([5, 5], 0), [5])
        self.assertEqual(batches([0, 5], 6), [0])

    def test_prazdna_davka_se_v_jednorazovem_behu_ohlasi(self):
        logged = []
        self.assertEqual(worker.run_batch(FakeApi([]), FakeOcr(), 5, log=logged.append, announce_empty=True), 0)
        self.assertTrue(any("fronta je prázdná" in line for line in logged))
        quiet = []
        worker.run_batch(FakeApi([]), FakeOcr(), 5, log=quiet.append)
        self.assertEqual(quiet, [])

    def test_requeue_vypise_vracene_i_preskocene(self):
        class RequeueApi:
            def requeue(self, receipt_ids, processed_since=None):
                self.args = (receipt_ids, processed_since)
                return {"requeued": [1], "skipped": [{"receiptId": 2,
                                                       "reason": "already queued (attempts 0/3)"}]}

        api, logged = RequeueApi(), []
        self.assertEqual(worker.requeue(api, [1, 2], date(2026, 10, 1), log=logged.append), 1)
        self.assertEqual(api.args[0], [1, 2])
        self.assertTrue(api.args[1].startswith("2026-10-01T00:00:00"))
        self.assertIn("already queued", logged[-1])


def _parts(prefix: str) -> list[str]:
    return [path.read_text(encoding="utf-8") for path in sorted(TESTDATA.glob(f"{prefix}-dil*.ocr.txt"))]


class TamdaProfileTest(unittest.TestCase):
    """Číslované položky s EAN na druhém řádku, účtenka focená po třech dílech s překryvem."""

    def setUp(self):
        self.document = parse.build_document(_parts("tamda"))
        self.by_no = {line["lineNo"]: line for line in self.document["lines"]}

    def test_prekryv_dilu_se_nezapocita_dvakrat(self):
        self.assertEqual(self.document["profile"], "tamda")
        self.assertEqual(len(self.document["lines"]), 10)
        self.assertTrue(self.document["totalMatches"], self.document["warnings"])
        self.assertEqual(self.document["warnings"], [])

    def test_hlavicka_ico_i_pres_spatne_prectene_JCO_a_datum_z_hlavicky(self):
        merchant = self.document["merchant"]
        self.assertEqual((merchant["ico"], merchant["street"], merchant["postalCode"], merchant["city"]),
                         ("27160840", "Nádražní 1", "100 00", "Vzorov"))
        # OCR přečetlo „IMDA FOODS" — podle IČO profil ví, čí účtenka to je.
        self.assertEqual(merchant["rawName"], "TAMDA FOODS s.r.o.")
        self.assertEqual(self.document["purchasedAt"], "2026-09-07T10:15:00+02:00")

    def test_ze_dvou_cteni_vyhraje_ean_s_platnou_kontrolni_cislici(self):
        self.assertEqual(self.by_no[4]["code"], "8594001740659")   # díl 2: ...658
        self.assertEqual(self.by_no[6]["code"], "5906927034812")   # díl 2: ...612

    def test_cteni_kde_mnozstvi_krat_cena_nesedi_prohraje(self):
        finish = self.by_no[7]                                     # díl 3: 679,00 a ...796297
        self.assertEqual((finish["lineTotal"], finish["code"]), ("679.80", "5997321736297"))
        self.assertEqual((finish["quantity"], finish["unitPrice"]), ("2", "339.90"))

    def test_osirely_radek_s_ean_na_zacatku_dilu_se_neprilepi_k_cizi_polozce(self):
        avokado = self.by_no[8]
        self.assertEqual((avokado["code"], avokado["quantity"], avokado["unitPrice"]),
                         ("8595012035352", "4", "9.50"))

    def test_cislice_pred_cenou_neni_oddelovac_tisicu_ale_tisice_se_poznaji(self):
        self.assertEqual(self.by_no[7]["rawLabel"], "Finish Allin1 Max tablety do myčky nádobi 8")
        trouba = self.by_no[9]
        self.assertEqual((trouba["rawLabel"], trouba["lineTotal"], trouba["unitPrice"]),
                         ("Mikrovlnná trouba 20L", "2599.80", "1299.90"))

    def test_cena_na_radku_s_ean(self):
        self.assertEqual(self.by_no[1]["lineTotal"], "950.00")

    def test_ean_jde_na_server_jako_internal_code(self):
        payload = result_mod.to_payload(self.document, None, "test")
        self.assertEqual(payload["lines"][0]["internalCode"], "8851212221408")
        self.assertTrue(all(line["internalCode"] for line in payload["lines"]))

    def test_syrovy_text_konci_celkovou_castkou(self):
        text = parse.server_text(_parts("tamda"))
        self.assertTrue(text.endswith("Celkem: 5 983,60"))
        self.assertNotIn("Přijatá", text)

    def test_chybejici_poradove_cislo_se_hlasi(self):
        document = parse.build_document("""TAMDA FOODS s.r.o.
1 12 Garak Udon @3x213g Kimchi 79,90
8800242940117
3 12 Varmuža pomazánka 135g tuňáková 27,90
8594002060138
Celkem: 107,80
""")
        self.assertEqual(len(document["lines"]), 2)
        self.assertTrue(any("chybí položka č. 2" in warning for warning in document["warnings"]))

    def test_neplatny_ean_se_neposle(self):
        document = parse.build_document("""TAMDA FOODS s.r.o.
1 12 Garak Udon @3x213g Kimchi 79,90
8800242940118
Celkem: 79,90
""")
        line = document["lines"][0]
        self.assertNotIn("code", line)
        self.assertIn("kontrolní číslicí", line["note"])


COOP_RECEIPT = """COOP Vzorov družstvo,
Náměstí 1
100 00 Vzorov
IČO: 12345678 DIČ: CZ12345678
PJ:007 Prodejna 7 Lhota TIP
Daňový doklad č. F007P1P00000001 (kopie)
07.09.2026 10:15:20
pokladna 1
%D Zboží Množství Kč/MJ Cena Kč
12 Dušená šunka výběrová 57,08
váhový kód: 2801234003020
0,302 kg x 189,00 Kč/kg
12 MONTE KELÍMEK 150g 19,90
21 Red bull summer 250ml 36,90
12 **Rohlík Hořovický 43g 19,20
6 ks x 3,20 Kč/ks
12 MILENA TYČINKA 32G 19,80
2 KS x 9,90 Kč/KS
Celkem: 152,88
Zaokrouhlení: 0,00
Platební karta 152,88
07/09/26 10:15 Účtenka číslo 00001
COOP Vzorov,družstvo
Coop Lhota 007
Lhotská 12
111 11 Lhota u Vzorova
IČO: 12345678
Terminál: COOP0001 (M1COOP0001-00000000)
**** **** **** 1234 / 00 (L) VISA
"""


class CoopProfileTest(unittest.TestCase):
    """Sazba DPH před názvem, množství a váhový kód POD názvem, adresa prodejny v bloku terminálu."""

    def setUp(self):
        self.document = parse.build_document(COOP_RECEIPT)
        self.lines = self.document["lines"]

    def test_hlavicka_nepropadne_do_polozek(self):
        self.assertEqual(self.document["profile"], "coop")
        self.assertEqual(self.document["warnings"], [])
        self.assertTrue(self.document["totalMatches"])
        self.assertEqual([line["kind"] for line in self.lines], ["ITEM"] * 5)
        self.assertEqual(self.document["purchasedAt"], "2026-09-07T10:15:00+02:00")

    def test_mnozstvi_patri_k_polozce_nad_nim(self):
        sunka, kelimek, _, rohlik, milena = self.lines
        self.assertEqual((sunka["quantity"], sunka["quantityBasis"], sunka["unitPrice"]), ("0.302", "PER_KG", "189.00"))
        self.assertEqual((kelimek["quantity"], kelimek["quantityBasis"], kelimek["unitPrice"]), ("1", "PACKAGE", "19.90"))
        self.assertEqual((rohlik["quantity"], rohlik["unitPrice"]), ("6", "3.20"))
        self.assertEqual((milena["quantity"], milena["unitPrice"]), ("2", "9.90"))

    def test_nase_cena_neni_zbozi_a_neodtrhne_mnozstvi(self):
        document = parse.build_document(COOP_RECEIPT.replace("6 ks x 3,20", "Naše cena\n6 ks x 3,20"))
        self.assertEqual(document["lines"], self.lines)
        self.assertEqual(document["warnings"], [])

    def test_sazba_dph_neni_v_nazvu(self):
        self.assertEqual(self.lines[0]["rawLabel"], "Dušená šunka výběrová")
        self.assertEqual(self.lines[2]["vatCode"], "21")

    def test_vahovy_kod_se_neposila(self):
        self.assertNotIn("code", self.lines[0])
        self.assertNotIn("note", self.lines[0])
        payload = result_mod.to_payload(self.document, None, "test")
        self.assertIsNone(payload["lines"][0]["internalCode"])

    def test_vahovy_kod_s_jinou_hmotnosti_se_poznamena(self):
        document = parse.build_document(COOP_RECEIPT.replace("2801234003020", "2801234004020"))
        self.assertIn("0.402 kg nesedí s 0.302 kg", document["lines"][0]["note"])

    def test_mnozstvi_ktere_nesedi_s_cenou_se_neprilepi(self):
        document = parse.build_document(COOP_RECEIPT.replace("6 ks x 3,20", "6 ks x 3,30"))
        rohlik = document["lines"][3]
        self.assertEqual((rohlik["quantity"], rohlik["quantityBasis"], rohlik["unitPrice"]), ("1", "PACKAGE", "19.20"))
        self.assertTrue(any("nesedí s cenou řádku" in warning for warning in document["warnings"]))

    def test_adresa_prodejny_z_bloku_terminalu(self):
        merchant = self.document["merchant"]
        self.assertEqual(merchant["rawName"], "COOP Vzorov družstvo – Prodejna 7 Lhota")
        self.assertEqual(merchant["chainSlug"], "coop-tip")
        self.assertEqual((merchant["street"], merchant["postalCode"], merchant["city"], merchant["ico"]),
                         ("Lhotská 12", "111 11", "Lhota u Vzorova", "12345678"))

    def test_bez_bloku_terminalu_se_adresa_sidla_neposle(self):
        cash = COOP_RECEIPT.split("Platební karta")[0] + "Hotově 160,00\n"
        merchant = parse.build_document(cash)["merchant"]
        self.assertEqual(merchant["ico"], "12345678")
        for key in ("street", "postalCode", "city"):
            self.assertNotIn(key, merchant)

    def test_coop_s_nulami_z_ocr_se_pozna_a_nazev_se_opravi(self):
        document = parse.build_document(COOP_RECEIPT.replace("COOP Vzorov družstvo,", "C00P Vzorov družstvo,")
                                        .replace("COOP Vzorov,družstvo\nCoop Lhota", "C00P Vzorov,družstvo\nC00p Lhota"))
        self.assertEqual(document["profile"], "coop")
        self.assertEqual(document["merchant"]["rawName"], "COOP Vzorov družstvo – Prodejna 7 Lhota")
        self.assertEqual(document["merchant"]["street"], "Lhotská 12")
        self.assertEqual(len(document["lines"]), 5)

    def test_slovo_s_nulami_mimo_coop_se_nemeni(self):
        self.assertEqual(coop_profile._fix_coop("C00P Lhota, kód C0P 100"), "COOP Lhota, kód C0P 100")
        self.assertEqual(coop_profile._fix_coop("C00p Lhota"), "Coop Lhota")

    def test_syrovy_text_konci_celkovou_castkou(self):
        text = parse.server_text(COOP_RECEIPT)
        self.assertTrue(text.endswith("Celkem: 152,88"))
        self.assertNotIn("Lhotská", text)


class KauflandProfileTest(unittest.TestCase):
    """Český Kaufland: adresa bez PSČ a IČO, množství s hvězdičkou (účtenka 64)."""

    TEXT = (Path(__file__).parent / "testdata/regrese/kaufland/00.ocr.txt").read_text(encoding="utf-8")

    def test_prodejna_a_datum(self):
        document = parse.build_document(self.TEXT)
        self.assertEqual((document["profile"], document["warnings"]), ("kaufland", []))
        self.assertEqual(document["purchasedAt"], "2026-10-01T12:00:00+02:00")
        payload = result_mod.to_payload(document, parse.server_text(self.TEXT), "t")
        self.assertEqual((payload["storeName"], payload["storeAddress"]),
                         ("Kaufland", "Vzorového Města 12, Vzorové Hradiště"))
        self.assertTrue(payload["rawText"].endswith("Součet 257,14"))

    def test_vahove_zbozi_je_cena_za_kg_a_kusy_cena_za_kus(self):
        lines = {line["rawLabel"]: line for line in parse.build_document(self.TEXT)["lines"]}
        for label, expected in (("Jablka Evelina (kg)", ("0.600", "PER_KG", "59.90", "35.94")),
                                ("Rohlík 43g", ("3", "PACKAGE", "2.90", "8.70")),
                                ("FLINT bílý 50g bezl.", ("2", "PACKAGE", "12.90", "25.80"))):
            with self.subTest(label):
                line = lines[label]
                self.assertEqual((line["quantity"], line["quantityBasis"], line["unitPrice"], line["lineTotal"]), expected)

    def test_bez_hlavicky_sloupce_se_prvni_polozka_neztrati(self):
        text = self.TEXT.replace("Cena CZK\nGrilovaná stehna min.300g 74,00 F\nTUC Bake Rolls mini BBQ 80 g 29,90 F\n", "")
        document = parse.build_document(text)
        self.assertEqual(document["lines"][0]["rawLabel"], "Jablka Evelina (kg)")

    def test_datum_pod_hlavickou_sloupce_neukroji_posledni_polozku(self):
        expected = parse.build_document(self.TEXT)
        document = parse.build_document(self.TEXT.replace("Cena CZK\n", "Cena CZK\n08.12.2026 15:37:28 K129018\n"))
        self.assertEqual(document["lines"], expected["lines"])
        self.assertEqual(document["lines"][-1]["rawLabel"], "Maliny balené 200g")
        self.assertEqual((document["computedTotal"], document["warnings"]), ("257.14", []))

    def test_kaufland_v_polozkach_neni_obchod(self):
        text = "POTRAVINY\nIČO: 12345679\nKAUFLAND TASKA 9,90 A\nCelkem 9,90 Kč\n"
        self.assertEqual(parse.build_document(text)["profile"], "obecny")

        two_lines = "POTRAVINY\nIČO: 12345679\nKAUFLAND TASKA\n2 x 9,90 Kč 19,80 A\nCelkem 19,80 Kč\n"
        document = parse.build_document(two_lines)
        self.assertEqual((document["profile"], document["lines"][0]["rawLabel"]), ("obecny", "KAUFLAND TASKA"))

    def test_bez_souctu_neodejdou_udaje_terminalu(self):
        missing = self.TEXT.replace("Součet 257,14\n", "")
        # Částka z terminálu vypadá jako součet, ale stojí až pod platbou.
        for text in (missing, missing.replace("Částka 257,14 CZK", "Total 257,14")):
            document = parse.build_document(text)
            self.assertIsNone(document["printedTotal"])
            self.assertEqual(document["purchasedAt"], "2026-10-01T12:00:00+02:00")
            self.assertEqual(len(document["lines"]), 7)
            payload = json.dumps(result_mod.to_payload(document, parse.server_text(text), "t"), ensure_ascii=False)
            for secret in ("TID", "AID", "1234\"", "AUTCOD", "RRN", "Visa", "Platba"):
                self.assertNotIn(secret, payload)

    HEAD = "Kaufland česká republika v.o.s.\nProdejna: Brno\nBrno, Hlavní 12\n******\nCena CZK\n"

    def _only_line(self, item, total):
        document = parse.build_document(f"{self.HEAD}{item}\nSoučet {total}\nPlatba kartou {total}\n")
        self.assertTrue(document["totalMatches"])
        self.assertEqual(len(document["lines"]), 1)
        line = document["lines"][0]
        return (line["rawLabel"], line["quantity"], line["quantityBasis"], line["unitPrice"]), document["warnings"]

    def test_nasobeni_hvezdickou_i_krizkem(self):
        for mark in "*×✕xX":
            for item in (f"Jablka (kg) 0,600 kg {mark} 59,90 35,94 F", f"Jablka (kg)\n0,600 kg {mark} 59,90 35,94 F"):
                with self.subTest(item):
                    self.assertEqual(self._only_line(item, "35,94")[0], ("Jablka (kg)", "0.600", "PER_KG", "59.90"))
            self.assertEqual(self._only_line(f"ROHLIK 3 {mark} 2,90 8,70 F", "8,70")[0],
                             ("ROHLIK", "3", "PACKAGE", "2.90"))

    def test_velikost_baleni_neni_pocet_kusu(self):
        for mark in "*x":
            line, warnings = self._only_line(f"PIVO 6 {mark} 0,50 99,90 F", "99,90")
            self.assertEqual(line, ("PIVO 6 * 0,50", "1", "PACKAGE", "99.90"))
            self.assertTrue(any("neodpovídá zaplacené" in warning for warning in warnings))

    def test_nesedici_vaha_zustane_za_kg_s_varovanim(self):
        line, warnings = self._only_line("SALAM 0,500 kg * 10,00 99,90 F", "99,90")
        self.assertEqual(line, ("SALAM", "0.500", "PER_KG", "10.00"))
        self.assertTrue(any("neodpovídá zaplacené" in warning for warning in warnings))

    def test_hotove_jidlo_neni_platba(self):
        self.assertEqual(self._only_line("Hotové jídlo 99,90 F", "99,90")[0][0], "Hotové jídlo")

    def test_hotove_jidlo_s_cenou_pod_nazvem_neusekne_uctenku(self):
        for quantity, basis in (("0,500 kg * 200,00", "PER_KG"), ("2 * 50,00", "PACKAGE")):
            with self.subTest(quantity):
                text = (f"{self.HEAD}Rohlík 5,00 F\nHotové jídlo\n{quantity} 100,00 F\nMléko 20,00 F\n"
                        "Součet 125,00\nPlatba kartou 125,00\n")
                document = parse.build_document(text)
                self.assertTrue(document["totalMatches"])
                self.assertEqual([line["rawLabel"] for line in document["lines"]], ["Rohlík", "Hotové jídlo", "Mléko"])
                self.assertEqual(document["lines"][1]["quantityBasis"], basis)
                self.assertTrue(parse.server_text(text).endswith("Součet 125,00"))

    def test_mezera_pred_cislem_domu(self):
        for printed, street in (("Hlavní12", "Hlavní 12"), ("Hlavní12/3a", "Hlavní 12/3a"), ("Hlavní 12/3", "Hlavní 12/3")):
            text = self.HEAD.replace("Hlavní 12", printed) + "ROHLIK 2,90 F\nSoučet 2,90\n"
            self.assertEqual(parse.build_document(text)["merchant"]["street"], street)


class BillaProfileTest(unittest.TestCase):
    """Nahoře je sídlo firmy společné všem prodejnám, prodejna je až na řádku „FIL"."""

    HEADER = "BILLA, SPOL. S R.O., MODLETICE 67\n251 01 RÍCANY U PRAHY\n{branch}DIČ: CZ00685976 IC: 00685976\n"
    BODY = "EXOTIC MIX B 79,90\nCelkem Kč 79,90\n07.09.2026 10:15:45\n"

    def _payload(self, branch: str) -> dict:
        text = self.HEADER.format(branch=branch) + self.BODY
        document = parse.build_document(text)
        self.assertEqual(document["profile"], "billa")
        self.assertTrue(document["totalMatches"], document["warnings"])
        self.assertEqual(len(document["lines"]), 1)
        return result_mod.to_payload(document, text, "glm-ocr")

    def test_adresa_je_prodejna_ne_sidlo(self):
        payload = self._payload("FIL VZOROV, HLAVNÍ 12\n")
        self.assertEqual((payload["storeName"], payload["storeAddress"], payload["storeIco"]),
                         ("BILLA", "HLAVNÍ 12, VZOROV", "00685976"))
        self.assertEqual(self._payload("FIL. PRAHA 4, NUSLE, HLAVNÍ 12\n")["storeAddress"], "HLAVNÍ 12, PRAHA 4, NUSLE")

    def test_bez_radku_prodejny_se_sidlo_neposila(self):
        for branch in ("", "FIL.\n"):
            with self.subTest(branch=branch):
                payload = self._payload(branch)
                self.assertIsNone(payload["storeAddress"])
                # Server podle PSČ sídla zahodí adresu, kterou uložila starší verze workeru.
                self.assertEqual(payload["storeHeadquartersPostalCode"], "251 01")
                # Totéž platí pro dotaz na známá označení, jinak by obchod vyšel jinak.
                self.assertEqual(result_mod._known_request(payload)["storeHeadquartersPostalCode"], "251 01")

    def test_polozka_zacinajici_fil_neni_prodejna(self):
        text = self.HEADER.format(branch="") + "FIL. LOSOS B 79,90\nCelkem Kč 79,90\n"
        payload = result_mod.to_payload(parse.build_document(text), text, "glm-ocr")
        self.assertIsNone(payload["storeAddress"])
        self.assertEqual([line["label"] for line in payload["lines"]], ["FIL. LOSOS"])

    def test_zbozi_znacky_billa_v_jinem_obchode_profil_neprepne(self):
        document = parse.build_document("OBCHOD VZOR\n123 45 Vzorov\nBILLA BIO MLEKO B 24,90\nCelkem 24,90")
        self.assertEqual(document["profile"], "obecny")


class TescoProfileTest(unittest.TestCase):
    """„*" místo „x", sazba přilepená k ceně, značky BA/SC a slevy Clubcard pod mezisoučtem."""

    def setUp(self):
        self.document = parse.build_document([_text("tesco-dil1"), _text("tesco-dil2")])
        self.items = [line for line in self.document["lines"] if line["kind"] == "ITEM"]
        self.discounts = [line for line in self.document["lines"] if line["kind"] == "DISCOUNT"]

    def test_polozky_i_slevy_daji_vytistenou_castku(self):
        self.assertEqual(self.document["profile"], "tesco")
        self.assertTrue(self.document["totalMatches"])
        self.assertEqual(self.document["printedTotal"], "536.92")
        # Datum je v dolní části účtenky, kterou fixture (stejně jako reálná fotka) nemá.
        self.assertEqual(self.document["warnings"], ["na účtence se nenašlo datum nákupu"])
        self.assertEqual([line["rawLabel"] for line in self.items], [
            "RODO.PRSNI RIZKY", "CARPACCIO 100 g", "OLMA MLEKO 3,9% 1 L", "OR.STP MLECNA 170g",
            "JABLKA GOL. DELI. Kg", "LEE MIN.CUB.SYR 110g", "DREVORUB. CHLEB 405g",
        ])

    def test_hvezdicka_je_nasobeni(self):
        rizky, carpaccio = self.items[:2]
        self.assertEqual((rizky["quantity"], rizky["quantityBasis"], rizky["unitPrice"], rizky["vatCode"]),
                         ("0.874", "PER_KG", "259.90", "B"))
        self.assertEqual((carpaccio["quantity"], carpaccio["unitPrice"], carpaccio["lineTotal"]),
                         ("2", "65.90", "131.80"))

    def test_sleva_clubcard_patri_k_polozce_podle_zacatku_nazvu(self):
        by_no = {line["lineNo"]: line["rawLabel"] for line in self.items}
        self.assertEqual([(line["rawLabel"], by_no[line["appliesToLineNo"]]) for line in self.discounts], [
            ("CC LEE MIN.CUB.SYR 1", "LEE MIN.CUB.SYR 110g"),
            ("CC OR.STP MLECNA 170", "OR.STP MLECNA 170g"),
        ])
        payload = result_mod.to_payload(self.document, None, "test")
        syr = next(line for line in payload["lines"] if line["label"] == "LEE MIN.CUB.SYR 110g")
        self.assertEqual((syr["discountAmount"], syr["priceKind"]), ("20.00", "CLUB_CARD"))

    def test_slevy_stejneho_zbozi_na_vice_radcich_se_rozdeli(self):
        # Dva nákupy stejného chleba na dvou řádcích a dvě slevy po 10 Kč: každá patří jednomu
        # řádku. Obě na prvním by daly klubovou cenu 14,90 a druhému žádnou (místo 24,90 u obou).
        dil2 = (_text("tesco-dil2")
                .replace("DREVORUB. CHLEB 405g 34,90B", "DREVORUB. CHLEB 405g 34,90B\nDREVORUB. CHLEB 405g 34,90B")
                .replace("MEZISOUČET 601,92", "MEZISOUČET 636,82")
                .replace("CC OR.STP MLECNA 170 -45,00",
                         "CC OR.STP MLECNA 170 -45,00\nCC DREVORUB. CHLEB 4 -10,00\nCC DREVORUB. CHLEB 4 -10,00")
                .replace("celková úspora -65,00", "celková úspora -85,00")
                .replace("CELKEM 536,92", "CELKEM 551,82"))
        document = parse.build_document([_text("tesco-dil1"), dil2])
        self.assertTrue(document["totalMatches"])
        self.assertNotIn("součet", " ".join(document["warnings"]))
        payload = result_mod.to_payload(document, None, "test")
        chleby = [line for line in payload["lines"] if line["label"] == "DREVORUB. CHLEB 405g"]
        self.assertEqual([(line["discountAmount"], line["priceKind"]) for line in chleby],
                         [("10.00", "CLUB_CARD"), ("10.00", "CLUB_CARD")])

    def test_sleva_bez_polozky_se_ohlasi(self):
        document = parse.build_document([_text("tesco-dil1"),
                                         _text("tesco-dil2").replace("CC LEE MIN", "CC XYZ ABC")])
        self.assertIn("sleva 'CC XYZ ABC.CUB.SYR 1 -20,00' nenašla položku, které se týká", document["warnings"])

    def test_adresa_sidla_se_neposle(self):
        merchant = self.document["merchant"]
        self.assertEqual(merchant, {"rawName": "Tesco Hypermarket Vzorov", "chainSlug": "tesco",
                                    "country": "CZ", "ico": "45308314"})

    def test_pismeno_pred_cenou_patri_k_nazvu_kdyz_je_sazba_za_cenou(self):
        parsed = lines_mod.parse_item_lines(["MLEKO 1 L 39,90 B", "Balsýr bloček 200g C 110.70"])
        self.assertEqual([(line.raw_label, line.vat_code) for line in parsed.lines],
                         [("MLEKO 1 L", "B"), ("Balsýr bloček 200g", "C")])

    def test_gramaz_s_mezerou_da_voditko(self):
        dictionary = pretty.Dictionary()
        self.assertEqual(pretty.pretty_label("JAHODY 500 g", "tesco", dictionary).net_content, ("500", "G"))
        self.assertEqual(pretty.pretty_label("JAHODY 500 g", "tesco", dictionary).text, "Jahody 500g")
        self.assertEqual(pretty.pretty_label("MLEKO 1 L", "tesco", dictionary).net_content, ("1", "L"))
        self.assertIsNone(pretty.pretty_label("VEJCE 10 M", "tesco", dictionary).net_content)


class WinShopProfileTest(unittest.TestCase):
    """Pokladna WinShop: sazba, kód, množství a ceny na řádku NAD názvem, zaokrouhlení jako řádek."""

    def setUp(self):
        self.text = _text("winshop")
        self.document = parse.build_document(self.text)
        self.lines = self.document["lines"]

    def test_nazev_patri_k_cene_nad_nim(self):
        self.assertEqual(self.document["profile"], "winshop")
        self.assertEqual(self.document["warnings"], [])
        self.assertTrue(self.document["totalMatches"])
        self.assertEqual(self.document["purchasedAt"], "2026-09-07T10:15:00+02:00")
        self.assertEqual([(line["rawLabel"], line["lineTotal"]) for line in self.lines], [
            ("FLYING GOOSE Chilli Omáčka Sriracha Hot 100ml", "55.00"),
            ("A Select Kimchi 490g", "330.00"),
            ("CHOYA SAKE vino 14,5 % 750 ml", "339.90"),
            # Zalomený název se spojí.
            ("BIBIGO Gyoza Dumpling S Krevety A Zeleninou 400g", "199.90"),
        ])

    def test_mnozstvi_sazba_a_zaokrouhleni(self):
        kimchi, sake = self.lines[1], self.lines[2]
        self.assertEqual((kimchi["quantity"], kimchi["quantityBasis"], kimchi["unitPrice"], kimchi["vatCode"]),
                         ("2", "PACKAGE", "165.00", "12"))
        self.assertEqual(sake["vatCode"], "21")
        # Zaokrouhlení není položka, ale do součtu patří.
        self.assertEqual(self.document["computedTotal"], "925.00")

    def test_kod_zbozi_se_neposila(self):
        self.assertTrue(all("code" not in line for line in self.lines))
        payload = result_mod.to_payload(self.document, None, "test")
        self.assertTrue(all(line["internalCode"] is None for line in payload["lines"]))

    def test_hlavicka_konci_nad_polozkami(self):
        self.assertEqual(self.document["merchant"], {
            "rawName": "OBCHOD VZOR", "country": "CZ", "street": "Nádražní 1", "postalCode": "11111",
            "city": "Vzorov", "ico": "12345678",
        })
        self.assertTrue(parse.server_text(self.text).endswith("Celkem k úhradě 925,00"))

    def test_desetinne_mnozstvi_bez_jednotky_je_baleni(self):
        document = parse.build_document(self.text.replace("2,00 165,00 330,00", "0,452 730,10 330,00"))
        kimchi = document["lines"][1]
        self.assertEqual((kimchi["quantity"], kimchi["quantityBasis"], kimchi["unitPrice"]), ("1", "PACKAGE", "330.00"))
        self.assertIn("množství 0,452 u 'A Select Kimchi 490g' je bez jednotky, bráno jako balení",
                      document["warnings"])

    def test_mnozstvi_ktere_nesedi_s_cenou_se_ohlasi(self):
        document = parse.build_document(self.text.replace("2,00 165,00 330,00", "2,00 160,00 330,00"))
        kimchi = document["lines"][1]
        self.assertEqual((kimchi["quantity"], kimchi["unitPrice"]), ("1", "330.00"))
        self.assertTrue(any("nesedí s částkou u 'A Select Kimchi 490g'" in warning for warning in document["warnings"]))



class PocetCenaProfileTest(unittest.TestCase):
    """Pokladna se sloupci „Polozka DPH Pocet Cena/ks Celkem": částky bez haléřů, název NAD cenou,
    desetinné množství bez jednotky, zaokrouhlení POD „Celkem" a čas před datem."""

    def setUp(self):
        self.text = _text("pocet-cena")
        self.document = parse.build_document(self.text)
        self.lines = self.document["lines"]

    def test_polozky_s_castkami_bez_haleru(self):
        self.assertEqual(self.document["profile"], "pocet-cena")
        self.assertEqual(self.document["warnings"], [])
        self.assertEqual([(line["rawLabel"], line["lineTotal"]) for line in self.lines], [
            ("Párky KURECí", "256.75"), ("llonganissa", "181.20"), ("panenka z udírny", "180.90"),
        ])

    def test_desetinne_mnozstvi_je_cena_za_kg(self):
        parky = self.lines[0]
        self.assertEqual((parky["quantity"], parky["quantityBasis"], parky["unitPrice"], parky["vatCode"]),
                         ("0.65", "PER_KG", "395.00", "12"))
        self.assertEqual(parky["note"], "jednotka na účtence chybí, bráno jako kg")

    def test_zaokrouhleni_pod_celkem_patri_do_souctu(self):
        self.assertEqual(self.document["printedTotal"], "619.00")
        self.assertEqual(self.document["computedTotal"], "619.00")
        self.assertTrue(self.document["totalMatches"])

    def test_cas_pred_datem_a_adresa_s_psc_na_konci(self):
        self.assertEqual(self.document["purchasedAt"], "2026-10-17T16:03:00+02:00")
        self.assertEqual(self.document["merchant"], {
            "rawName": "OBCHOD VZOR s.r.o.", "country": "CZ", "street": "Nádražní 1", "postalCode": "11111",
            "city": "Vzorov", "ico": "12345678",
        })
        # Patička (platba kartou, číslo dokladu) na server nejde.
        self.assertTrue(parse.server_text(self.text).endswith("CELKEM 619"))

    def test_cele_mnozstvi_je_baleni(self):
        document = parse.build_document(self.text.replace("12% 0,65x 395 256,75", "12% 2x 128,5 257")
                                        .replace("CELKEM 619", "CELKEM 619,25"))
        parky = document["lines"][0]
        self.assertEqual((parky["quantity"], parky["quantityBasis"], parky["unitPrice"]), ("2", "PACKAGE", "128.50"))
        self.assertNotIn("note", parky)
        self.assertTrue(document["totalMatches"])

    def test_mnozstvi_ktere_nesedi_s_cenou_se_ohlasi(self):
        document = parse.build_document(self.text.replace("0,65x 395", "0,65x 359"))
        parky = document["lines"][0]
        self.assertEqual((parky["quantity"], parky["quantityBasis"], parky["unitPrice"]), ("1", "PACKAGE", "256.75"))
        self.assertTrue(any("nesedí s částkou u 'Párky KURECí'" in warning for warning in document["warnings"]))

    def test_nazev_bez_ceny_se_neztrati(self):
        document = parse.build_document(self.text.replace("12% 0,27x 670 180,9\n", ""))
        self.assertEqual(document["lines"][-1]["kind"], "UNKNOWN")
        self.assertIn("nerozpoznaný tvar řádku: 'panenka z udírny'", document["warnings"])

    def test_obecny_profil_cte_cas_pred_datem(self):
        stamp = generic.parse_datetime("000001 16:03:58 17.10.2026")
        self.assertEqual(stamp.isoformat(), "2026-10-17T16:03:00+02:00")
        # Datum před časem má dál přednost.
        self.assertEqual(generic.parse_datetime("30.09.2026 07:42 1.10.2026").isoformat(),
                         "2026-09-30T07:42:00+02:00")

    def test_popisek_casu_mezi_datem_a_casem(self):
        # Penny při platbě hotově: datum s časem jen v hlavičce, na jednom řádku.
        self.assertEqual(generic.parse_datetime("Datum: 05.09.2026 Čas: 11:29:08").isoformat(),
                         "2026-09-05T11:29:00+02:00")
        self.assertEqual(generic.parse_datetime("Datum: 05.09.2026 Cas 11:29").isoformat(),
                         "2026-09-05T11:29:00+02:00")

class ReplayTest(unittest.TestCase):
    """Offline přehrání (replay.py) — stejný rozbor jako worker, jen nad lokálními soubory."""

    def _run(self, paths, **kwargs):
        out = []
        texts = replay.read_parts(paths, self._no_ocr, kwargs.pop("save_ocr", False),
                                  log=lambda *a, **k: out.append(" ".join(map(str, a))))
        document = replay.report(texts, log=lambda *a, **k: out.append(" ".join(map(str, a))), **kwargs)
        return document, "\n".join(out)

    @staticmethod
    def _no_ocr():
        raise AssertionError("textový vstup nesmí volat OCR")

    def test_textovy_vstup_bez_ollamy(self):
        document, output = self._run([TESTDATA / "albert-plny.ocr.txt"])
        self.assertEqual(document, parse.build_document(_text("albert-plny")))
        self.assertIn("profil albert", output)
        self.assertIn("OK součet 387.45 / tištěno 387.45", output)
        self.assertIn("Celkem 387,45  <- celková částka", output)

    def test_varovani_jako_ve_workeru(self):
        _, output = self._run([TESTDATA / "albert-nesedi.ocr.txt"])
        self.assertIn("! nerozpoznaný tvar řádku: 'ROZMAZANÝ ŘÁDEK BEZ CENY'", output)

    def test_obrazek_jde_pres_ocr_a_ulozi_text(self):
        import tempfile

        class FakeOcr:
            model = "fake"

            def ocr(self, image):
                return _text("albert-plny")

        with tempfile.TemporaryDirectory() as tmp:
            image = Path(tmp) / "00.jpg"
            image.write_bytes(b"jpg")
            texts = replay.read_parts([image], FakeOcr, True, log=lambda *a, **k: None)
            self.assertEqual((Path(tmp) / "00.ocr.txt").read_text(encoding="utf-8"), texts[0])


class NormalizeTest(unittest.TestCase):
    def test_kontrolni_cislice_gtin(self):
        for code in ("8594001740659", "90169588", "011210617001", "08594001740659"):
            self.assertTrue(normalize.is_valid_gtin(code), code)
        for code in ("5997321796297", "400990052165", "859400174065", "85940017406599", "8594O01740659"):
            self.assertFalse(normalize.is_valid_gtin(code), code)

    def test_castka_s_mezerou_v_tisicich(self):
        self.assertEqual(str(normalize.parse_amount("1 369,20")), "1369.20")

    def test_castka_nad_tisic_bez_oddelovace(self):
        self.assertEqual(normalize.AMOUNT_RE.findall("CELKEM 1526,70"), ["1526,70"])
        line = lines_mod.parse_item_lines(["TELEVIZE 12990,00 A"]).lines[0]
        self.assertEqual((line.kind, line.line_total), (lines_mod.ITEM, Decimal("12990.00")))

    def test_hlavicka_sloupce_v_oddelovaci_je_sum(self):
        # Albert tiskne „-------Kč---", OCR z toho přečte „Kc---".
        for line in ("Kc---", "-------Kč---", "--- Kč ---", "Kč", "-----"):
            self.assertTrue(normalize.is_noise(line), line)
        for line in ("Kč 19,90", "UNI TWIST ZEL.80ML 19,90 A", "Kc--- 5,90"):
            self.assertFalse(normalize.is_noise(line), line)

    def test_pismeno_O_misto_nuly_jen_v_cisle(self):
        self.assertEqual(str(normalize.parse_amount("98O,2O")), "980.20")


class OllamaOcrTest(unittest.TestCase):
    """Požadavek na Ollamu — bez běžící Ollamy, urlopen je podvržený."""

    def _call(self, respond):
        sent = {}

        def fake_urlopen(request, timeout):
            sent.update(json.loads(request.data.decode("utf-8")))
            return respond(request)

        original = ocr_mod.urllib.request.urlopen
        ocr_mod.urllib.request.urlopen = fake_urlopen
        try:
            return ocr_mod.OllamaOcr().ocr(b"\xff\xd8\xff"), sent
        finally:
            ocr_mod.urllib.request.urlopen = original

    def test_kontext_unese_obrazek_cele_uctenky(self):
        class Response(io.BytesIO):
            def __enter__(self):
                return self

            def __exit__(self, *_):
                return False

        text, sent = self._call(lambda _: Response(json.dumps({"response": "Celkem 10,00"}).encode()))
        self.assertEqual(text, "Celkem 10,00")
        # Výchozí kontext Ollamy (4096) se s obrázkem celé účtenky (~4050 tokenů) nevejde.
        self.assertGreaterEqual(sent["options"]["num_ctx"], 16384)
        self.assertEqual((sent["options"]["temperature"], sent["options"]["seed"]), (0, 0))

    def test_chyba_ollamy_nese_jeji_duvod(self):
        body = b'{"error":"request (4118 tokens) exceeds the available context size (4096 tokens)"}'

        def refuse(request):
            raise urllib.error.HTTPError(request.full_url, 400, "Bad Request", {}, io.BytesIO(body))

        with self.assertRaises(ocr_mod.OcrError) as raised:
            self._call(refuse)
        self.assertIn("400", str(raised.exception))
        self.assertIn("exceeds the available context size", str(raised.exception))


def _dictionary() -> pretty.Dictionary:
    """Pevný slovník pro testy — skutečný slovnik/*.tsv se mění s provozem."""
    dictionary = pretty.Dictionary(language="cs")
    dictionary.add_abbreviation("SELS.", "Selské")
    dictionary.add_abbreviation("MLÉ.", "mléko")
    dictionary.add_abbreviation("ARAŠÍDOVÁ", "arašídová")
    dictionary.add_abbreviation("MORAV.", "Moravia", "albert")
    dictionary.add_abbreviation("BIO", "BIO")
    dictionary.add_abbreviation("ROHLÍK", "rohlík")
    return dictionary


class PrettyLabelTest(unittest.TestCase):
    """Čitelný název řádku (pretty.py) — příklady ze zadání a pasti tokenizace."""

    def _pretty(self, raw, chain="albert"):
        return pretty.pretty_label(raw, chain, _dictionary())

    def test_slova_ktera_model_menil_vyresi_slovnik(self):
        # Model vracel „přirozená", „másla" a „filé" — bez nedořešených slov se ho worker neptá.
        dictionary = pretty.load_dictionary("cs")
        for raw, expected in (("MAGNESIA PRIRODNI NEPERLIVA 1,5L", "Magnesia přírodní neperlivá 1,5l"),
                              ("TATRA MASLO 250G", "Tatra máslo 250g"),
                              ("KUŘECÍ FILET", "Kuřecí filet")):
            with self.subTest(raw):
                result = pretty.pretty_label(raw, None, dictionary)
                self.assertEqual((result.text, result.unresolved), (expected, ()))

    def test_znacka_plati_jen_v_jazyce_kde_je_znackou(self):
        # Klíč slovníku je bez diakritiky — portugalské „magnésia" není minerálka Magnesia.
        result = pretty.pretty_label("MAGNÉSIA 100G", None, pretty.load_dictionary("pt"))
        self.assertEqual((result.text, result.unresolved), ("Magnésia 100g", ("MAGNÉSIA",)))
        for language in ("cs", "sk"):
            with self.subTest(language):
                dictionary = pretty.load_dictionary(language)
                self.assertEqual(pretty.pretty_label("VODA MAGNESIA", None, dictionary).text, "Voda Magnesia")
                self.assertEqual(pretty.pretty_label("SYR TATRA", None, dictionary).text.split()[1], "Tatra")

    def test_priklady_ze_zadani(self):
        self.assertEqual(self._pretty("ROHLÍK43GR").text, "Rohlík 43g")
        self.assertEqual(self._pretty("NUGETA ARASÍDOVÁ340G").text, "Nugeta arašídová 340g")
        self.assertEqual(self._pretty("OLMA SELS.MLÉ.3,9%1L").text, "Olma Selské mléko 3,9% 1l")

    def test_vodítko_gramaze_jen_z_hmotnosti_a_objemu(self):
        self.assertEqual(self._pretty("ROHLÍK43GR").net_content, ("43", "G"))
        self.assertEqual(self._pretty("RED BULL 0,25L").net_content, ("0.25", "L"))
        self.assertIsNone(self._pretty("WM TORTILLA 25CM").net_content)
        # Násobné balení: cena je za celé balení, vodítkem je celková gramáž (8 x 50 ml).
        self.assertEqual(self._pretty("UNI TWISTER 8X50ML").net_content, ("400", "ML"))
        self.assertEqual(self._pretty("VODA 4X1,5L").net_content, ("6", "L"))
        self.assertIsNone(self._pretty("JOGURT 6X").net_content)
        self.assertIsNone(self._pretty("PAPIR 4X10KS").net_content)
        self.assertEqual(self._pretty("UNI TWISTER 8X50ML").text, "Uni twister 8x50ml")

    def test_rucni_prepis_plati_i_pro_slepene_tokeny(self):
        # Účtenka 20: OCR jednou přečte „TVAROHOVY 6X45ML", jindy „TVAROHOVY6X45ML".
        dictionary = pretty.Dictionary()
        dictionary.add_override("MÍŠA TVAROHOVÝ 6X45ML", "Míša tvarohový nanuk 6x45ml")
        result = pretty.pretty_label("MÍšA TVAROHOVY6X45ML", "albert", dictionary)
        self.assertEqual((result.text, result.source, result.net_content),
                         ("Míša tvarohový nanuk 6x45ml", pretty.SOURCE_DICT, ("270", "ML")))

    def test_zkratka_retezce_plati_jen_pro_nej(self):
        self.assertEqual(self._pretty("GRAN MORAV.100G", "albert").text, "Gran Moravia 100g")
        self.assertEqual(self._pretty("GRAN MORAV.100G", "obecny").text, "Gran morav. 100g")

    def test_nevyresena_slova_jdou_modelu(self):
        result = self._pretty("CHOC.SM.BÍLY330G")
        self.assertEqual(result.source, pretty.SOURCE_RULES)
        self.assertEqual(result.unresolved, ("CHOC.", "SM.", "BÍLY"))

    def test_citelny_popisek_obchodu_se_nemeni(self):
        raw = "Lenor aviváž 1239ml 59PD Sensitive"
        result = self._pretty(raw, "tamda")
        self.assertEqual(result.text, raw)
        self.assertEqual(result.unresolved, ())
        self.assertEqual(result.net_content, ("1239", "ML"))

    def test_cislo_slepene_s_pismeny_neni_jednotka(self):
        self.assertEqual(pretty.tokenize("PRACI GEL 4L 80PD"), ["PRACI", "GEL", "4L", "80", "PD"])

    def test_rucni_prepis_celeho_oznaceni_vyhraje(self):
        dictionary = _dictionary()
        dictionary.add_override("TAPAS SPIAN.ROM.70G", "Tapas Spianata Romana 70g", "albert")
        result = pretty.pretty_label("TAPAS SPIAN. ROM.70G", "albert", dictionary)
        self.assertEqual((result.text, result.source), ("Tapas Spianata Romana 70g", pretty.SOURCE_DICT))
        self.assertEqual(result.net_content, ("70", "G"))

    def test_norm_label_jako_v_databazi(self):
        # core.norm_label: interpunkce -> mezera, bez diakritiky, malými, sloučené mezery.
        self.assertEqual(pretty.norm_label("TUK.ROHLIK"), "tuk rohlik")
        self.assertEqual(pretty.norm_label(" GRAN MORAV.STR.100G "), "gran morav str 100g")
        self.assertEqual(pretty.norm_label("KUŘ.PRSNÍ  ŘÍZKY"), "kur prsni rizky")
        self.assertEqual(pretty.norm_label("ÖLZ_SANDWICH"), "olz sandwich")

    def test_slovnik_v_repozitari_jde_nacist(self):
        dictionary = pretty.load_dictionary("cs")
        self.assertEqual(dictionary.abbreviation("sels.", None), "Selské")

    def test_zkratky_z_ucetenek_20_22_30_rozepise_slovnik(self):
        # Model tyhle názvy zkoušel opravit a neprošel kontrolou — slovník je teď vyřeší sám,
        # takže se na ně model vůbec neptá.
        dictionary = pretty.load_dictionary("cs")
        cases = [
            ("KUŘ.ŠUNKA ZAUZ.NJ", "albert", "Kuřecí šunka zauzená nejvyšší jakosti"),
            ("RUST.BRAM.CHLEB 420G", "albert", "Rustikální bramborový chleb 420g"),
            ("KUŘECÍ ŠUNKA NEJ.J.100G", "albert", "Kuřecí šunka nejvyšší jakosti 100g"),
            ("KOFOLA 2L", "coop", "Kofola 2l"),
        ]
        for raw, chain, expected in cases:
            with self.subTest(raw=raw):
                result = pretty.pretty_label(raw, chain, dictionary)
                self.assertEqual((result.text, result.source, result.unresolved),
                                 (expected, pretty.SOURCE_RULES, ()))
        # Rod „bramborový" sedí jen na Albertův chleb — jinde zkratka zůstává.
        self.assertIn("BRAM.", pretty.pretty_label("RUST.BRAM.CHLEB 420G", "coop", dictionary).unresolved)
        self.assertEqual(dictionary.category("Rustikální bramborový chleb 420g", "albert"), "chleba")
        self.assertEqual(dictionary.category("Kofola 2l", "coop"), "limonady-a-kola")

    def test_citelny_tisk_se_zkratkami_prepise_jen_rucni_prepis(self):
        # Tisk malými písmeny pravidla nechávají, jak je — zkratky v něm rozepíše jen nazvy.tsv.
        # „10" je useknutá gramáž (100g), na vodítko gramáže se z ní proto nesahá.
        dictionary = pretty.load_dictionary("cs")
        cases = [
            ("Jihoč.eidam plát.45% 10", "Jihočeský eidam 45% plátky 100g", None),
            ("Vepř.mělněné maso XXL 1kg", "Vepřové mělněné maso XXL 1kg", ("1", "KG")),
            ("Zmrz.s karam.přích.200ml", "Zmrzlina s karamelovou příchutí 200ml", ("200", "ML")),
        ]
        for raw, expected, net_content in cases:
            with self.subTest(raw=raw):
                result = pretty.pretty_label(raw, None, dictionary)
                self.assertEqual((result.text, result.source, result.net_content),
                                 (expected, pretty.SOURCE_DICT, net_content))
        self.assertEqual(dictionary.category("Zmrzlina s karamelovou příchutí 200ml", None), "zmrzlina")

    def test_zkratky_z_ucetenky_tesco_38_rozepise_slovnik(self):
        dictionary = pretty.load_dictionary("cs")
        cases = [
            # DZK a BL zatím nikdo nerozluštil — zůstanou na model.
            ("DZK K.ŠUNKA ZAU.100g", "Dzk kuřecí šunka zauzená 100g", ("DZK",), "uzeniny-a-salamy"),
            ("HOL JOGU.BOR.BL 85ml", "Holandia jogurt borůvkový bl 85ml", ("BL",), "jogurty"),
            ("MIL MLÉČNA ČOKO.250g", "Milka mléčná čokoláda 250g", (), "cokolada"),
            ("TVAROH TUCNY 250 g", "Tvaroh tučný 250g", (), "tvaroh-a-termix"),
        ]
        for raw, expected, unresolved, category in cases:
            with self.subTest(raw=raw):
                result = pretty.pretty_label(raw, "tesco", dictionary)
                self.assertEqual((result.text, result.source, result.unresolved),
                                 (expected, pretty.SOURCE_RULES, unresolved))
                self.assertEqual(dictionary.category(result.text, "tesco"), category)
        # Jednopísmenné K. platí jen pro Tesco.
        self.assertIn("K.", pretty.pretty_label("DZK K.ŠUNKA ZAU.100g", "albert", dictionary).unresolved)

    def test_zapis_do_slovniku_a_zpet(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            pretty.append_row(directory / "cs" / pretty.ABBREVIATIONS_FILE, ["KVAS.", "kváskem", "albert"])
            pretty.append_row(directory / "cs" / pretty.OVERRIDES_FILE, ["ROHLÍK43GR", "Rohlík tukový 43g", ""])
            dictionary = pretty.load_dictionary("cs", directory)
        self.assertEqual(dictionary.abbreviation("KVAS.", "albert"), "kváskem")
        self.assertEqual(dictionary.override("rohlík43gr", "penny"), "Rohlík tukový 43g")


CS = languages.LANGUAGES["cs"]


class AiPrettyTest(unittest.TestCase):
    """Kontrola výstupu modelu (ai_pretty.merge) — jen kosmetika projde."""

    def test_doplnena_diakritika_a_rozepsana_zkratka_projde(self):
        self.assertIsNone(ai_pretty.accept("Nugeta arasidova 340g", "Nugeta arašídová 340g", CS))
        self.assertIsNone(ai_pretty.accept("Olma sels. mlé. 3,9% 1l", "Olma Selské mléko 3,9% 1l", CS))
        self.assertIsNone(ai_pretty.accept("Choc. jogurt bíly 330g", "Choc. jogurt bílý 330g", CS))

    def test_zmena_cisla_neprojde(self):
        self.assertIn("číslo", ai_pretty.accept("Rohlík 43g", "Rohlík 45g", CS))
        self.assertIn("číslo", ai_pretty.accept("Mléko 3,9% 1l", "Mléko 3.9% 1l", CS))

    def test_prejmenovani_a_zmena_poctu_slov_neprojde(self):
        self.assertIn("slovo", ai_pretty.accept("Gran str. 100g", "Gran Padano 100g", CS))
        self.assertIn("počet", ai_pretty.accept("Rohlík 43g", "Rohlík tukový 43g", CS))
        self.assertIn("počet", ai_pretty.accept("Pilsner Urquell ležák 0,5l", "Pilsner ležák 0,5l", CS))

    def test_vytistenou_diakritiku_model_neodebere(self):
        self.assertIn("slovo", ai_pretty.accept("Ölz sandwich 750g", "Olz sandwich 750g", CS))

    def test_zmenene_slovo_neshodi_zbytek_nazvu(self):
        for rules, answer, expected in (
                ("Kureci filet", "Kuřecí filé", "Kuřecí filet"),
                ("Magnesia prirodni neperliva 1,5l", "Magnesia přirozená neperlivá 1,5l",
                 "Magnesia prirodni neperlivá 1,5l"),
                ("Tatra maslo 250g", "Tatra másla 250g", "Tatra maslo 250g")):
            with self.subTest(rules):
                text, reasons = ai_pretty.merge(rules, answer, CS)
                self.assertEqual((text, len(reasons)), (expected, 1))

    def test_zmenene_cislo_nebo_pocet_slov_zahodi_cely_nazev(self):
        for answer in ("Kuřecí filet 250g", "Kuřecí filet", "Kuřecí filet čerstvý 200g", "", None):
            with self.subTest(answer):
                text, reasons = ai_pretty.merge("Kureci filet 200g", answer, CS)
                self.assertEqual((text, len(reasons)), ("Kureci filet 200g", 1))

    def test_zmenena_samostatna_jednotka_zahodi_cely_nazev(self):
        # Pravidla lepí k číslu jen gramáž, „cm", „mm", „m" a „ks" zůstávají jako vlastní slovo.
        for rules, answer in (("Alobal sirka 30 cm", "Alobal šířka 30 mm"),
                              ("Alobal sirka (30 cm)", "Alobal šířka (30 mm)"),
                              ("Sacky male 10 ks", "Sáčky malé 10 cm"),
                              ("Sacky male 10 pd", "Sáčky malé 10 cm")):
            with self.subTest(rules):
                text, reasons = ai_pretty.merge(rules, answer, CS)
                self.assertEqual((text, len(reasons)), (rules, 1))
                self.assertIn("jednotka", reasons[0])

    def test_velikost_pismene_za_cislem_neni_zmena_jednotky(self):
        # „10 M" je velikost vajec, ne 10 metrů.
        self.assertEqual(ai_pretty.merge("Vejce cerstva 10 m", "Vejce čerstvá 10 M", CS),
                         ("Vejce čerstvá 10 M", []))

    def test_polish_neprijme_nazev_se_zmenenou_jednotkou(self):
        class Model:
            def complete(self, names, language):
                return {"0": "Alobal šířka 30 mm"}

        items = [pretty.pretty_label("ALOBAL SIRKA 30 CM", None, pretty.Dictionary(language="cs"))]
        polished = ai_pretty.polish(items, Model(), "cs", lambda _line: None)
        self.assertEqual((polished[0].text, polished[0].source), ("Alobal sirka 30 cm", pretty.SOURCE_RULES))

    def test_castecne_prijaty_nazev_ma_zdroj_ai_a_vypise_se(self):
        class Model:
            def complete(self, names, language):
                return {"0": "Kuřecí filé"}

        log = []
        items = [pretty.pretty_label("KURECI FILET", None, pretty.Dictionary(language="cs"))]
        polished = ai_pretty.polish(items, Model(), "cs", log.append)
        self.assertEqual((polished[0].text, polished[0].source), ("Kuřecí filet", pretty.SOURCE_AI))
        self.assertIn("„filet“ → „filé“", log[0])

    def test_polish_vezme_jen_co_projde_a_vypadek_neni_chyba(self):
        items = [pretty.pretty_label(raw, "albert", _dictionary())
                 for raw in ("NUGETA LISKOVA 340G", "ROHLÍK43GR", "GRAN STR.100G")]

        class Model:
            def complete(self, names, language):
                self.sent = names
                return {"0": "Nugeta lísková 340g", "2": "Gran Padano 100g"}

        model = Model()
        log = []
        polished = ai_pretty.polish(items, model, "cs", log.append)
        # „Rohlík 43g" pravidla vyřešila celé — modelu se neposílá.
        self.assertEqual(set(model.sent), {"0", "2"})
        self.assertEqual((polished[0].text, polished[0].source), ("Nugeta lísková 340g", pretty.SOURCE_AI))
        self.assertEqual((polished[2].text, polished[2].source), ("Gran str. 100g", pretty.SOURCE_RULES))
        self.assertTrue(any("zamítnut" in line for line in log))

        class Down:
            def complete(self, names, language):
                raise OSError("connection refused")

        self.assertEqual(ai_pretty.polish(items, Down(), "cs", log.append), items)

    def test_payload_nese_citelny_nazev_vedle_syroveho(self):
        document = parse.build_document(_text("albert-plny"))
        payload = result_mod.to_payload(document, None, "test", _dictionary())
        rohlik = next(line for line in payload["lines"] if line["label"] == "ROHLÍK43GR")
        self.assertEqual(rohlik["labelDisplay"], "Rohlík 43g")
        self.assertEqual(rohlik["labelDisplaySource"], "RULES")
        self.assertEqual((rohlik["netContentValue"], rohlik["netContentUom"]), ("43", "G"))

    def test_bez_slovniku_payload_beze_zmeny(self):
        document = parse.build_document(_text("albert-plny"))
        payload = result_mod.to_payload(document, None, "test")
        self.assertNotIn("labelDisplay", payload["lines"][0])

    def test_replay_vypise_citelne_nazvy(self):
        out = []
        document = parse.build_document(_text("albert-plny"))
        replay.report_names(document, _dictionary(), log=out.append)
        self.assertTrue(any("ROHLÍK43GR" in line and "Rohlík 43g" in line for line in out))


class FakeCuratorApi:
    def __init__(self, conflict_with=None):
        self.searches = []
        self.mapped = []
        self.conflict_with = conflict_with

    def search_products(self, query, store_id, limit=8):
        self.searches.append((query, store_id))
        return [{"id": 11, "name": "Gran Moravia strouhaný", "netContentValue": 100, "netContentUom": "G",
                 "status": "ACTIVE", "score": 0.81},
                {"id": 12, "name": "Grana Padano", "status": "ACTIVE", "score": 0.4}]

    def map_label(self, label, chain_id, store_id, product_id, replace=False):
        self.mapped.append((label, chain_id, store_id, product_id, replace))
        if self.conflict_with and not replace:
            return {"outcome": "CONFLICT", "existingProductId": self.conflict_with}
        return {"outcome": "CREATED", "productId": product_id, "suggestedLines": 3}


class CurateTest(unittest.TestCase):
    """Kurátorství na lokální stanici (curate.py) — vstup z klávesnice nahrazený seznamem."""

    ITEM = {"label": "GRAN MORAV.STR.100G", "chainId": 1, "chainSlug": "albert", "chainName": "Albert",
            "storeId": None, "storeCountry": "CZ", "sampleStoreId": 5, "lineCount": 4, "lastSeenDay": "2026-10-30",
            "netContentValue": 100, "netContentUom": "G"}

    def _session(self, answers, api=None, directory=None):
        out = []
        answers = iter(answers)
        session = curate.Session(api or FakeCuratorApi(), _dictionary(), directory or Path("/nonexistent"),
                                 read=lambda prompt="": next(answers), write=out.append)
        return session, out

    def test_hleda_bez_cisel_a_paruje_vybrane_zbozi_v_rozsahu_retezce(self):
        api = FakeCuratorApi()
        session, out = self._session(["2"], api)
        session.run([dict(self.ITEM)])
        self.assertEqual(api.searches[0], ("Gran Moravia str.", 5))
        self.assertEqual(api.mapped, [("GRAN MORAV.STR.100G", 1, None, 12, False)])
        self.assertEqual(session.mapped, 1)

    def test_enter_vezme_prvniho_kandidata(self):
        api = FakeCuratorApi()
        session, _ = self._session([""], api)
        session.run([dict(self.ITEM)])
        self.assertEqual(api.mapped[0][3], 11)

    def test_konflikt_se_prepise_jen_po_potvrzeni(self):
        api = FakeCuratorApi(conflict_with=99)
        session, _ = self._session(["1", "n", "1", "a"], api)
        session.run([dict(self.ITEM)])
        self.assertEqual([call[4] for call in api.mapped], [False, False, True])

    def test_oprava_nazvu_a_zkratka_se_zapisou_do_slovniku(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            session, out = self._session(["zr STR.=strouhaný", "e Gran Moravia strouhaný 100g", "s"],
                                         directory=directory)
            session.run([dict(self.ITEM)])
            dictionary = pretty.load_dictionary("cs", directory)
        self.assertEqual(dictionary.abbreviation("STR.", "albert"), "strouhaný")
        self.assertIsNone(dictionary.abbreviation("STR.", "penny"))
        self.assertEqual(dictionary.override("GRAN MORAV.STR.100G", "albert"), "Gran Moravia strouhaný 100g")
        self.assertIn("      čitelně: Gran Moravia strouhaný 100g", out)

    def test_oprava_slovenskeho_oznaceni_jde_do_slovenskeho_slovniku(self):
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp)
            session, _ = self._session(["zr STR.=strúhaný", "s"], directory=directory)
            session.run([{**self.ITEM, "storeCountry": "SK"}])
            self.assertEqual(pretty.load_dictionary("sk", directory).abbreviation("STR.", "albert"), "strúhaný")
            self.assertIsNone(pretty.load_dictionary("cs", directory).abbreviation("STR.", "albert"))

    def test_bez_zeme_prodejny_se_do_slovniku_nezapisuje(self):
        with tempfile.TemporaryDirectory() as tmp:
            session, out = self._session(["e Cokoli", "s"], directory=Path(tmp))
            session.run([{**self.ITEM, "storeCountry": None}])
            self.assertEqual(list(Path(tmp).iterdir()), [])
        self.assertTrue(any("neznámý jazyk" in line for line in out))

    def test_q_ukonci_celou_relaci(self):
        api = FakeCuratorApi()
        session, _ = self._session(["q"], api)
        session.run([dict(self.ITEM), dict(self.ITEM)])
        self.assertEqual(len(api.searches), 1)


if __name__ == "__main__":
    unittest.main()


class FakeClassifier:
    def __init__(self, answers: dict | None = None, error: Exception | None = None):
        self.answers = answers or {}
        self.error = error
        self.calls = []

    def complete(self, categories, items, language):
        self.calls.append((categories, items))
        if self.error:
            raise self.error
        return self.answers


class ClassifyTest(unittest.TestCase):
    CATEGORIES = [{"slug": "mleko", "path": "Potraviny › Mléčné výrobky › Mléko"},
                  {"slug": "testoviny", "path": "Potraviny › Trvanlivé › Těstoviny"}]

    def test_platny_navrh_projde(self):
        lines = [{"label": "MLEKO POL.", "labelDisplay": "Mléko pol.", "quantityUnit": "PCS"}]
        ai_classify.classify(lines, self.CATEGORIES, FakeClassifier({"0": {"category": "mleko", "unit": "l"}}),
                             log=lambda *_: None)
        self.assertEqual((lines[0]["categoryHint"], lines[0]["unitHint"]), ("mleko", "L"))

    def test_model_dostane_citelny_nazev_a_cesty_kategorii(self):
        classifier = FakeClassifier({})
        lines = [{"label": "MLEKO POL.", "labelDisplay": "Mléko pol.", "quantityUnit": "PCS"}]
        ai_classify.classify(lines, self.CATEGORIES, classifier, log=lambda *_: None)
        categories, items = classifier.calls[0]
        self.assertEqual(items, {"0": "Mléko pol."})
        self.assertEqual(categories["mleko"], "Potraviny › Mléčné výrobky › Mléko")

    def test_neznama_kategorie_a_jednotka_se_zahodi(self):
        lines = [{"label": "NECO", "quantityUnit": "PCS"}]
        ai_classify.classify(lines, self.CATEGORIES, FakeClassifier({"0": {"category": "vymysl", "unit": "KS"}}),
                             log=lambda *_: None)
        self.assertEqual((lines[0]["categoryHint"], lines[0]["unitHint"]), (None, None))

    def test_slug_podany_jako_cesta_se_prijme_podle_posledniho_segmentu(self):
        # Skutečná odpověď qwen2.5:14b — rodič „mlecko-vyrobky" neexistuje, slug „mleko" ano.
        lines = [{"label": "MLEKO", "quantityUnit": "PCS"}, {"label": "SPAGETY", "quantityUnit": "PCS"}]
        answers = {"0": {"category": "mlecko-vyrobky/mleko", "unit": None},
                   "1": {"category": "Potraviny › Trvanlivé › testoviny", "unit": None}}
        ai_classify.classify(lines, self.CATEGORIES, FakeClassifier(answers), log=lambda *_: None)
        self.assertEqual([l["categoryHint"] for l in lines], ["mleko", "testoviny"])

    def test_cesta_s_neznamym_poslednim_segmentem_se_zahodi(self):
        lines = [{"label": "JOGURT", "quantityUnit": "PCS"}]
        logged = []
        ai_classify.classify(lines, self.CATEGORIES, FakeClassifier({"0": {"category": "mleko/jogurty"}}),
                             log=logged.append)
        self.assertIsNone(lines[0]["categoryHint"])
        self.assertTrue(any("neznámá kategorie „mleko/jogurty“" in message for message in logged))

    def test_null_od_modelu_neni_zamitnuti(self):
        lines = [{"label": "TASKA", "quantityUnit": "PCS"}, {"label": "MLEKO", "quantityUnit": "PCS"}]
        logged = []
        ai_classify.classify(lines, self.CATEGORIES,
                             FakeClassifier({"0": None, "1": {"category": "mleko", "unit": "NULL"}}), log=logged.append)
        self.assertEqual([(l["categoryHint"], l["unitHint"]) for l in lines], [(None, None), ("mleko", None)])
        self.assertEqual(logged, [])

    def test_jednotka_proti_vytistene_gramazi_se_zahodi(self):
        lines = [{"label": "TESTOV. 500G", "quantityUnit": "PCS", "netContentUom": "G"}]
        ai_classify.classify(lines, self.CATEGORIES, FakeClassifier({"0": {"category": "testoviny", "unit": "L"}}),
                             log=lambda *_: None)
        self.assertEqual((lines[0]["categoryHint"], lines[0]["unitHint"]), ("testoviny", None))

    def test_vahove_zbozi_jednotku_nedostane(self):
        lines = [{"label": "BANANY", "quantityUnit": "KG"}]
        ai_classify.classify(lines, self.CATEGORIES, FakeClassifier({"0": {"category": None, "unit": "G"}}),
                             log=lambda *_: None)
        self.assertIsNone(lines[0]["unitHint"])

    def test_vypadek_modelu_neni_chyba_uctenky(self):
        lines = [{"label": "MLEKO", "quantityUnit": "PCS"}]
        ai_classify.classify(lines, self.CATEGORIES, FakeClassifier(error=urllib.error.URLError("down")),
                             log=lambda *_: None)
        self.assertNotIn("categoryHint", lines[0])

    def test_payload_nese_navrh_az_po_citelnych_nazvech(self):
        document = parse.build_document(_text("albert-plny"))
        classifier = FakeClassifier({})
        payload = result_mod.to_payload(document, None, "m", pretty.Dictionary(), None, lambda *_: None,
                                        classifier, self.CATEGORIES)
        _, items = classifier.calls[0]
        self.assertEqual(len(items), len(payload["lines"]))
        self.assertTrue(all("categoryHint" in line for line in payload["lines"]))

    def test_jednotka_ani_kategorie_jineho_typu_nesrazi_uctenku(self):
        lines = [{"label": "MLEKO", "quantityUnit": "PCS"}, {"label": "SIRUP", "quantityUnit": "PCS"}]
        answers = {"0": {"category": ["mleko"], "unit": ["L"]}, "1": {"category": {"x": 1}, "unit": {"u": "L"}}}
        ai_classify.classify(lines, self.CATEGORIES, FakeClassifier(answers), log=lambda *_: None)
        self.assertEqual([(l["categoryHint"], l["unitHint"]) for l in lines], [(None, None), (None, None)])

    ICE_CREAM = CATEGORIES + [{"slug": "zmrzlina", "path": "Potraviny › Mražené › Zmrzlina"},
                              {"slug": "jogurty", "path": "Potraviny › Mléčné výrobky › Jogurty"}]

    def _dictionary(self):
        dictionary = pretty.Dictionary()
        dictionary.add_category("twister", "jogurty")
        dictionary.add_category("uni twister", "zmrzlina")
        dictionary.add_category("míša", "zmrzlina")
        return dictionary

    def test_slovnik_prebije_kategorii_modelu_jednotka_zustava(self):
        lines = [{"label": "MISA TVAROHOVY 6X45ML", "labelDisplay": "Míša tvarohový nanuk 6x45ml",
                  "quantityUnit": "PCS", "netContentUom": "ML"}]
        logged = []
        ai_classify.classify(lines, self.ICE_CREAM,
                             FakeClassifier({"0": {"category": "mlecko-vyrobky/tvaroh", "unit": "ML"}}),
                             log=logged.append, dictionary=self._dictionary())
        self.assertEqual((lines[0]["categoryHint"], lines[0]["unitHint"]), ("zmrzlina", "ML"))
        self.assertEqual(logged, [])

    def test_delsi_klic_slovniku_ma_prednost(self):
        lines = [{"label": "UNI TWISTER 8X50ML", "quantityUnit": "PCS"}]
        ai_classify.classify(lines, self.ICE_CREAM, None, log=lambda *_: None, dictionary=self._dictionary())
        self.assertEqual(lines[0]["categoryHint"], "zmrzlina")

    def test_slovnik_plati_i_pri_vypadku_modelu(self):
        lines = [{"label": "MISA 6X45ML", "quantityUnit": "PCS"}, {"label": "MLEKO", "quantityUnit": "PCS"}]
        ai_classify.classify(lines, self.ICE_CREAM, FakeClassifier(error=urllib.error.URLError("down")),
                             log=lambda *_: None, dictionary=self._dictionary())
        self.assertEqual((lines[0]["categoryHint"], lines[0]["unitHint"]), ("zmrzlina", None))
        self.assertNotIn("categoryHint", lines[1])

    def test_slovnik_s_neznamym_slugem_se_ignoruje(self):
        dictionary = pretty.Dictionary()
        dictionary.add_category("mleko", "vymysl")
        lines = [{"label": "MLEKO", "quantityUnit": "PCS"}]
        logged = []
        ai_classify.classify(lines, self.CATEGORIES, FakeClassifier({"0": {"category": "mleko"}}),
                             log=logged.append, dictionary=dictionary)
        self.assertEqual(lines[0]["categoryHint"], "mleko")
        self.assertTrue(any("neznámý slug „vymysl“" in message for message in logged))

    def test_klic_slovniku_musi_byt_cele_slovo(self):
        dictionary = pretty.Dictionary()
        dictionary.add_category("misa", "zmrzlina")
        self.assertIsNone(dictionary.category("Misanka sýr", None))
        self.assertEqual(dictionary.category("MÍŠA TVAROHOVÝ", None), "zmrzlina")

    def test_klic_slovniku_sedi_i_na_slepeny_tisk(self):
        dictionary = pretty.Dictionary()
        dictionary.add_category("sme kys", "smetana-a-zakysane-vyrobky")
        dictionary.add_category("kuř prs", "drubez")
        self.assertEqual(dictionary.category("NPBIO SME.KYS15%175G", None), "smetana-a-zakysane-vyrobky")
        self.assertEqual(dictionary.category("Kuř. prs.řízkyDM", None), "drubez")

    def test_retezcova_polozka_slovniku_ma_prednost(self):
        dictionary = pretty.Dictionary()
        dictionary.add_category("tip", "mleko")
        dictionary.add_category("tip", "testoviny", "coop")
        self.assertEqual(dictionary.category("Tip", "coop"), "testoviny")
        self.assertEqual(dictionary.category("Tip", "albert"), "mleko")

    def test_slovnik_se_nacte_ze_souboru(self):
        with tempfile.TemporaryDirectory() as directory:
            Path(directory, "cs").mkdir()
            Path(directory, "cs", "kategorie.tsv").write_text("# komentář\nmíša\tzmrzlina\ntip\tchleba\tcoop\n",
                                                       encoding="utf-8")
            dictionary = pretty.load_dictionary("cs", Path(directory))
        self.assertEqual(dictionary.category("Míša tvarohový", None), "zmrzlina")
        self.assertEqual(dictionary.category("Tip", "coop"), "chleba")
        self.assertIsNone(dictionary.category("Tip", None))

    def test_odpoved_ktera_neni_objekt_se_zahodi(self):
        lines = [{"label": "MLEKO", "quantityUnit": "PCS"}]
        ai_classify.classify(lines, self.CATEGORIES, FakeClassifier({"0": ["mleko", "L"]}), log=lambda *_: None)
        self.assertEqual((lines[0]["categoryHint"], lines[0]["unitHint"]), (None, None))

