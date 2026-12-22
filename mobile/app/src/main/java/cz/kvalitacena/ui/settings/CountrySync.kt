package cz.kvalitacena.ui.settings

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch

/**
 * Země patří k účtu: přihlášenému platí poslední volba z kteréhokoli zařízení
 * (docs/lokalizace.md, "Country selector v UI"). [sync] volá `MainActivity` při startu, návratu
 * do popředí, přihlášení a obnovení sítě. Volba zapsaná bez sítě se nejdřív odešle a do té doby
 * ji hodnota ze serveru nepřepíše. Protějšek webového `services/country-service.ts`.
 *
 * Závislosti jsou funkce, ne `GraphQlClient`/`CountryStore`, ať jde logika testovat bez Androidu.
 */
class CountrySync(
  private val scope: CoroutineScope,
  private val isLoggedIn: () -> Boolean,
  private val localCountry: () -> String,
  private val applyCountry: (String) -> Unit,
  /** Volba, kterou se ještě nepodařilo odeslat. */
  private val isPending: () -> Boolean,
  private val setPending: (Boolean) -> Unit,
  /** `Viewer.country`; výjimka = nepodařilo se načíst. */
  private val loadCountry: suspend () -> AccountCountry?,
  private val saveCountry: suspend (String) -> Unit,
  /** Uloží zemi jen účtu, který žádnou nemá, a vrátí tu, která v něm opravdu je. */
  private val initializeCountry: suspend (String) -> String?,
) {
  /** Obal kvůli rozlišení „účet zemi nemá" ([country] je null) od „server účet nevrátil" (null). */
  data class AccountCountry(val country: String?)

  private var running: Job? = null

  /**
   * Zápis na cestě se neruší: zrušený požadavek může na serveru doběhnout i po novějším a vrátit
   * starou zemi.
   */
  private var pushing = false
  /** Uživatel během zápisu vybral znovu — jeho volba se pošle hned po něm. */
  private var newerChoice = false
  /** Během zápisu přišel jen podnět k synchronizaci (popředí, síť) — po něm se účet načte. */
  private var syncAfterPush = false

  fun sync() {
    if (!isLoggedIn()) {
      // Neodeslaná volba odhlášeného účtu nesmí přepsat zemi toho, kdo se přihlásí po něm.
      setPending(false)
      if (!pushing) running?.cancel()
      return
    }
    if (pushing) {
      syncAfterPush = true
      return
    }
    // Rozběhnuté načtení se zahodí: přineslo by hodnotu z doby před poslední volbou.
    running?.cancel()
    running = scope.launch {
      runCatching {
        if (isPending()) {
          push()
          return@runCatching
        }
        val loaded = loadCountry() ?: return@runCatching
        // Výchozí země není volba uživatele: nejde do neodeslaných a skutečnou volbu nepřepíše.
        val country = loaded.country ?: initializeCountry(localCountry()) ?: return@runCatching
        if (isLoggedIn()) applyCountry(country)
      }
    }
  }

  /** Uživatel právě vybral zemi (už je v zařízení uložená) — pošle ji k účtu. */
  fun onSelected() {
    if (!isLoggedIn()) return
    setPending(true)
    if (pushing) newerChoice = true else sync()
  }

  private suspend fun push() {
    pushing = true
    try {
      saveCountry(localCountry())
      if (!newerChoice) setPending(false)
    } finally {
      pushing = false
      val again = newerChoice || syncAfterPush
      newerChoice = false
      syncAfterPush = false
      if (again) sync()
    }
  }
}
