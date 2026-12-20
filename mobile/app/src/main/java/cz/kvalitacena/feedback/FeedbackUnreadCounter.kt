package cz.kvalitacena.feedback

import cz.kvalitacena.auth.AuthRepository
import cz.kvalitacena.network.GraphQlClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

/**
 * Počet nepřečtených odpovědí správce (`feedbackUnreadCount`) pro odznak u položky „Zpětná
 * vazba" v Nastavení a na záložce Nastavení ve spodní liště. Obnovuje ho `MainActivity` při
 * startu, návratu do popředí a změně přihlášení; obrazovky zpětné vazby po načtení seznamu
 * ([set]) a po otevření vlákna ([refresh]).
 *
 * Stav přihlášení se čte z [AuthRepository.isLoggedIn] (uložený refresh token), nikdy
 * z přítomnosti access tokenu — ten po startu procesu chybí, dokud nedoběhne obnova.
 */
class FeedbackUnreadCounter(
  private val graphQlClient: GraphQlClient,
  private val authRepository: AuthRepository,
) {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
  private var running: Job? = null

  private val _count = MutableStateFlow(0)
  val count: StateFlow<Int> = _count

  /**
   * Načte počet znovu. Anonym má vždy 0 bez requestu; výpadek sítě nechá poslední známou
   * hodnotu (odznak bez signálu nemá zmizet). Rozběhnuté načtení se zahodí: mohlo začít před
   * otevřením vlákna a vrátilo by počet, ve kterém jsou jeho odpovědi ještě nepřečtené.
   */
  fun refresh() {
    running?.cancel()
    running = scope.launch {
      authRepository.sessionKnown.first { it }
      if (!authRepository.isLoggedIn.value) {
        _count.value = 0
        return@launch
      }
      runCatching { graphQlClient.feedbackUnreadCount() }.onSuccess { _count.value = it }
    }
  }

  /** Celkový počet, který obrazovka dostala s jinou odpovědí (`myFeedbackThreads.unreadCount`). */
  fun set(value: Int) {
    _count.value = value.coerceAtLeast(0)
  }
}
