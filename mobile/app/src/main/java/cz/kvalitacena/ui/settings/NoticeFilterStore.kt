package cz.kvalitacena.ui.settings

import android.content.Context
import android.content.SharedPreferences
import androidx.core.content.edit
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import cz.kvalitacena.ui.notices.decodeChoices
import cz.kvalitacena.ui.notices.encodeChoices

private const val PREFS_NAME = "kvalita_a_cena_settings"
private const val KEY_COUNTRIES = "notice_countries"
private const val KEY_CATEGORIES = "notice_categories"

/**
 * Nastavení seznamu upozornění — „Země zdroje" a „Kategorie" (ui/notices/NoticeListScreen.kt).
 * Žije jen v telefonu a na server jde jen jako argument dotazu (`productNotices`,
 * `myNoticeMatches`), nikdy se tam neukládá — stejně jako ostatní volby v Nastavení
 * (docs/lokalizace.md, „Volba jazyka je na klientovi"). Stejný vzor jako [SearchFilterStore]:
 * obyčejné SharedPreferences, appka nemá DataStore/Room.
 *
 * [countriesOverride] null = uživatel nic neměnil a platí výchozí podle země appky
 * (`defaultNoticeCountries`), prázdná množina = všechny země. [categories] prázdná = všechny.
 */
class NoticeFilterStore(context: Context) {

  private val prefs: SharedPreferences =
    context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  var countriesOverride: Set<String>? by mutableStateOf(decodeChoices(prefs.getString(KEY_COUNTRIES, null)))
    private set

  var categories: Set<String> by mutableStateOf(decodeChoices(prefs.getString(KEY_CATEGORIES, null)).orEmpty())
    private set

  fun selectCountries(value: Set<String>?) {
    countriesOverride = value
    prefs.edit { if (value == null) remove(KEY_COUNTRIES) else putString(KEY_COUNTRIES, encodeChoices(value)) }
  }

  fun selectCategories(value: Set<String>) {
    categories = value
    prefs.edit { if (value.isEmpty()) remove(KEY_CATEGORIES) else putString(KEY_CATEGORIES, encodeChoices(value)) }
  }
}
