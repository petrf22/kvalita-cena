package cz.kvalitacena.ui.detail

import cz.kvalitacena.network.ConvertedPrice
import cz.kvalitacena.network.PriceAnnouncement
import cz.kvalitacena.network.RetailChain
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PriceAnnouncementLogicTest {

  private val today = LocalDate.of(2026, 12, 20)
  private val lidl = RetailChain(id = "c1", name = "Lidl", chainType = "CHAIN")

  private fun announcement(
    priceAmount: Double = 29.9,
    currency: String = "CZK",
    priceKind: String = "PROMO",
    quantityBasis: String = "PACKAGE",
    multibuyQty: Int? = null,
    multibuyTotal: Double? = null,
    regularPrice: Double? = null,
    unitPrice: Double? = 59.8,
    converted: ConvertedPrice? = null,
    validFrom: String = "2026-12-16",
    validTo: String = "2026-12-22",
  ) = PriceAnnouncement(
    id = "a1",
    chain = lidl,
    priceAmount = priceAmount,
    currency = currency,
    priceKind = priceKind,
    quantityBasis = quantityBasis,
    multibuyQty = multibuyQty,
    multibuyTotal = multibuyTotal,
    regularPrice = regularPrice,
    unitPrice = unitPrice,
    converted = converted,
    validFrom = validFrom,
    validTo = validTo,
  )

  @Test
  fun bezPrepoctuZustaneVseVMeneLetaku() {
    val display = announcementDisplay(announcement(regularPrice = 39.9), productUnitBase = "MASS", today = today)

    assertEquals("CZK", display.currency)
    assertEquals(29.9, display.price, 0.0)
    assertEquals(39.9, display.regularPrice!!, 0.0)
    assertEquals(59.8, display.unitPrice!!, 0.0)
    assertEquals(AnnouncementUnit.KG, display.unitPriceUnit)
    assertNull(display.multibuyQty)
    assertNull(display.priceUnit)
  }

  @Test
  fun prepocetJednotkoveCenyUrciKurzIProOstatniCastky() {
    // 59,80 Kč/kg → 2,392 € (kurz 25 Kč/€): cena i přeškrtnutá cena stejným kurzem.
    val converted = ConvertedPrice(amount = 2.392, currency = "EUR", rateDate = "2026-12-16")
    val display = announcementDisplay(
      announcement(regularPrice = 39.9, converted = converted),
      productUnitBase = "MASS",
      today = today,
    )

    assertEquals("EUR", display.currency)
    assertEquals(1.196, display.price, 1e-9)
    assertEquals(1.596, display.regularPrice!!, 1e-9)
    assertEquals(2.392, display.unitPrice!!, 0.0)
  }

  @Test
  fun prepocetBezJednotkoveCenyNechaMenuLetaku() {
    val converted = ConvertedPrice(amount = 1.0, currency = "EUR", rateDate = "2026-12-16")
    val display = announcementDisplay(
      announcement(unitPrice = null, converted = converted),
      productUnitBase = "COUNT",
      today = today,
    )

    assertEquals("CZK", display.currency)
    assertEquals(29.9, display.price, 0.0)
  }

  @Test
  fun multibuyUkazeSoucetZaKusyACenuZaKusUZboziBezGramaze() {
    // „3 za 45 Kč": server ukládá součet do priceAmount i multibuyTotal, gramáž × 3.
    val display = announcementDisplay(
      announcement(priceKind = "MULTIBUY", priceAmount = 45.0, multibuyQty = 3, multibuyTotal = 45.0, unitPrice = 15.0),
      productUnitBase = "COUNT",
      today = today,
    )

    assertEquals(3, display.multibuyQty)
    assertEquals(45.0, display.price, 0.0)
    assertEquals(AnnouncementUnit.PIECE, display.unitPriceUnit)
    assertEquals(15.0, display.unitPrice!!, 0.0)
  }

  @Test
  fun zboziBezGramazeJednotkovouCenuNeukazuje() {
    // net_content_base = 1 → jednotková cena by jen opakovala cenu za balení.
    val display = announcementDisplay(announcement(unitPrice = 29.9), productUnitBase = "COUNT", today = today)

    assertNull(display.unitPrice)
    assertNull(display.unitPriceUnit)
  }

  @Test
  fun vahoveZboziMaJednotkuUHlavniCenyANeopakujeJi() {
    val display = announcementDisplay(
      announcement(quantityBasis = "PER_KG", priceAmount = 149.9, unitPrice = 149.9),
      productUnitBase = "MASS",
      today = today,
    )

    assertEquals(AnnouncementUnit.KG, display.priceUnit)
    assertNull(display.unitPrice)
  }

  @Test
  fun objemDostaneLitr() {
    val display = announcementDisplay(announcement(), productUnitBase = "VOLUME", today = today)

    assertEquals(AnnouncementUnit.L, display.unitPriceUnit)
  }

  @Test
  fun budouciAkceJeOdlisenaOdBezici() {
    assertTrue(announcementDisplay(announcement(validFrom = "2026-12-21"), "MASS", today).upcoming)
    assertFalse(announcementDisplay(announcement(validFrom = "2026-12-20"), "MASS", today).upcoming)
    assertFalse(announcementDisplay(announcement(validFrom = "2026-12-16"), "MASS", today).upcoming)
  }

  @Test
  fun proslaAkceZmiziAleDnesKonciciZustane() {
    val ended = announcement(validTo = "2026-12-19")
    val endsToday = announcement(validTo = "2026-12-20")
    val unreadable = announcement(validTo = "neznámé")

    assertEquals(listOf(endsToday, unreadable), visibleAnnouncements(listOf(ended, endsToday, unreadable), today))
  }
}
