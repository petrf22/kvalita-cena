package cz.kvalitacena.ui.common

import android.content.Context
import android.telephony.TelephonyManager
import java.util.Locale

/**
 * Země mobilní sítě, ke které je telefon právě přihlášený — v roamingu ta, kde uživatel JE, ne
 * země SIM karty. Nepotřebuje žádné oprávnění ani polohu.
 *
 * Je to jen nápověda pro výchozí volby v telefonu: čte se při použití, nikam se neukládá,
 * neloguje a na server se neposílá (docs/soukromi.md). Tablet bez SIM nebo režim letadlo dají
 * `null` a u hranic může telefon chytit sousední síť — proto ji uživatel vždy může přebít.
 */
class NetworkCountry(context: Context) {

  private val telephony = context.applicationContext.getSystemService(TelephonyManager::class.java)

  /** Zařízení bez mobilního rádia (tablet jen s Wi-Fi) smí místo prázdné hodnoty vyhodit výjimku. */
  fun current(): String? = try {
    normalizeNetworkCountry(telephony?.networkCountryIso)
  } catch (e: UnsupportedOperationException) {
    null
  }
}

/** Android vrací kód malými písmeny a bez sítě prázdný řetězec; země mimo číselník appky je `null`. */
fun normalizeNetworkCountry(iso: String?): String? =
  iso?.trim()?.uppercase(Locale.ROOT)?.takeIf { it in KNOWN_COUNTRIES }

/**
 * Výchozí země NOVÉHO obchodu; uživatel ji ve formuláři může změnit. Účtenka (DIČ), jinak
 * Nastavení. Země sítě sem nepatří: formulář podle téhle hodnoty hned hledá řetězec a adresu na
 * serveru, a ten zemi sítě bez potvrzení dostat nesmí ([newStoreCountrySuggestion]).
 */
fun newStoreCountry(settings: String, receiptCountry: String? = null): String =
  receiptCountry?.takeIf { it in KNOWN_COUNTRIES } ?: settings

/**
 * Země sítě, kterou formulář nového obchodu jen NABÍDNE, nebo `null`. Stát z účtenky má
 * přednost. Účtenka bez státu, ale s vytištěnou měnou, síť s jinou měnou vyřadí — běžně se
 * zpracovává až doma a obchod by napořád dostal cizí měnu.
 */
fun newStoreCountrySuggestion(
  network: String?,
  settings: String,
  receiptCountry: String? = null,
  receiptCurrency: String? = null,
): String? = network?.takeIf {
  it != settings && receiptCountry !in KNOWN_COUNTRIES &&
    (receiptCurrency == null || currencyForCountry(it) == receiptCurrency)
}

/** Země k nabídnutí přepnutí, nebo `null`. [dismissed] je země, kterou uživatel odmítl. */
fun countryToOffer(network: String?, selected: String, dismissed: String?): String? =
  network?.takeIf { it != selected && it != dismissed }
