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
) {
  /** Obal kvůli rozlišení „účet zemi nemá" ([country] je null) od „server účet nevrátil" (null). */
  data class AccountCountry(val country: String?)

  private var running: Job? = null

  /**
   * Zápis na cestě se neruší: zrušený požadavek může na serveru doběhnout i po novějším a vrátit
   * starou zemi. Volba udělaná během zápisu se pošle hned po něm ([again]).
   */
  private var pushing = false
  private var again = false

  fun sync() {
    if (!isLoggedIn()) {
      // Neodeslaná volba odhlášeného účtu nesmí přepsat zemi toho, kdo se přihlásí po něm.
      setPending(false)
      if (!pushing) running?.cancel()
      return
    }
    if (pushing) {
      again = true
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
        if (!isLoggedIn()) return@runCatching
        if (loaded.country != null) applyCountry(loaded.country) else push()
      }
    }
  }

  /** Uživatel právě vybral zemi (už je v zařízení uložená) — pošle ji k účtu. */
  fun onSelected() {
    if (!isLoggedIn()) return
    setPending(true)
    sync()
  }

  private suspend fun push() {
    setPending(true)
    pushing = true
    try {
      saveCountry(localCountry())
      if (!again) setPending(false)
    } finally {
      pushing = false
      if (again) {
        again = false
        sync()
      }
    }
  }
}
