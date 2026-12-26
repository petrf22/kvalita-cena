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

  fun current(): String? = normalizeNetworkCountry(telephony?.networkCountryIso)
}

/** Android vrací kód malými písmeny a bez sítě prázdný řetězec; země mimo číselník appky je `null`. */
fun normalizeNetworkCountry(iso: String?): String? =
  iso?.trim()?.uppercase(Locale.ROOT)?.takeIf { it in KNOWN_COUNTRIES }

/**
 * Výchozí země NOVÉHO obchodu; uživatel ji ve formuláři může změnit. Pořadí: účtenka (DIČ) → síť
 * → Nastavení. Účtenka bez státu, ale s vytištěnou měnou, vezme síť i Nastavení jen tehdy, když
 * jejich měna sedí — účtenka ze Slovenska se běžně zpracovává doma v české síti a obchod by
 * napořád dostal koruny. Když nesedí nic, zůstane volba z Nastavení.
 */
fun newStoreCountry(network: String?, settings: String, receiptCountry: String? = null, receiptCurrency: String? = null): String {
  receiptCountry?.takeIf { it in KNOWN_COUNTRIES }?.let { return it }
  val candidates = listOfNotNull(network, settings)
  if (receiptCurrency == null) return candidates.first()
  return candidates.firstOrNull { currencyForCountry(it) == receiptCurrency } ?: settings
}

/** Země k nabídnutí přepnutí, nebo `null`. [dismissed] je země, kterou uživatel odmítl. */
fun countryToOffer(network: String?, selected: String, dismissed: String?): String? =
  network?.takeIf { it != selected && it != dismissed }
