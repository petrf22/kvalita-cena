package cz.kvalitacena.ui.product

import cz.kvalitacena.network.ExternalProductCandidate
import cz.kvalitacena.network.ProductName
import cz.kvalitacena.network.ProductNameInput
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ProductFormValidationTest {

  @Test
  fun emptyWhenNeitherPhotoWasPicked() {
    assertTrue(pendingPhotoUploads<String>(null, null).isEmpty())
  }

  @Test
  fun sendsOnlyItemPhotoWhenLabelWasNotPicked() {
    assertEquals(listOf(PendingPhotoUpload("item-uri", "ITEM")), pendingPhotoUploads("item-uri", null))
  }

  @Test
  fun sendsOnlyLabelPhotoWhenItemWasNotPicked() {
    assertEquals(listOf(PendingPhotoUpload("label-uri", "LABEL")), pendingPhotoUploads(null, "label-uri"))
  }

  @Test
  fun putsItemPhotoFirstSoItBecomesTheMainPhoto() {
    assertEquals(
      listOf(PendingPhotoUpload("item-uri", "ITEM"), PendingPhotoUpload("label-uri", "LABEL")),
      pendingPhotoUploads("item-uri", "label-uri"),
    )
  }

  /**
   * Inverze `NetContentCalculator.validateUomMatchesUnitBase` — jiné odvození by skončilo
   * chybou UOM_MISMATCH až při uložení. „Jednotka nevyplněná" je jediný způsob, jak říct „cena
   * platí za balení"; dřív to byla volba „Kus", která se ptala na nezodpověditelné (rohlík:
   * kus, nebo hmotnost?).
   */
  @Test
  fun derivesTheUnitBaseTheServerAcceptsForTheChosenUnit() {
    assertEquals("MASS", unitBaseForUom("G"))
    assertEquals("MASS", unitBaseForUom("KG"))
    assertEquals("VOLUME", unitBaseForUom("ML"))
    assertEquals("VOLUME", unitBaseForUom("L"))
    assertEquals("COUNT", unitBaseForUom(null))
  }

  /** Past: pole gramáže je bez vybrané jednotky skryté, ale stav si drží, co uživatel zadal
   *  předtím. 60 s PCS uloží balení o 60 kusech, net_content_base má zůstat 1. */
  @Test
  fun dropsQuantityLeftOverFromBeforeTheUnitWasCleared() {
    assertEquals(
      VisibleNetContent("COUNT", null, "PCS", false),
      visibleNetContent(60.0, null, isVariableWeight = false),
    )
  }

  @Test
  fun dropsQuantityForVariableWeightGoodsAndSendsTheBaseUnit() {
    assertEquals(
      VisibleNetContent("MASS", null, "KG", true),
      visibleNetContent(60.0, "G", isVariableWeight = true),
    )
  }

  /** Formulář u váhového zboží jednotku neukazuje, takže rozlévané víno se nesmí při každé
   *  úpravě tiše překlopit z objemu na hmotnost. */
  @Test
  fun keepsAStoredVolumeBaseForVariableWeightGoods() {
    assertEquals(
      VisibleNetContent("VOLUME", null, "L", true),
      visibleNetContent(null, null, isVariableWeight = true, storedUnitBase = "VOLUME"),
    )
  }

  /**
   * Past, kvůli které clearNetContent vzniklo: netContentValue = null v patchi znamená
   * "nezměněno", takže server sáhne po staré gramáži a u kusového zboží ji spočítá jako počet
   * (250 g → 250 ks). Vyprázdnění se proto musí říct vlastním příznakem.
   */
  @Test
  fun asksServerToClearQuantityOnlyWhenTheFormNoLongerHasOne() {
    val defaults = ProductFormDefaults(
      name = "Rama Klasik", names = mapOf("cs" to "Rama Klasik"), brandName = "Rama",
      categoryId = "4", unitBase = "MASS", netContentValue = 250.0, netContentUom = "G",
      piecesInPack = null, isVariableWeight = false,
    )
    fun clearFor(value: Double?, uom: String?, defs: ProductFormDefaults) =
      buildUpdateProductInput(
        name = defs.name, nameLang = "cs", names = emptyList(), brandName = defs.brandName,
        categoryId = "4",
        netContent = visibleNetContent(value, uom, isVariableWeight = false),
        piecesInPack = null, defaults = defs,
      ).clearNetContent

    assertTrue(clearFor(null, null, defaults))
    assertFalse(clearFor(300.0, "G", defaults))
    assertFalse(clearFor(null, null, defaults.copy(
      unitBase = "COUNT", netContentValue = null, netContentUom = null,
    )))
  }

  @Test
  fun derivesTheUnitBaseAndPassesAVisibleQuantityThrough() {
    assertEquals(
      VisibleNetContent("MASS", 60.0, "G", false),
      visibleNetContent(60.0, "G", isVariableWeight = false),
    )
    assertEquals(
      VisibleNetContent("VOLUME", 500.0, "ML", false),
      visibleNetContent(500.0, "ML", isVariableWeight = false),
    )
  }

  // --- Název v jazyce appky je nepovinný, když existuje jinde (docs/lokalizace.md) ---

  private val langs = foreignLangOrder(listOf("cs", "sk", "en", "pl", "de"), appLang = "cs", countryLang = "sk")

  @Test
  fun countryLanguageGoesFirstAndAppLanguageIsLeftOut() {
    assertEquals(listOf("sk", "en", "pl", "de"), foreignLangOrder(listOf("cs", "en", "pl", "de", "sk"), "cs", "sk"))
  }

  @Test
  fun filledAppLanguageNameWins() {
    assertEquals(
      PrimaryName("Tatranské mléko", "cs"),
      resolvePrimaryName("cs", " Tatranské mléko ", mapOf("sk" to "Tatranské mlieko"), langs, offHasAnyName = true),
    )
  }

  /** Tatranské mlieko: OFF zná jen slovenský název — český se nevyžaduje, název dodá OFF. */
  @Test
  fun offNameInAnotherLanguageMakesAppLanguageNameOptional() {
    assertEquals(
      PrimaryName(null, "cs"),
      resolvePrimaryName("cs", "", mapOf("sk" to "Tatranské mlieko"), langs, offHasAnyName = true),
    )
  }

  @Test
  fun withoutOffTheFirstFilledForeignNameBecomesPrimary() {
    assertEquals(
      PrimaryName("Mlieko", "sk"),
      resolvePrimaryName("cs", "  ", mapOf("en" to "Milk", "sk" to "Mlieko"), langs, offHasAnyName = false),
    )
  }

  /** Kód smazaný po skenu → createProduct; nezměněný název z OFF nesmí do core.product (ODbL). */
  @Test
  fun unchangedOffNameNeverBecomesOwnPrimaryName() {
    val off = mapOf("sk" to "Tatranské mlieko")
    assertNull(resolvePrimaryName("cs", "", off, langs, offHasAnyName = false, source = off))
    assertEquals(
      PrimaryName("Tatranské mlieko plnotučné", "sk"),
      resolvePrimaryName("cs", "", mapOf("sk" to "Tatranské mlieko plnotučné"), langs, false, source = off),
    )
  }

  @Test
  fun noNameAnywhereCannotBeSubmitted() {
    assertNull(resolvePrimaryName("cs", "", mapOf("sk" to " "), langs, offHasAnyName = false))
  }

  @Test
  fun primaryForeignNameIsNotSentTwice() {
    val primary = resolvePrimaryName("cs", "", mapOf("sk" to "Mlieko", "en" to "Milk"), langs, false)!!
    assertEquals(
      listOf(ProductNameInput(lang = "en", name = "Milk")),
      changedNames(mapOf("sk" to "Mlieko", "en" to "Milk"), emptyMap(), primary.nameLang),
    )
  }

  @Test
  fun offHasAnyNameCountsAlsoTheNameWithoutLanguage() {
    assertFalse(offHasAnyName(null))
    assertFalse(offHasAnyName(ExternalProductCandidate(code = "1")))
    assertTrue(offHasAnyName(ExternalProductCandidate(code = "1", name = "Mlieko")))
    assertTrue(offHasAnyName(ExternalProductCandidate(code = "1", names = listOf(ProductName("sk", "Mlieko")))))
  }

  @Test
  fun copiedForeignNameFollowsTheSameOrder() {
    assertEquals("sk" to "Mlieko", firstForeignName(mapOf("en" to "Milk", "sk" to " Mlieko "), langs))
  }
  /** „Převzít název" bez úpravy nesmí uložit název z OFF jako vlastní (ODbL, sk jako cs). */
  @Test
  fun unchangedCopiedOffNameIsNotOwn() {
    val off = mapOf("sk" to "Tatranské mlieko")
    assertNull(resolvePrimaryName("cs", "Tatranské mlieko", off, langs, offHasAnyName = false, source = off))
    assertEquals(
      PrimaryName(null, "cs"),
      resolvePrimaryName("cs", "Tatranské mlieko", off, langs, offHasAnyName = true, source = off),
    )
    assertEquals(
      PrimaryName("Tatranské mléko", "cs"),
      resolvePrimaryName("cs", "Tatranské mléko", off, langs, offHasAnyName = false, source = off),
    )
    assertTrue(isUnchangedCopy(" Tatranské mlieko ", off))
    assertFalse(isUnchangedCopy("", off))
  }

  /** Upozornění nesmí slibovat nepovinnost, když formulář nejde uložit. */
  @Test
  fun nameHintFollowsValidation() {
    val off = mapOf("sk" to "Tatranské mlieko")
    assertEquals(NameHint.Foreign("sk", "Tatranské mlieko", optional = true), nameHint("", off, langs, true, off))
    assertEquals(NameHint.Foreign("sk", "Tatranské mlieko", optional = false), nameHint("", off, langs, false, off))
    assertEquals(NameHint.CopiedUnchanged, nameHint("Tatranské mlieko", off, langs, false, off))
    assertNull(nameHint("Tatranské mlieko", off, langs, true, off))
    assertNull(nameHint("", emptyMap(), langs, false, emptyMap()))
  }

  /** Sken A (sk název), smazání kódu, sken B bez názvu: název A nesmí vypadat jako ručně zadaný. */
  @Test
  fun rescanDropsUnchangedNamesOfPreviousCandidate() {
    val sourceA = mapOf("sk" to "Tatranské mlieko")
    assertEquals(emptyMap<String, String>(), userOwnNames(sourceA, sourceA))
    assertEquals(
      mapOf("sk" to "Tatranské mlieko plnotučné", "en" to "Milk"),
      userOwnNames(mapOf("sk" to "Tatranské mlieko plnotučné", "en" to "Milk", "de" to " "), sourceA),
    )
  }
  /** Opakovaný sken: nezměněný název předchozího kandidáta nesmí zůstat jako vlastní název B. */
  @Test
  fun rescanReplacesOrClearsUnchangedNameOfPreviousCandidate() {
    assertEquals("Okurky", nameAfterOffCandidate("Nakl. okurky 680g", false, emptyList(), "Okurky"))
    assertEquals("Moje okurky", nameAfterOffCandidate("Moje okurky", true, emptyList(), "Okurky"))
    assertEquals("Nakl. okurky 680g", nameAfterOffCandidate("Nakl. okurky 680g", false, emptyList(), null))
    assertEquals("", nameAfterOffCandidate("Mléko A", false, listOf("Mléko A"), null))
    assertEquals("Mléko B", nameAfterOffCandidate("Mlieko A", true, listOf("Mlieko A"), "Mléko B"))
    assertEquals("Mléko A upravené", nameAfterOffCandidate("Mléko A upravené", true, listOf("Mlieko A"), "Mléko B"))
  }
}
