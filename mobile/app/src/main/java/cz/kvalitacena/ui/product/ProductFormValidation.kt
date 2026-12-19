package cz.kvalitacena.ui.product

import cz.kvalitacena.network.ExternalProductCandidate
import cz.kvalitacena.network.Product
import cz.kvalitacena.network.ProductName
import cz.kvalitacena.network.ProductNameInput
import cz.kvalitacena.network.UpdateProductInput

/**
 * Čistá logika mimo Compose/ViewModel, ať jde otestovat JUnitem (stejný vzor jako
 * StoreFormValidation/PriceChartGeometry). Protějšek webové
 * `features/product-form/product-form-validation.ts#pendingPhotoUploads`. Generický přes typ
 * odkazu na vybraný soubor ([android.net.Uri] ve ViewModelu, `String` v testu) — funkce jen
 * určuje pořadí a druh, o obsah se nezajímá.
 *
 * Zbytek souboru je protějšek editace existujícího zboží (`productFormDefaults`/
 * `netContentForUpdateSubmit`/`buildUpdateProductInput`). ViewModely/obrazovky na `mobile/`
 * se automatizovaně netestují (`mobile/CLAUDE.md`, "Konvence") — logika je proto co nejtenčí a co
 * nejblíž webovému protějšku, který otestovaný je.
 */
data class PendingPhotoUpload<T>(val value: T, val kind: String)

/**
 * Které vybrané fotky nahrát po založení zboží a v jakém pořadí — obě volitelné. Fotka zboží
 * jde první, ať dostane sortOrder 0 (hlavní fotka záznamu, backend MediaService.upload),
 * etiketa až po ní.
 */
fun <T> pendingPhotoUploads(itemPhoto: T?, labelPhoto: T?): List<PendingPhotoUpload<T>> {
  val uploads = mutableListOf<PendingPhotoUpload<T>>()
  itemPhoto?.let { uploads += PendingPhotoUpload(it, "ITEM") }
  labelPhoto?.let { uploads += PendingPhotoUpload(it, "LABEL") }
  return uploads
}

data class ProductFormDefaults(
  val name: String,
  /** Všechny známé názvy po jazycích (i ty z OFF) — zdroj pro diff, viz [changedNames]. */
  val names: Map<String, String>,
  val brandName: String,
  val categoryId: String?,
  val unitBase: String,
  val netContentValue: Double?,
  /** Jednotka, ve které je gramáž uložená — formulář ji přebírá, ať uživatel vidí „250 g" tak,
   *  jak je na obale, a ne přepočtené „0,25 kg". */
  val netContentUom: String?,
  val piecesInPack: Int?,
  val isVariableWeight: Boolean,
)

/**
 * Jednotky nabídnuté ve formuláři, v pořadí nabídky. `PCS` mezi nimi schválně NENÍ: kusová
 * gramáž se nikdy nezadávala (u COUNT se hodnota vždy zahodila, viz [visibleNetContent]) a
 * „balení bez gramáže" se vyjadřuje prázdnou volbou, ne jednotkou „ks". Menší jednotky (g/ml)
 * jdou první — většina obalů nese „60 g" nebo „330 ml" a uživatel má opisovat, ne přepočítávat.
 */
val NET_CONTENT_UOM_CHOICES: List<String> = listOf("G", "KG", "ML", "L")

/**
 * Základní jednotka odvozená z toho, co uživatel vybral v comboboxu jednotky — jediné místo,
 * kde unitBase vzniká. Formulář se na něj od 2026-09 neptá vlastní otázkou („Kus / Hmotnost /
 * Objem"): na „je rohlík kus, nebo hmotnost?" správná odpověď neexistuje a COUNT stejně
 * znamenalo přesně totéž co nevyplněná gramáž (net_content_base = 1, cena za balení).
 *
 * Mapa je inverzí `NetContentCalculator.validateUomMatchesUnitBase` na serveru — odvodit u „G"
 * cokoli jiného než MASS by skončilo chybou UOM_MISMATCH až při uložení.
 */
