package cz.kvalitacena.ui.notices

import cz.kvalitacena.network.Category
import cz.kvalitacena.ui.common.isOtherLanguage
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class NoticeFilterLogicTest {

  @Test
  fun defaultCountriesFollowAppCountryAndIncludeEu() {
    assertEquals(listOf("CZ", "EU"), effectiveNoticeCountries(null, "CZ"))
    assertEquals(listOf("EU", "SK"), effectiveNoticeCountries(null, "SK"))
  }

  @Test
  fun emptyOverrideMeansAllCountries() {
    assertTrue(effectiveNoticeCountries(emptySet(), "CZ").isEmpty())
  }

  @Test
  fun selectionEqualToDefaultIsStoredAsUnchanged() {
    assertNull(countriesOverrideFor(setOf("EU", "CZ"), "CZ"))
    assertEquals(setOf("CZ"), countriesOverrideFor(setOf("CZ"), "CZ"))
    assertEquals(emptySet<String>(), countriesOverrideFor(emptySet(), "CZ"))
  }

  @Test
  fun toggleAddsAndRemoves() {
    assertEquals(setOf("CZ", "DE"), toggleChoice(setOf("CZ"), "DE"))
    assertEquals(emptySet<String>(), toggleChoice(setOf("CZ"), "CZ"))
  }

  @Test
  fun countryOptionsPinAppCountryAndEuAndKeepUnknownSelection() {
    assertEquals(
      listOf("SK", "EU", "CZ", "DE", "NL"),
      noticeCountryOptions("SK", known = listOf("CZ", "SK", "DE"), selected = setOf("NL", "EU")),
    )
  }

  @Test
  fun rootCategoriesAreTopLevelInTreeOrder() {
    val categories = listOf(
      Category(id = "1", name = "Nápoje", slug = "napoje", path = "napoje", sortOrder = 20),
      Category(id = "2", name = "Potraviny", slug = "potraviny", path = "potraviny", sortOrder = 10),
      Category(id = "3", name = "Máslo", slug = "maslo", path = "potraviny/maslo", sortOrder = 10),
    )
    assertEquals(listOf("potraviny", "napoje"), rootCategories(categories, Locale.forLanguageTag("cs")).map { it.slug })
  }

  @Test
  fun unknownCategorySlugsAreDroppedButOtherStays() {
    val roots = listOf(Category(id = "1", name = "Potraviny", slug = "potraviny", path = "potraviny"))
    assertEquals(
      setOf("potraviny", NOTICE_CATEGORY_OTHER),
      knownCategoryChoices(setOf("potraviny", "drogerie-stara", NOTICE_CATEGORY_OTHER), roots),
    )
  }

  @Test
  fun choicesRoundTripAndDistinguishUnsetFromEmpty() {
    assertNull(decodeChoices(null))
    assertEquals(emptySet<String>(), decodeChoices(""))
    assertEquals("CZ,EU", encodeChoices(setOf("EU", "CZ")))
    assertEquals(setOf("CZ", "EU"), decodeChoices(encodeChoices(setOf("EU", "CZ"))))
  }

  @Test
  fun otherLanguageComparesOnlyLanguageAndIgnoresUnknown() {
    assertTrue(isOtherLanguage("de", "cs"))
    assertFalse(isOtherLanguage("cs", "cs"))
    assertFalse(isOtherLanguage("CS-cz", "cs"))
    assertTrue(isOtherLanguage("pt-BR", "en"))
    assertFalse(isOtherLanguage(null, "cs"))
    assertFalse(isOtherLanguage(" ", "cs"))
  }
}
