package cz.kvalitacena.ui.receipt

import cz.kvalitacena.network.Receipt
import cz.kvalitacena.network.ReceiptConversion
import cz.kvalitacena.network.ReceiptLineCounts
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ReceiptMoneyTest {

  private val czech = Locale.forLanguageTag("cs-CZ")

  /** Formátovač odděluje částku a měnu nedělitelnou mezerou. */
  private fun plain(money: ReceiptMoney, amount: Double) = money.format(amount).replace(Regex("""[\u00A0\u202F]"""), " ")

  private fun receipt(printed: String? = null, store: String? = null, country: String? = null) = Receipt(
    id = "1", processingStatus = "PROCESSED", reviewStatus = "PENDING", createdAt = "2026-12-15T10:00:00Z",
    currency = "EUR", printedCurrency = printed, storeCurrency = store, storeCountryRaw = country,
    lineCounts = ReceiptLineCounts(total = 0, unmatched = 0, suggested = 0, matched = 0, ignored = 0),
  )

  @Test
  fun puvodniMenaAPrepocetVZavorce() {
    val money = ReceiptMoney("EUR", ReceiptConversion("CZK", 24.3, "2026-12-11"), czech)
    assertEquals("13,89 € (337,53 Kč)", plain(money, 13.89))
  }

  @Test
  fun bezKurzuJenPuvodniCastka() {
    assertEquals("13,89 €", plain(ReceiptMoney("EUR", null, czech), 13.89))
  }

  @Test
  fun neznamaMenaNejsouKoruny() {
    assertEquals("13,89", plain(ReceiptMoney(null, null, czech), 13.89))
  }

  @Test
  fun rozporMenyJenUVytistene() {
    assertTrue(receipt(printed = "EUR", store = "CZK").hasCurrencyMismatch)
    assertFalse(receipt(printed = "EUR", store = "EUR").hasCurrencyMismatch)
    assertFalse(receipt(printed = null, store = "CZK").hasCurrencyMismatch)
    assertFalse(receipt(printed = "EUR", store = null).hasCurrencyMismatch)
  }

  @Test
  fun odhadJenBezJedinehoVoditka() {
    assertTrue(receipt().isCurrencyAssumed)
    assertFalse(receipt(printed = "EUR").isCurrencyAssumed)
    assertFalse(receipt(country = "SK").isCurrencyAssumed)
  }
}