fun unitBaseForUom(uom: String?): String = when (uom) {
  "G", "KG" -> "MASS"
  "ML", "L" -> "VOLUME"
  else -> "COUNT"
}

data class VisibleNetContent(
  val unitBase: String,
  val netContentValue: Double?,
  val netContentUom: String,
  val isVariableWeight: Boolean,
)

/**
 * Gramáž/objem, základní jednotka a příznak váhového zboží očištěné o to, co formulář právě
 * neukazuje — jediná cesta, kterou tahle čtveřice smí odejít do serveru, a jediné místo, kde
 * unitBase vzniká.
 *
 * Pole se totiž skrývají (u váhového zboží celý blok, bez vybrané jednotky číslo), ale stav
 * ViewModelu si hodnotu drží dál. Bez tohohle by do serveru dorazilo číslo, které uživatel
 * zadal a pak jednotku vrátil na „—": 60 spárovaných s PCS uloží balení o 60 kusech, protože
 * NetContentCalculator u COUNT bere hodnotu rovnou jako počet — místo aby net_content_base
 * zůstalo 1.
 *
 * Pořadí větví je podstatné: váhové zboží se rozhoduje PRVNÍ, protože u něj server gramáž
 * ignoruje úplně (NetContentCalculator vrací 1 ještě před kontrolou jednotky) a za kg/l/kus se
 * cena označuje až při zápisu ceny (QuantityBasis). [storedUnitBase] je základní jednotka už
 * uloženého zboží — u váhového formulář jednotku neukazuje, takže bez ní by se objemové váhové
 * zboží (rozlévané víno) při každé úpravě tiše překlopilo na hmotnost.
 */
fun visibleNetContent(
  netContentValue: Double?,
  netContentUom: String?,
  isVariableWeight: Boolean,
  storedUnitBase: String? = null,
): VisibleNetContent {
  if (isVariableWeight) {
    val unitBase = if (storedUnitBase == "VOLUME") "VOLUME" else "MASS"
    // Jednotka je u váhového zboží jen formalita (server ji nepoužije), ale dvojice
    // hodnota+jednotka musí odejít celá — proto základní jednotka, ne g/ml.
    return VisibleNetContent(unitBase, null, if (unitBase == "VOLUME") "L" else "KG", true)
  }
  if (netContentUom == null) return VisibleNetContent("COUNT", null, "PCS", false)
  return VisibleNetContent(unitBaseForUom(netContentUom), netContentValue, netContentUom, false)
}

/** Gramáž/objem ze serveru do pole formuláře — beze změny čísla, jen s jednotkou vedle. Kusy
 *  do pole gramáže nepatří (formulář ho u COUNT vůbec neukazuje), proto u PCS nechá obojí null. */
private fun toFormNetContent(value: Double?, uom: String?): Pair<Double?, String?> =
  if (value == null || uom == null || uom == "PCS") null to null else value to uom

fun productFormDefaultsFrom(product: Product, lang: String): ProductFormDefaults {
  val names = namesByLang(product.names)
  return ProductFormDefaults(
    // Pole "Název" je vždy v jazyce appky (docs/lokalizace.md). Product.name sem nejde dosadit
    // naslepo — může to být fallback z jiného jazyka (viz Product.nameLang).
    name = names[lang].orEmpty(),
    names = names,
    brandName = product.brand?.name.orEmpty(),
    categoryId = product.category.id,
    unitBase = product.unitBase,
    netContentValue = toFormNetContent(product.netContentValue, product.netContentUom).first,
    netContentUom = toFormNetContent(product.netContentValue, product.netContentUom).second,
    piecesInPack = product.piecesInPack,
    isVariableWeight = product.isVariableWeight,
  )
}

/**
 * Názvy po jazycích na mapu jazyk→název. Položky bez jazyka se zahazují — u "hlavního" názvu
 * z OFF se jazyk poznat nedá (docs/lokalizace.md) a formulář by ho neměl kam zařadit.
 */
fun namesByLang(names: List<ProductName>): Map<String, String> =
  names.mapNotNull { entry -> entry.lang?.let { it to entry.name } }.toMap()

