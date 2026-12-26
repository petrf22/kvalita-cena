package cz.kvalitacena.ui.common

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class NetworkCountryTest {

  @Test
  fun kodSiteSePrevedeNaCiselnikAppky() {
    assertEquals("SK", normalizeNetworkCountry("sk"))
    assertNull(normalizeNetworkCountry(""))
    assertNull(normalizeNetworkCountry(null))
    assertNull(normalizeNetworkCountry("us"))
  }

  @Test
  fun novyObchodBezUctenkyBereSitPakNastaveni() {
    assertEquals("SK", newStoreCountry(network = "SK", settings = "CZ"))
    assertEquals("CZ", newStoreCountry(network = null, settings = "CZ"))
  }

  @Test
  fun zemeZUctenkyMaPrednostPredSiti() {
    assertEquals("SK", newStoreCountry(network = "CZ", settings = "CZ", receiptCountry = "SK", receiptCurrency = "EUR"))
  }

  @Test
  fun menaUctenkyVyradiSitSJinouMenou() {
    assertEquals("SK", newStoreCountry(network = "CZ", settings = "SK", receiptCurrency = "EUR"))
    assertEquals("SK", newStoreCountry(network = "SK", settings = "CZ", receiptCurrency = "EUR"))
    assertEquals("CZ", newStoreCountry(network = "PL", settings = "CZ", receiptCurrency = "EUR"))
  }

  @Test
  fun nabidkaPrepnutiJenProJinouNeodmitnutouZemi() {
    assertEquals("SK", countryToOffer(network = "SK", selected = "CZ", dismissed = null))
    assertEquals("SK", countryToOffer(network = "SK", selected = "CZ", dismissed = "PL"))
    assertNull(countryToOffer(network = "SK", selected = "CZ", dismissed = "SK"))
    assertNull(countryToOffer(network = "CZ", selected = "CZ", dismissed = null))
    assertNull(countryToOffer(network = null, selected = "CZ", dismissed = null))
  }
}
