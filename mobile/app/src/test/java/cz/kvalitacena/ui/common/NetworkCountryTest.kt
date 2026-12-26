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
  fun zemeNovehoObchoduJeZUctenkyJinakZNastaveni() {
    assertEquals("CZ", newStoreCountry(settings = "CZ"))
    assertEquals("SK", newStoreCountry(settings = "CZ", receiptCountry = "SK"))
    assertEquals("CZ", newStoreCountry(settings = "CZ", receiptCountry = "PT"))
  }

  @Test
  fun zemeSiteSeJenNabidne() {
    assertEquals("SK", newStoreCountrySuggestion(network = "SK", settings = "CZ"))
    assertNull(newStoreCountrySuggestion(network = "CZ", settings = "CZ"))
    assertNull(newStoreCountrySuggestion(network = null, settings = "CZ"))
  }

  @Test
  fun uctenkaVyradiSitKteraJiOdporuje() {
    assertNull(newStoreCountrySuggestion(network = "PL", settings = "CZ", receiptCountry = "SK", receiptCurrency = "EUR"))
    assertEquals("SK", newStoreCountrySuggestion(network = "SK", settings = "CZ", receiptCurrency = "EUR"))
    assertNull(newStoreCountrySuggestion(network = "PL", settings = "CZ", receiptCurrency = "EUR"))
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