/**
 * Které z ostatních jazyků poslat serveru: jen ty, jejichž text se liší od zdrojové hodnoty.
 * U OFF kandidáta je to podmínka, ne optimalizace — poslat zpátky nezměněný název z OFF by
 * znamenalo zapsat cizí data do core.product_name, což ODbL share-alike zakazuje
 * (kořenový CLAUDE.md, past OFF kandidáta).
 */
fun changedNames(
  current: Map<String, String>,
  source: Map<String, String>,
  excludeLang: String,
): List<ProductNameInput> = current.entries
  .filter { (lang, name) -> lang != excludeLang && name.isNotBlank() && name.trim() != source[lang] }
  .map { (lang, name) -> ProductNameInput(lang = lang, name = name.trim()) }

/** Primární název k odeslání: [name] `null` = nechat název z Open Food Facts. */
data class PrimaryName(val name: String?, val nameLang: String)

/**
 * Pořadí cizích jazyků pro upozornění, tlačítko „Převzít" i volbu primárního názvu: jazyk
 * zvolené země první (kdo má appku česky a nakupuje na Slovensku, má v ruce slovenský obal),
 * pak ostatní v pořadí nabídky.
 */
fun foreignLangOrder(allLangs: List<String>, appLang: String, countryLang: String?): List<String> =
  (listOfNotNull(countryLang) + allLangs).distinct().filter { it != appLang }

/** První vyplněný název v jiném jazyce než jazyk appky — zdroj tlačítka „Převzít název". */
fun firstForeignName(otherNames: Map<String, String>, langOrder: List<String>): Pair<String, String>? =
  langOrder.firstNotNullOfOrNull { lang -> otherNames[lang]?.trim()?.takeIf { it.isNotEmpty() }?.let { lang to it } }

/**
 * Jaký primární název založení zboží pošle. Název v jazyce appky je nepovinný, pokud má zboží
 * název v jakémkoli jiném jazyce — appka česky + slovenské zboží nemá nutit opisovat český
 * název (docs/lokalizace.md, „Název zboží po jazycích"):
 * - vyplněný název v jazyce appky má vždy přednost,
 * - jinak, zná-li zboží OFF pod jakýmkoli názvem, `name = null` — server nechá název z OFF
 *   (OffProductCatalogService.create) a jazyk appky zůstane dírou, kterou doplní komunita,
 * - jinak se primárním stane první jiný jazyk, který uživatel SÁM vyplnil nebo změnil oproti
 *   [source] (nezměněný název z OFF by přes createProduct skončil v core.product — ODbL);
 *   volající ho pak vyřadí z `names`
 *   (`changedNames(excludeLang = nameLang)`), duplicita s nameLang je na serveru chyba,
 * - nic → `null`, formulář nejde odeslat.
 * Cizí text se tím NEpřesouvá do pole „Název" — odchází se svým skutečným jazykem.
 * Pole „Název" s nezměněným převzatým názvem z OFF ([isUnchangedCopy]) se bere jako prázdné:
 * „Převzít název" bez úpravy by jinak uložilo OFF hodnotu jako vlastní název, a ještě s jazykem
 * appky (slovenština jako čeština).
 */
fun resolvePrimaryName(
  appLang: String,
  name: String,
  otherNames: Map<String, String>,
  langOrder: List<String>,
  offHasAnyName: Boolean,
  source: Map<String, String> = emptyMap(),
): PrimaryName? {
  val trimmed = name.trim()
  if (trimmed.isNotEmpty() && !isUnchangedCopy(trimmed, source)) return PrimaryName(trimmed, appLang)
  if (offHasAnyName) return PrimaryName(null, appLang)
  val ownNames = otherNames.filter { (lang, value) -> value.trim() != source[lang] }
  return firstForeignName(ownNames, langOrder)?.let { (lang, foreign) -> PrimaryName(foreign, lang) }
}

/**
 * Je text v poli „Název" beze změny převzatý cizí název ze [source] (název z OFF přes „Převzít
 * název")? Takový není vlastní název uživatele (ODbL). Zrcadlo webového `isUnchangedCopy`.
 */
