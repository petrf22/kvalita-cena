package cz.kvalitacena.ui.receipt

import cz.kvalitacena.network.Receipt
import cz.kvalitacena.network.ReceiptLineCounts
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ReceiptStorePrefillTest {

  private fun receipt(name: String? = null, address: String? = null, ico: String? = null) = Receipt(
    id = "1",
    processingStatus = "PROCESSED",
    reviewStatus = "PENDING",
    createdAt = "2026-10-26T10:00:00Z",
    storeNameRaw = name,
    storeAddressRaw = address,
    storeIcoRaw = ico,
    lineCounts = ReceiptLineCounts(total = 0, unmatched = 0, suggested = 0, matched = 0, ignored = 0),
  )

  @Test
  fun uliceAPscSMestem() {
    assertEquals(ReceiptAddress("Nádražní 1", "100 00", "Vzorov"), splitReceiptAddress("Nádražní 1, 100 00 Vzorov"))
  }

  @Test
  fun pscBezMezery() {
    assertEquals(ReceiptAddress("Nádražní 1", "10000", "Vzorov"), splitReceiptAddress("Nádražní 1, 10000 Vzorov"))
  }

  @Test
  fun rakouskePscMaCtyriCislice() {
    assertEquals(ReceiptAddress("Ring 1", "1010", "Wien"), splitReceiptAddress("Ring 1, 1010 Wien"))
  }

  @Test
  fun jenPscSMestem() {
    assertEquals(ReceiptAddress(null, "100 00", "Praha 10"), splitReceiptAddress("100 00 Praha 10"))
  }

  @Test
  fun jenUliceKdyzParserPscNenasel() {
    assertEquals(ReceiptAddress("Nádražní 1", null, null), splitReceiptAddress("Nádražní 1"))
  }

  @Test
  fun carkaVUliciSeNerozdeli() {
    assertEquals(
      ReceiptAddress("OC Galerie, Hlavní 5", "602 00", "Brno"),
      splitReceiptAddress("OC Galerie, Hlavní 5, 602 00 Brno"),
    )
  }

  @Test
  fun bezPscZustaneCelyTextVUlici() {
    assertEquals(ReceiptAddress("OC Galerie, Hlavní 5", null, null), splitReceiptAddress("OC Galerie, Hlavní 5"))
  }

  @Test
  fun uliceSCislemAMestoBezPsc() {
    assertEquals(ReceiptAddress("Hlavní 12", null, "Vzorov"), splitReceiptAddress("Hlavní 12, Vzorov"))
    assertEquals(ReceiptAddress("Hlavní 12/3a", null, "Praha 4"), splitReceiptAddress("Hlavní 12/3a, Praha 4"))
  }

  @Test
  fun adresaZBillyVelkymiPismenyBezPsc() {
    assertEquals(ReceiptAddress("HUSOVA 1058", null, "JIČIN"), splitReceiptAddress("HUSOVA 1058, JIČIN"))
  }

  @Test
  fun mestskaCastBezPscPatriKMestu() {
    assertEquals(
      ReceiptAddress("HLAVNÍ 12", null, "PRAHA 4, NUSLE"),
      splitReceiptAddress("HLAVNÍ 12, PRAHA 4, NUSLE"),
    )
  }

  @Test
  fun prazdnaAdresa() {
    assertEquals(ReceiptAddress(null, null, null), splitReceiptAddress(null))
    assertEquals(ReceiptAddress(null, null, null), splitReceiptAddress("  "))
  }

  @Test
  fun predvyplneniZHlavicky() {
    assertEquals(
      StorePrefill("albert", "Nádražní 1", "100 00", "Vzorov", "12345678"),
      receiptStorePrefill(receipt(" albert ", "Nádražní 1, 100 00 Vzorov", "12345678")),
    )
  }

  @Test
  fun bezHlavickyNeniCimPredvyplnit() {
    assertNull(receiptStorePrefill(receipt()))
    assertNull(receiptStorePrefill(receipt(name = " ", address = "", ico = " ")))
  }

  @Test
  fun vedleKandidataZOsmJenIco() {
    assertEquals(
      StorePrefill(name = null, street = null, postalCode = null, city = null, ico = "12345678"),
      StorePrefill("albert", "Nádražní 1", "100 00", "Vzorov", "12345678").besideOsmCandidate(candidateHasCity = true),
    )
  }

  @Test
  fun vedleKandidataZOsmBezIcoNeniCoPrevzit() {
    assertNull(StorePrefill("albert", "Nádražní 1", "100 00", "Vzorov", null).besideOsmCandidate(candidateHasCity = true))
  }

  @Test
  fun kandidatBezMestaPrevezmeCelouAdresuZUctenky() {
    // OSM provozovna bez addr:city — bez města by formulář nešel uložit. Celá adresa, ne jen
    // město, ať nevznikne smíchaná adresa ze dvou zdrojů (stejně jako web).
    assertEquals(
      StorePrefill(name = null, street = "Nádražní 1", postalCode = "100 00", city = "Vzorov", ico = null),
      StorePrefill("albert", "Nádražní 1", "100 00", "Vzorov", null).besideOsmCandidate(candidateHasCity = false),
    )
    assertNull(StorePrefill("albert", "Nádražní 1", null, null, null).besideOsmCandidate(candidateHasCity = false))
  }

  @Test
  fun dotazDoOsmZHlavicky() {
    assertEquals(
      ReceiptOsmQuery(name = "albert", street = "Nádražní 1", city = "Vzorov", postalCode = "100 00"),
      receiptOsmQuery(receipt(" albert ", "Nádražní 1, 100 00 Vzorov", "12345678")),
    )
  }

  @Test
  fun bezUliceSeDoOsmNeptame() {
    // Jen „PSČ Město" — Nominatim by vrátil střed obce a nabídka by byla náhodné obchody z centra.
    assertNull(receiptOsmQuery(receipt(address = "100 00 Praha 10")))
  }

  @Test
  fun bezMestaSeDoOsmNeptame() {
    // Parser PSČ nenašel — celý text skončí v ulici a město chybí (server ho vyžaduje).
    assertNull(receiptOsmQuery(receipt(name = "albert", address = "Nádražní 1", ico = "12345678")))
    assertNull(receiptOsmQuery(receipt(name = "albert")))
    assertNull(receiptOsmQuery(receipt()))
  }
}
