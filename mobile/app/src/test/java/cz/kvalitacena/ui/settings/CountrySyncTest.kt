package cz.kvalitacena.ui.settings

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Země patří k účtu — kdy se převezme, kdy odešle a co se stane bez sítě. */
class CountrySyncTest {
  private var loggedIn = true
  private var local = "CZ"
  private var account: String? = null
  private var pending = false
  private var offline = false
  private var gate: CompletableDeferred<Unit>? = null
  private var saveGate: CompletableDeferred<Unit>? = null
  private val sent = mutableListOf<String>()

  private val sync = CountrySync(
    scope = CoroutineScope(Dispatchers.Unconfined),
    isLoggedIn = { loggedIn },
    localCountry = { local },
    applyCountry = { local = it },
    isPending = { pending },
    setPending = { pending = it },
    loadCountry = {
      val value = account
      gate?.await()
      if (offline) error("offline")
      CountrySync.AccountCountry(value)
    },
    saveCountry = {
      sent += it
      saveGate?.await()
      if (offline) error("offline") else account = it
    },
  )

  @Test
  fun adoptsCountryChosenOnAnotherDevice() {
    account = "SK"
    sync.sync()
    assertEquals("SK", local)
  }

  @Test
  fun fillsAccountWithoutCountry() {
    sync.sync()
    assertEquals("CZ", account)
    assertFalse(pending)
  }

  @Test
  fun offlineChoiceIsSentLaterAndNotOverwritten() {
    account = "SK"
    offline = true
    local = "PL"
    sync.onSelected()
    assertTrue(pending)
    offline = false
    sync.sync()
    assertEquals("PL", local)
    assertEquals("PL", account)
    assertFalse(pending)
  }

  @Test
  fun choiceMadeWhileLoadingWins() {
    account = "SK"
    val slow = CompletableDeferred<Unit>()
    gate = slow
    sync.sync()
    local = "PL"
    sync.onSelected()
    slow.complete(Unit)
    assertEquals("PL", local)
    assertEquals("PL", account)
  }

  @Test
  fun lastChoiceIsWrittenLastAndOneAtATime() {
    val slow = CompletableDeferred<Unit>()
    saveGate = slow
    local = "PL"
    sync.onSelected()
    local = "SK"
    sync.onSelected()
    assertEquals(listOf("PL"), sent)
    slow.complete(Unit)
    assertEquals(listOf("PL", "SK"), sent)
    assertEquals("SK", account)
    assertFalse(pending)
  }

  @Test
  fun logoutForgetsUnsentChoiceAndAnonymousNeverTouchesAccount() {
    account = "SK"
    pending = true
    loggedIn = false
    sync.sync()
    assertFalse(pending)
    sync.onSelected()
    assertEquals("SK", account)
    assertEquals("CZ", local)
  }
}