fun isUnchangedCopy(name: String, source: Map<String, String>): Boolean {
  val trimmed = name.trim()
  return trimmed.isNotEmpty() && source.values.any { it.trim() == trimmed }
}

/**
 * Co ukázat pod polem „Název" — odvozené ze STEJNÉ podmínky jako validace (`hasEnoughName`),
 * aby formulář nikdy netvrdil „nepovinné" a zároveň nešel uložit. Zrcadlo webového `nameHint`.
 */
sealed interface NameHint {
  /** Pole je prázdné a zboží má název [name] v jazyce [lang] — zdroj i pro „Převzít název".
   *  [optional] = formulář jde uložit i bez názvu v jazyce appky; jinak je potřeba ho vyplnit
   *  (úprava zboží, které ho už mělo, smazaný kód OFF kandidáta). */
  data class Foreign(val lang: String, val name: String, val optional: Boolean) : NameHint

  /** V poli je nezměněný převzatý název z OFF a uložit ho nejde (createProduct). */
  data object CopiedUnchanged : NameHint
}

fun nameHint(
  name: String,
  otherNames: Map<String, String>,
  langOrder: List<String>,
  hasEnoughName: Boolean,
  source: Map<String, String>,
): NameHint? =
  if (name.isBlank()) {
    firstForeignName(otherNames, langOrder)?.let { (lang, foreign) -> NameHint.Foreign(lang, foreign, hasEnoughName) }
  } else if (!hasEnoughName && isUnchangedCopy(name, source)) {
    NameHint.CopiedUnchanged
  } else {
    null
  }

/**
 * Názvy v dalších jazycích, které přežijí příchod (dalšího) OFF kandidáta: jen to, co uživatel
 * SÁM vyplnil nebo změnil oproti předchozímu zdroji [previousSource]. Nezměněný název
 * předchozího kandidáta (sken A, smazání kódu, sken B) by jinak proti novému zdroji vypadal
 * jako ručně zadaný a resolvePrimaryName/changedNames by ho uložily k zboží B (ODbL).
 */
fun userOwnNames(otherNames: Map<String, String>, previousSource: Map<String, String>): Map<String, String> =
  otherNames.filter { (lang, value) -> value.isNotBlank() && value.trim() != previousSource[lang]?.trim() }

/**
 * Pole „Název" po příchodu (dalšího) OFF kandidáta. Název z OFF v jazyce appky přepíše
 * předvyplněnou zkratku z účtenky („Nakl. okurky 680g…"), ne ale to, co uživatel sám napsal.
 * Nezměněný název PŘEDCHOZÍHO kandidáta ([previousOffNames] — jeho název v jazyce appky
 * i převzatý cizí) ale vlastní není: sken A, smazání kódu, sken B bez názvu v jazyce appky by
 * ho jinak nechal v poli a uložil jako vlastní název zboží B (ODbL). Takový se nahradí názvem
 * B, nebo vyprázdní. Zrcadlo webového `nameAfterOffCandidate`.
 */
fun nameAfterOffCandidate(
  name: String,
  nameTouched: Boolean,
  previousOffNames: Collection<String>,
  offName: String?,
): String {
  val trimmed = name.trim()
  val leftover = trimmed.isNotEmpty() && previousOffNames.any { it.trim() == trimmed }
  val userOwn = nameTouched && trimmed.isNotEmpty() && !leftover
  return when {
    !offName.isNullOrEmpty() && !userOwn -> offName
    leftover -> ""
    else -> name
  }
}

/** Zná OFF kandidát zboží pod nějakým názvem (i „hlavním" bez jazyka)? Zrcadlí podmínku
 *  `offHasName` v OffProductCatalogService.create. */
fun offHasAnyName(candidate: ExternalProductCandidate?): Boolean =
  candidate != null && (!candidate.name.isNullOrBlank() || candidate.names.any { it.name.isNotBlank() })

