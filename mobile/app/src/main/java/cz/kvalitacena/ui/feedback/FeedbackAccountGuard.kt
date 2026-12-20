package cz.kvalitacena.ui.feedback

import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * Hlídá, komu patří soukromá data zpětné vazby držená ve ViewModelu. ViewModel přežívá
 * v zásobníku navigace i přihlašovací obrazovku: po zániku session a přihlášení jiného účtu
 * by jinak dál ukazoval konverzaci předchozího účtu (server cizí vlákno nevydá, ale stará data
 * by zůstala). [onAccountGone] se zavolá při odhlášení a před načtením, které běží pro jiný
 * účet než minulé.
 *
 * [currentUserUid] čte Keystore (`AuthRepository.currentUserUid`), proto běží mimo hlavní vlákno.
 */
class FeedbackAccountGuard(
  scope: CoroutineScope,
  isLoggedIn: StateFlow<Boolean>,
  private val currentUserUid: () -> String?,
  private val onAccountGone: () -> Unit,
) {
  private var loadedFor: String? = null

  init {
    scope.launch {
      isLoggedIn.collect { loggedIn ->
        if (!loggedIn) {
          loadedFor = null
          onAccountGone()
        }
      }
    }
  }

  /** Volat na začátku každého načtení; jiný účet než minule = nejdřív zahodit stará data. */
  suspend fun beforeLoad() {
    val uid = withContext(Dispatchers.IO) { currentUserUid() }
    if (loadedFor != null && uid != loadedFor) onAccountGone()
    loadedFor = uid
  }
}
