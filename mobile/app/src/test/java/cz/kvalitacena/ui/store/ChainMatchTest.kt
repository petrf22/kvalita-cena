package cz.kvalitacena.ui.store

import cz.kvalitacena.network.RetailChain
import cz.kvalitacena.ui.common.chainLabel
import cz.kvalitacena.ui.settings.supportedLangTag
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ChainMatchTest {
  private val netto = RetailChain("1", "Netto", "CHAIN", "DE")
  private val nettoMd = RetailChain("2", "Netto Marken-Discount", "CHAIN", "DE", listOf("Netto"))

  @Test
  fun ambiguousNameIsLeftToUser() {
    assertNull(unambiguousChain("Netto", listOf(netto, nettoMd)))
    assertEquals(nettoMd, unambiguousChain("netto marken-discount", listOf(nettoMd)))
    assertEquals(netto, unambiguousChain("NETTO", listOf(netto)))
  }

  @Test
  fun foreignChainShowsCountry() {
    assertEquals("Netto (DE)", chainLabel(netto, "CZ"))
    assertEquals("Netto", chainLabel(netto, "DE"))
  }

  @Test
  fun unsupportedSystemLanguageFallsBackToCzech() {
    assertEquals("cs", supportedLangTag("hu"))
    assertEquals("sk", supportedLangTag("sk"))
  }
}
