package cz.kvalitacena.ui.receipt

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalConfiguration
import cz.kvalitacena.network.Receipt
import cz.kvalitacena.network.ReceiptConversion
import java.text.NumberFormat
import java.util.Currency
import java.util.Locale

/**
 * Částky účtenky v PŮVODNÍ měně a v závorce přepočet kurzem ke dni nákupu: „13,89 € (337,53 Kč)".
 * Bez kurzu jen původní částka. Bez známé měny číslo bez měny — na rozdíl od
 * `rememberMoneyFormatter` se tu za koruny nevydává. Web: `FormatService.receiptMoney`.
 */
class ReceiptMoney(private val currency: String?, private val conversion: ReceiptConversion?, private val locale: Locale) {

  fun format(amount: Double): String {
    if (currency == null) {
      return NumberFormat.getNumberInstance(locale).apply {
        minimumFractionDigits = 2
        maximumFractionDigits = 2
      }.format(amount)
    }
    val original = formatter(currency).format(amount)
    return if (conversion == null) original
    else "$original (${formatter(conversion.currency).format(amount * conversion.rate)})"
  }

  private fun formatter(code: String): NumberFormat =
    NumberFormat.getCurrencyInstance(locale).apply { currency = Currency.getInstance(code) }
}

@Composable
fun rememberReceiptMoney(receipt: Receipt?): ReceiptMoney {
  val locale = LocalConfiguration.current.locales[0]
  return remember(locale, receipt?.currency, receipt?.conversion) {
    ReceiptMoney(receipt?.currency, receipt?.conversion, locale)
  }
}

/** Měna na papíře nesedí s potvrzeným obchodem — server by zveřejnění odmítl (RECEIPT_CURRENCY_MISMATCH). */
val Receipt.hasCurrencyMismatch: Boolean
  get() = printedCurrency != null && storeCurrency != null && printedCurrency != storeCurrency

/** Měnu neprozradil tisk, stát obchodu ani vybraný obchod — je to jen předpoklad. */
val Receipt.isCurrencyAssumed: Boolean
  get() = currency != null && printedCurrency == null && storeCountryRaw == null && store == null