/**
 * Názvy z OFF kandidáta pro předvyplnění. Pole "Název" dostane hodnotu, JEN když ji OFF má
 * v jazyce appky — jinak zůstane prázdné a cizojazyčná varianta se ukáže v sekci ostatních
 * jazyků. Předvyplnit ho německým textem by znamenalo uložit němčinu jako český název, tedy
 * přesně to, co se touhle změnou opravuje.
 */
fun offNamesFrom(candidate: ExternalProductCandidate): Map<String, String> =
  namesByLang(candidate.names)

/**
 * Gramáž/objem pro UpdateProductInput — MUSÍ se posílat vždy jako dvojice, i když se změnil jen
 * unitBase/isVariableWeight (CatalogEditService.updateProduct přepočítává netContentBase
 * v jediném bloku podmíněném tím, že aspoň jedno z trojice netContentValue/netContentUom/
 * isVariableWeight přišlo nenulové — samotný unitBase by netContentBase pro novou jednotku
 * nedopočítal). Přepnutí samotné jednotky je taky změna: stejné číslo v kg znamená 1000× víc
 * než v g. Shoda s prefillem (nebo nic nezadáno) → obojí null; jinak obojí z formuláře.
 */
private fun netContentForUpdateSubmit(
  visible: VisibleNetContent,
  defaults: ProductFormDefaults,
): Pair<Double?, String?> {
  val changed = visible.unitBase != defaults.unitBase ||
    visible.isVariableWeight != defaults.isVariableWeight ||
    visible.netContentUom != (defaults.netContentUom ?: "PCS") ||
    (visible.netContentValue == null) != (defaults.netContentValue == null) ||
    (visible.netContentValue != null && defaults.netContentValue != null &&
      kotlin.math.abs(visible.netContentValue - defaults.netContentValue) >= 1e-9)
  if (!changed) return null to null
  // Jednotka musí dorazit i u váhového zboží (hodnota je tam null) — server podle ní ověřuje
  // shodu se základní jednotkou a bez ní by netContentBase nepřepočítal.
  return visible.netContentValue to visible.netContentUom
}

/**
 * Patch nad core.product_user_edit z aktuálního stavu formuláře proti prefillu — zrcadlo
 * `buildUpdateProductInput` na webu. Pole beze změny se posílají jako null, vyprázdnění pošle
 * clear*.
 */
fun buildUpdateProductInput(
  name: String,
  nameLang: String,
  names: List<ProductNameInput>,
  brandName: String,
  categoryId: String,
  netContent: VisibleNetContent,
  piecesInPack: Int?,
  defaults: ProductFormDefaults,
): UpdateProductInput {
  val trimmedName = name.trim()
  val trimmedBrand = brandName.trim()
  val (submitValue, submitUom) = netContentForUpdateSubmit(netContent, defaults)
  return UpdateProductInput(
    name = if (trimmedName == defaults.name) null else trimmedName,
    nameLang = nameLang,
    names = names,
    brandName = if (trimmedBrand.isEmpty() || trimmedBrand == defaults.brandName) null else trimmedBrand,
    clearBrand = trimmedBrand.isEmpty() && defaults.brandName.isNotEmpty(),
    categoryId = if (categoryId == defaults.categoryId) null else categoryId,
    unitBase = if (netContent.unitBase == defaults.unitBase) null else netContent.unitBase,
    netContentValue = submitValue,
    netContentUom = submitUom,
    // Vyprázdnění gramáže se netContentValue = null vyjádřit nedá (v patchi to znamená
    // "nezměněno") — server by sáhl po staré hodnotě a u kusového zboží ji spočítal jako počet.
    clearNetContent = netContent.netContentValue == null && defaults.netContentValue != null,
    piecesInPack = if (piecesInPack == defaults.piecesInPack) null else piecesInPack,
    clearPiecesInPack = piecesInPack == null && defaults.piecesInPack != null,
    isVariableWeight =
      if (netContent.isVariableWeight == defaults.isVariableWeight) null else netContent.isVariableWeight,
  )
}

/** Číslo gramáže do textového pole bez zbytečných nul („500", ne „500.0"). */
fun formatNetContentInput(value: Double): String =
  java.math.BigDecimal.valueOf(value).stripTrailingZeros().toPlainString()

