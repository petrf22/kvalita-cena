package cz.kvalitacena.ui.notices

import cz.kvalitacena.network.Category
import cz.kvalitacena.ui.common.NOTICE_COUNTRY_EU
import cz.kvalitacena.ui.common.buildCategoryTreeOrder
import java.util.Locale

/**
 * Nastavení seznamu upozornění „Země zdroje" a „Kategorie" (ui/settings/NoticeFilterStore.kt)
 * — logika bez Androidu. Obě volby žijí jen v telefonu a posílají se jako argumenty
 * `productNotices`; prázdný seznam znamená bez filtru (všechny země / všechny kategorie).
 * Testy v `NoticeFilterLogicTest`.
 */

/** „Ostatní" — nálezy bez kategorie (`categories: ["OTHER"]` na serveru). */
const val NOTICE_CATEGORY_OTHER = "OTHER"

/** Výchozí země zdroje: země z nastavení appky a celoevropské zdroje. */
fun defaultNoticeCountries(appCountry: String): Set<String> = linkedSetOf(appCountry, NOTICE_COUNTRY_EU)

/**
 * Země, které jdou na server. [override] null = uživatel výběr neměnil, platí výchozí podle země
 * appky (a mění se s ní); prázdná množina = všechny země. Seřazené, ať stejný výběr dává
 * stejný dotaz.
 */
fun effectiveNoticeCountries(override: Set<String>?, appCountry: String): List<String> =
  (override ?: defaultNoticeCountries(appCountry)).sorted()

/**
 * Co uložit po úpravě výběru: shoda s výchozím se uloží jako „nezměněno" (null), ať výběr
 * dál sleduje zemi appky — kdo si přepne zemi v Nastavení, nechce si totéž přepínat i tady.
 */
fun countriesOverrideFor(selected: Set<String>, appCountry: String): Set<String>? =
  if (selected == defaultNoticeCountries(appCountry)) null else selected

/** Přepne jednu volbu ve výběru, kde prázdná množina znamená „vše". */
fun toggleChoice(current: Set<String>, value: String): Set<String> =
  if (value in current) current - value else current + value

/**
 * Nabídka zemí: země appky, EU, pak ostatní země z číselníku appky a cokoli, co má uživatel
 * vybrané, i když to číselník už nezná (ať jde výběr zrušit). Pořadí za prvními dvěma řeší UI
 * podle lokalizovaného názvu.
 */
fun noticeCountryOptions(appCountry: String, known: Collection<String>, selected: Collection<String>): List<String> =
  (listOf(appCountry, NOTICE_COUNTRY_EU) + known + selected).distinct()

/** Kořenové kategorie (filtr bere jen je) v pořadí stromu jako jinde v appce. */
fun rootCategories(categories: List<Category>, locale: Locale = Locale.getDefault()): List<Category> =
  buildCategoryTreeOrder(categories, locale).filter { it.depth == 0 }.map { it.category }

/**
 * Zahodí uložené slugy, které aktuální číselník nezná (kategorie přejmenovaná mezi vydáními) —
 * server by na ně nenašel nic a seznam by zůstal tiše prázdný. „Ostatní" platí vždy.
 */
fun knownCategoryChoices(selected: Set<String>, roots: List<Category>): Set<String> {
  val known = roots.mapTo(mutableSetOf()) { it.slug } + NOTICE_CATEGORY_OTHER
  return selected.filterTo(mutableSetOf()) { it in known }
}

/**
 * Uložení výběru do SharedPreferences: kódy zemí ani slugy čárku neobsahují. Prázdný řetězec
 * je prázdná množina („vše"), chybějící klíč (null) „nezměněno".
 */
fun encodeChoices(choices: Set<String>): String = choices.sorted().joinToString(",")

fun decodeChoices(raw: String?): Set<String>? =
  raw?.split(',')?.map { it.trim() }?.filter { it.isNotEmpty() }?.toSet()
