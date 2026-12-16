package cz.kvalitacena.ui.common

import cz.kvalitacena.network.NoticeBadge
import cz.kvalitacena.network.ProductNotice
import cz.kvalitacena.network.ProductNoticeLink
import cz.kvalitacena.network.ReceiptLine
import java.net.URI

/**
 * Upozornění ke zboží (docs/upozorneni.md, „Druhy a sentiment") — logika bez Compose, kterou
 * sdílí detail zboží, výsledek skenu, účtenka i seznam upozornění. Vzhled je
 * v `ProductNoticeViews.kt`.
 */

/** Hodnoty `enum NoticeKind` v pořadí filtru seznamu — negativní napřed, jako řadí server. */
val NOTICE_KINDS = listOf("RECALL", "AUTHORITY_FINDING", "TEST_NEGATIVE", "TEST_POSITIVE", "AWARD")

/** Kód celoevropského zdroje (`ProductNotice.country`, např. Safety Gate) — není to země. */
const val NOTICE_COUNTRY_EU = "EU"

/** Hodnoty `enum NoticeSentiment`. */
const val NOTICE_NEGATIVE = "NEGATIVE"
const val NOTICE_POSITIVE = "POSITIVE"

/**
 * Sentiment je určený druhem (`NoticeKind.sentiment()` na serveru) — klient ho potřebuje jen
 * k tomu, aby filtr druhu nenabízel druhy, které zvolený sentiment vyloučí. Neznámý druh se
 * bere jako negativní: nabídnout ho mezi varováními je bezpečnější než mezi oceněními.
 */
fun sentimentOfKind(kind: String): String =
  if (kind == "TEST_POSITIVE" || kind == "AWARD") NOTICE_POSITIVE else NOTICE_NEGATIVE

/** Druhy, které dává smysl nabídnout k [sentiment] (null = všechny). */
fun kindsForSentiment(sentiment: String?): List<String> =
  if (sentiment == null) NOTICE_KINDS else NOTICE_KINDS.filter { sentimentOfKind(it) == sentiment }

/**
 * Jak výrazně upozornění kreslit: [ALERT] = stažení z prodeje (HIGH, „nejíst, vrátit"),
 * [CAUTION] = ostatní negativní, [POSITIVE] = test nebo ocenění. Neznámý sentiment se kreslí
 * jako [CAUTION] — vydávat neznámou věc za pochvalu by bylo horší než za opatrnost.
 */
enum class NoticeTone { ALERT, CAUTION, POSITIVE }

fun noticeTone(sentiment: String, severity: String): NoticeTone = when {
  sentiment == NOTICE_POSITIVE -> NoticeTone.POSITIVE
  severity == "HIGH" -> NoticeTone.ALERT
  else -> NoticeTone.CAUTION
}

val ProductNotice.tone: NoticeTone get() = noticeTone(sentiment, severity)

val NoticeBadge.tone: NoticeTone get() = noticeTone(sentiment, severity)

/** Nižší = závažnější; stejné pořadí jako `Product.notices` ze serveru (HIGH, negativní, ostatní). */
private val NoticeTone.rank: Int
  get() = when (this) {
    NoticeTone.ALERT -> 0
    NoticeTone.CAUTION -> 1
    NoticeTone.POSITIVE -> 2
  }

/**
 * Nejzávažnější upozornění seznamu — pro ikonku u řádku účtenky, kde server `noticeBadge`
 * k nákupu nepočítá (`ReceiptLine.notices` je už filtrované podle data a řetězce účtenky).
 * Mezi stejně závažnými vyhrává první, tedy nejnovější podle pořadí ze serveru.
 */
fun mostSevere(notices: List<ProductNotice>): ProductNotice? = notices.minByOrNull { it.tone.rank }

/** Vazby upozornění na konkrétní zboží — šarže a řetězec se na detailu ukazují jen pro ně. */
fun ProductNotice.linksFor(productId: String): List<ProductNoticeLink> =
  links.filter { it.product?.id == productId }

/**
 * Souhrn upozornění na účtence: kolik řádků nějaké má, jak výrazně souhrn kreslit a které
 * řádky mají stažení z prodeje (ty se v souhrnu vypíšou jmenovitě).
 */
data class ReceiptNoticeSummary(
  val lineCount: Int,
  val tone: NoticeTone,
  val alertLines: List<ReceiptLine>,
)

fun receiptNoticeSummary(lines: List<ReceiptLine>): ReceiptNoticeSummary? {
  val withNotices = lines.filter { it.notices.isNotEmpty() }
  val worst = mostSevere(withNotices.flatMap { it.notices }) ?: return null
  return ReceiptNoticeSummary(
    lineCount = withNotices.size,
    tone = worst.tone,
    alertLines = withNotices.filter { line -> line.notices.any { it.tone == NoticeTone.ALERT } },
  )
}

/**
 * Odkaz na zdroj jde otevřít jen jako http(s) — text zadává moderátor a appka ho předává
 * systému jako `ACTION_VIEW`; jiné schéma (intent:, file:) by otevřelo něco jiného než web.
 */
fun isOpenableSourceUrl(url: String): Boolean =
  url.startsWith("https://", ignoreCase = true) || url.startsWith("http://", ignoreCase = true)

/**
 * Je text v jiném jazyce, než má appka? [lang] je BCP 47 tag ze serveru (`cs`, `de`, `pt-BR`),
 * [appLang] jazyk appky (`cs`). Porovnává se jen jazyk, ne region; neznámý jazyk (null/prázdný)
 * se nepovažuje za jiný — appka nesmí tvrdit něco, co neví.
 */
fun isOtherLanguage(lang: String?, appLang: String): Boolean {
  val base = lang?.trim()?.substringBefore('-')?.substringBefore('_')?.lowercase()
  if (base.isNullOrEmpty()) return false
  return base != appLang.lowercase()
}

/** Popisek zdroje: název od moderátora, jinak doména z URL (bez `www.`), jinak URL sama. */
fun noticeSourceLabel(notice: ProductNotice): String {
  notice.sourceName?.trim()?.takeIf { it.isNotEmpty() }?.let { return it }
  val host = runCatching { URI(notice.sourceUrl.trim()).host }.getOrNull()
  return host?.removePrefix("www.")?.takeIf { it.isNotEmpty() } ?: notice.sourceUrl
}
