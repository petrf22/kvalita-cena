package cz.kvalitacena.ui.product

import android.content.Context
import android.net.Uri
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cz.kvalitacena.AppContainer
import cz.kvalitacena.network.Category
import cz.kvalitacena.network.CreateProductFromOffInput
import cz.kvalitacena.network.CreateProductInput
import cz.kvalitacena.network.ExternalProductCandidate
import cz.kvalitacena.network.ReceiptLineProductDefaults
import cz.kvalitacena.network.GraphQlClient
import cz.kvalitacena.network.Product
import cz.kvalitacena.network.ProductSummary
import cz.kvalitacena.network.Store
import cz.kvalitacena.network.toSummary
import cz.kvalitacena.ui.common.UiText
import cz.kvalitacena.ui.common.categoryBreadcrumb
import cz.kvalitacena.ui.common.normalizeCode
import cz.kvalitacena.ui.common.storeLabel
import cz.kvalitacena.ui.common.toUiText
import cz.kvalitacena.ui.settings.AppLang
import cz.kvalitacena.ui.settings.CountryStore
import cz.kvalitacena.ui.settings.LastStoreStore
import java.util.Locale
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private const val SUGGESTIONS_DEBOUNCE_MS = 300L
private const val STORE_SEARCH_DEBOUNCE_MS = 300L

/**
 * Založení zboží — s naskenovaným EANem i bez něj. Bezkódové zboží (žádný kód na obalu, jen
 * "pečivo za 45 Kč" na účtence, nebo podniková prodejna zemědělského družstva bez EANu)
 * vznikne jako druhová položka (docs/reputace.md, "Zboží bez čárového kódu") — server ji
 * založí jako DRAFT/isGeneric a confidence zastropuje na MEDIUM, appka tu nic z toho neřeší.
 *
 * `barcode` z konstruktoru je naskenovaný/zadaný kód, který uživatel nenašel (viz
 * PriceEntryScreen "Založit zboží"), nebo EAN z řádku účtenky (ReceiptDetailScreen, jen
 * globální GTIN — `isGlobalGtin`) — předvyplní pole kódu, ale jde ho smazat pro bezkódový
 * zápis. Formulář se na kód zeptá `productLookupByCode`: OFF kandidát formulář předvyplní,
 * zboží, které kód v katalogu už má, nabídne k použití ([existingByCode]).
 *
 * Se zadaným [editingProductId] přejde do režimu editace existujícího zboží (patch nad
 * core.product_user_edit, `updateProduct`) — používá ji ProductDetailScreen. V editaci appka
 * nenabízí návrhy podobných položek (zboží už existuje) ani upload fotek (galerie je na
 * detailu), čárový kód je jen ke čtení. Webový protějšek: frontend features/product-form.
 */
class ProductFormViewModel(
  private val graphQlClient: GraphQlClient,
  barcode: String?,
  private val countryStore: CountryStore,
  /** Země mobilní sítě (NetworkCountry), `null` = neznámá. */
  networkCountry: () -> String?,
  private val lastStoreStore: LastStoreStore,
  private val editingProductId: String? = null,
  // Předvyplnění z řádku účtenky (ReceiptDetailScreen „Založit nové zboží") — název z textu
  // účtenky a obchod z její hlavičky místo naposledy použitého obchodu.
  initialName: String? = null,
  private val initialStoreId: String? = null,
  // Řádek účtenky, ze kterého se zboží zakládá — předvyplnění kategorie a gramáže z řádku,
  // z podobného zboží v katalogu, nebo z návrhu modelu (receiptLineProductDefaults).
  receiptLineId: String? = null,
) : ViewModel() {

  val isEditing: Boolean get() = editingProductId != null

  var loadingExisting by mutableStateOf(editingProductId != null)
    private set

  var name by mutableStateOf(initialName.orEmpty())

  /**
   * Pole "Název" je VŽDY v jazyce appky (docs/lokalizace.md) — cizojazyčný název z OFF se do
   * něj nikdy nedosazuje. Ostatní jazyky mají vlastní, sbalenou sekci; [sourceNames] drží, jak
   * vypadaly na začátku, aby se serveru posílalo jen to, co uživatel opravdu změnil (u hodnot
   * z OFF je to podmínka ODbL, ne úspora — viz `changedNames`).
   *
   * Jazyk se bere z `values/`, ne z nastavení serveru: `values/` je čeština a Android sám
   * vybere podle jazyka telefonu (kořenový CLAUDE.md), takže je to týž jazyk, jaký jde
   * v `Accept-Language` (AcceptLanguageInterceptor).
   */
  val nameLang: String = AppLang.entries.firstOrNull { it.tag == Locale.getDefault().language }?.tag
    ?: AppLang.CS.tag

  /** Kde uživatel právě je — zjistí se jednou, ať se nabídka jazyků pod rukama nemění. */
  private val currentCountry: String? = networkCountry()

  /**
   * Jazyk ZEMĚ, kde uživatel právě je (mobilní síť), jinak zvolené v Nastavení, když se liší od jazyka appky — jediný další jazyk, který formulář
   * nabízí sám. Kdo má appku česky a nakupuje na Slovensku, opisuje z obalu slovenský název;
   * angličtina/polština/němčina jsou v takové chvíli šum a schovají se za „Další jazyky".
   * Zdroj je `CountryInfo.defaultLocale` ze serveru (app.i18n.country-locale) přes
   * [CountryStore], ne vlastní kopie mapy — dokud ji appka nestáhla, je null.
   */
  val countryLang: String?
    get() = listOfNotNull(countryStore.localeOf(currentCountry), countryStore.countryLocale)
      .firstOrNull { it != nameLang && AppLang.entries.any { lang -> lang.tag == it } }

  /** Zbylé jazyky za druhým rozkliknutím — jazyk appky ani jazyk země mezi nimi znovu nejsou. */
  val moreLangs: List<String>
    get() = AppLang.entries.map { it.tag }.filter { it != nameLang && it != countryLang }

  /** Cizí jazyky v pořadí „jazyk země, pak zbytek" ([foreignLangOrder]). */
  private val foreignLangs: List<String>
    get() = foreignLangOrder(AppLang.entries.map { it.tag }, nameLang, countryLang)
  var otherNames by mutableStateOf<Map<String, String>>(emptyMap())
    private set
  var otherNamesExpanded by mutableStateOf(false)
    private set
  var moreLangsExpanded by mutableStateOf(false)
    private set
  private var sourceNames: Map<String, String> = emptyMap()

  /** Upozornění pod polem „Název" — ze stejné podmínky jako validace ([nameHint]). */
  val nameHint: NameHint?
    get() = nameHint(name, otherNames, foreignLangs, hasEnoughName, sourceNames)

  /**
   * Tlačítko „Převzít název": zkopíruje cizojazyčný název do pole „Název", kde ho uživatel jen
   * upraví (podobné názvy cs/sk se nemusí psát celé). Je to výslovná volba uživatele, ne
   * prefill — pole „Název" se cizím textem nikdy nevyplňuje samo (.claude/rules/formular-zbozi.md).
   */
  fun copyForeignName() {
    val (_, foreign) = firstForeignName(otherNames, foreignLangs) ?: return
    onNameChange(foreign)
  }

  /** OFF kandidát, přes kterého se bude ukládat — jen dokud kód pořád sedí (viz [submit]). */
  private val offCandidateForSubmit: ExternalProductCandidate?
    get() = offCandidate?.takeIf { offDefaults != null && sameCode(code, it.code) }

  /** Primární název pro založení; null = chybí název ve všech jazycích ([resolvePrimaryName]). */
  private val primaryName: PrimaryName?
    get() = resolvePrimaryName(nameLang, name, otherNames, foreignLangs, offHasAnyName(offCandidateForSubmit), sourceNames)

  /** Má formulář dost názvu na uložení? U úpravy smí zůstat pole prázdné jen tam, kde zboží
   *  název v jazyce appky dosud nemělo — vyprázdnění existujícího název nesmaže. Úprava bez
   *  načteného zboží ([loadExisting] selhal) nejde uložit vůbec: nebylo by s čím porovnat
   *  a updateExisting by bez snímku skončil dřív, než saving zase shodí. */
  private val hasEnoughName: Boolean
    get() = if (isEditing) {
      editDefaults?.let { defaults -> name.isNotBlank() || defaults.name.isEmpty() } ?: false
    } else {
      primaryName != null
    }
  var suggestions by mutableStateOf<List<ProductSummary>>(emptyList())
    private set
  var suggestionsLoading by mutableStateOf(false)
    private set

  /** Seznam ukazuje celou nabídku obchodu, ne výsledky hledání — jiný nadpis nad stejným seznamem. */
  var browsingStoreOffer by mutableStateOf(false)
    private set
  private var suggestionsJob: Job? = null

  var storeQuery by mutableStateOf("")
    private set
  var storeSuggestions by mutableStateOf<List<Store>>(emptyList())
    private set
  var storeSearching by mutableStateOf(false)
    private set
  var selectedStore by mutableStateOf<Store?>(null)
    private set
  private var storeSearchJob: Job? = null

  var categories by mutableStateOf<List<Category>>(emptyList())
    private set
  var selectedCategoryId by mutableStateOf<String?>(null)
    private set

  /** Text v hledacím poli kategorie — prázdný ukáže celý strom, jinak plochý filtr podle jména
   *  (ui/common/CategoryTree.kt, zrcadlo frontend shared/category-tree.ts). Po výběru appka
   *  sem dosadí breadcrumb vybrané kategorie, stejný vzor jako PriceEntryViewModel.storeQuery.
   *  Samotnou nabídku (`CategoryChoice`) skládá `ProductFormScreen` z `categoryChoicesFor` —
   *  potřebuje `LocalConfiguration.current.locales[0]` pro řazení sourozenců, což ViewModel
   *  mimo Compose kontext nemá (stejný důvod jako RelativeDate.kt/Money.kt). */
  var categoryQuery by mutableStateOf("")
    private set

  fun onCategoryQueryChange(query: String) {
    categoryQuery = query
  }

  fun onCategorySelected(category: Category) {
    selectedCategoryId = category.id
    categoryQuery = categoryBreadcrumb(category, categories)
  }

  /**
   * Hodnoty, které uživatel zadal sám — pozdě dorazivší OFF kandidát ani předvyplnění z řádku
   * účtenky je už nepřepíšou. Gramáž, jednotka a přepínač váhového zboží jsou jedna dvojice,
   * proto jeden příznak.
   */
  private var categoryTouched = false
  private var netContentTouched = false

  /** Kategorie, kterou vybral uživatel sám — návrh modelu tím přestává být návrhem. */
  fun onCategoryChosen(category: Category) {
    categoryTouched = true
    categorySuggested = false
    onCategorySelected(category)
  }

  /** Jednotka, kterou vybral uživatel sám. */
  fun onNetContentUomChosen(uom: String?) {
    claimNetContent()
    netContentUom = uom
  }

  /** Číslo gramáže, které napsal uživatel sám. */
  fun onNetContentValueChosen(value: String) {
    claimNetContent()
    netContentValue = value
  }

  /** Přepínač váhového zboží, který přepnul uživatel sám. */
  fun onVariableWeightChosen(value: Boolean) {
    claimNetContent()
    isVariableWeight = value
  }

  private fun claimNetContent() {
    netContentTouched = true
    netContentUomSuggested = false
  }

  /** Kategorii předvyplnil lokální model (zdroj AI) — formulář to pod polem řekne. */
  var categorySuggested by mutableStateOf(false)
    private set

  /** Jednotku gramáže předvyplnil lokální model, číslo nechal na uživateli. */
  var netContentUomSuggested by mutableStateOf(false)
    private set

  var brandName by mutableStateOf("")
  var netContentValue by mutableStateOf("")
  /**
   * Jednotka, ve které uživatel gramáž/objem zadává — vybírá se PŘED číslem, ať jde opsat
   * „60 g" z obalu místo přepočítávání na 0,06 kg. Do serveru jde v páru s hodnotou,
   * net_content_base (kg/l) si z dvojice dopočítá sám.
   *
   * null je „—", tedy gramáž nevyplněná = cena platí za balení. Zároveň je to jediný vstup,
   * ze kterého vzniká základní jednotka ([unitBaseForUom]) — formulář se na ni od 2026-09
   * neptá zvlášť, viz [visibleNetContent].
   */
  var netContentUom by mutableStateOf<String?>(null)
  var piecesInPack by mutableStateOf("")
  var isVariableWeight by mutableStateOf(false)
  var code by mutableStateOf(barcode.orEmpty())

  var itemPhotoUri by mutableStateOf<Uri?>(null)
  var labelPhotoUri by mutableStateOf<Uri?>(null)

  var saving by mutableStateOf(false)
    private set
  /** Zboží se založilo, ale aspoň jednu vybranou fotku se nepodařilo nahrát — produkt v tu
   *  chvíli už existuje (docs/datovy-model.md, "fotky se nahrávají výhradně na existující
   *  záznam"), appka jen upozorní, ne zablokuje pokračování. */
  var photoUploadFailed by mutableStateOf(false)
    private set
  var saveError by mutableStateOf<UiText?>(null)
    private set
  var created by mutableStateOf<Product?>(null)
    private set
  var usingExisting by mutableStateOf(false)
    private set
  var matchedAlias by mutableStateOf<String?>(null)
    private set

  /**
   * Zboží, které má kód z konstruktoru (`barcode`) nebo naskenovaný kód v katalogu už přiřazený
   * (`productLookupByCode` → EXISTING). U skenu je to vzácnost (PriceEntryScreen by ho rovnou
   * ukázal), u řádku účtenky běžný případ: server páruje podle EANu jen s vybraným obchodem
   * a zboží mohlo mezitím přibýt. Založit nové zboží se stejným kódem server odmítne
   * (DUPLICATE_PRODUCT_CODE), proto ho formulář nabídne k použití — viz [existingForCode].
   */
  private var existingByCode by mutableStateOf<ProductSummary?>(null)
  /** Kód, ke kterému patří [existingByCode] — ukládá se spolu s výsledkem lookupu. */
  private var lookedUpCode by mutableStateOf<String?>(null)

  /** [existingByCode], dokud pole kódu pořád obsahuje kód, pro který appka zboží našla. */
  val existingForCode: ProductSummary?
    get() = existingByCode?.takeIf { lookedUpCode?.let { sameCode(code, it) } == true }

  /** Uživatel název už sám upravil — dorazivší OFF kandidát mu ho nesmí přepsat. */
  private var nameTouched = false

  /** Nabídnutý OFF kandidát pro banner nad formulářem — null, dokud appka nic nenašla/nehledala. */
  var offCandidate by mutableStateOf<ExternalProductCandidate?>(null)
    private set
  /** Snímek předvyplněných hodnot (gramáž převedená na kg/l) — jen appka sama, ne pro UI. */
  private var offDefaults: OffDefaults? = null
  /** OFF kandidát/editované zboží dorazily dřív než číselník kategorií — kategorie se dopočítá,
   *  až categories() doběhne. */
  private var pendingCategoryId: String? = null
  /** Snímek prefillu z editovaného zboží — obdoba [offDefaults], jiný zdroj (ProductFormValidation.kt). */
  private var editDefaults: ProductFormDefaults? = null

  init {
    if (!isEditing) loadRememberedStore()
    // Text z účtenky rovnou nabídne podobné existující zboží — založit duplicitu je snazší než
    // ji pak slučovat (docs/reputace.md, „Zboží bez čárového kódu").
    if (!initialName.isNullOrBlank()) loadSuggestions(initialName)
    viewModelScope.launch {
      try {
        categories = graphQlClient.categories()
        pendingCategoryId?.let { id -> categories.find { it.id == id }?.let(::onCategorySelected) }
      } catch (e: Exception) {
        // Formulář jde vyplnit, i když se číselník kategorií nenačetl — jen se pak nedá
        // uložit (kategorie je povinná), chyba se ukáže při pokusu o odeslání.
      }
    }
    viewModelScope.launch {
      // Jazyk zvolené země pro nabídku druhého názvu ([countryLang]). Stahuje se i tady, ne jen
      // v Nastavení — kdo tam nikdy nebyl, by druhý jazyk jinak nikdy neuviděl. Výpadek je
      // tichý, poslední známá hodnota v prefs platí dál.
      runCatching { graphQlClient.countries() }.onSuccess(countryStore::applyCountries)
    }
    if (editingProductId == null && receiptLineId != null) {
      viewModelScope.launch {
        // Bez předvyplnění jde formulář vyplnit ručně — výpadek je tichý.
        runCatching { graphQlClient.receiptLineProductDefaults(receiptLineId) }
          .getOrNull()?.let(::applyReceiptDefaults)
      }
    }
    if (editingProductId != null) {
      loadExisting(editingProductId)
    } else if (barcode != null) {
      lookUpCode(barcode)
    }
  }

  /**
   * Naskenovaný/zadaný kód — zná ho katalog (nabídne existující zboží), nebo aspoň Open Food
   * Facts (předvyplní formulář)? productLookupByCode má cache v GraphQlClient, takže druhé
   * volání po PriceEntryViewModel nebo hledání u řádku účtenky je zdarma. Výpadek/nedostupnost
   * OFF je tichý no-op, formulář zůstane ručně vyplnitelný.
   */
  private fun lookUpCode(code: String) {
    viewModelScope.launch {
      try {
        val result = graphQlClient.productLookupByCode(code)
        // Uživatel mezitím kód v poli přepsal — odpověď patří ke starému kódu.
        if (!sameCode(this@ProductFormViewModel.code, code)) return@launch
        when {
          result.status == "OFF_CANDIDATE" && result.candidate != null -> applyOffCandidate(result.candidate)
          result.status == "EXISTING" && result.product != null -> {
            existingByCode = result.product.toSummary()
            lookedUpCode = code
          }
        }
      } catch (e: Exception) {
        // Tichý no-op — viz komentář výš.
      }
    }
  }

  private fun loadExisting(id: String) {
    viewModelScope.launch {
      try {
        graphQlClient.productById(id)?.let { product ->
          val defaults = productFormDefaultsFrom(product, nameLang)
          editDefaults = defaults
          sourceNames = defaults.names
          otherNames = defaults.names
          name = defaults.name
          brandName = defaults.brandName
          netContentUom = defaults.netContentUom
          netContentValue = defaults.netContentValue?.toString().orEmpty()
          piecesInPack = defaults.piecesInPack?.toString().orEmpty()
          isVariableWeight = defaults.isVariableWeight
          code = product.gtin.orEmpty()
          val categoryId = defaults.categoryId
          val category = categoryId?.let { id2 -> categories.find { it.id == id2 } }
          if (category != null) onCategorySelected(category) else pendingCategoryId = categoryId
        }
      } catch (e: Exception) {
        saveError = e.toUiText()
      } finally {
        loadingExisting = false
      }
    }
  }

  private data class OffDefaults(
    val name: String?,
    val brandName: String?,
    val categoryId: String?,
    val unitBase: String?,
    val netContentValue: Double?,
    val netContentUom: String?,
  )

  /** Gramáž/objem se přebírá i s jednotkou, jak ji OFF nese (typicky G/ML,
   *  OffNetContentConverter na backendu) — uživatel má vidět „250 g" jako na obale. Kusy do
   *  pole gramáže nepatří (formulář ho u COUNT neukazuje), proto u PCS obojí null. */
  private fun offDefaultsFrom(candidate: ExternalProductCandidate): OffDefaults {
    val hasNetContent = candidate.netContentValue != null && candidate.netContentUom != null &&
      candidate.netContentUom != "PCS"
    return OffDefaults(
      // Jen název v jazyce appky — cizojazyčný by se uložil jako název v jazyce appky, tedy
      // přesně ta chyba, kvůli které vícejazyčnost vznikla (docs/lokalizace.md).
      name = offNamesFrom(candidate)[nameLang],
      brandName = candidate.brandName,
      categoryId = candidate.category?.id,
      unitBase = candidate.unitBase,
      netContentValue = if (hasNetContent) candidate.netContentValue else null,
      netContentUom = if (hasNetContent) candidate.netContentUom else null,
    )
  }

  /**
   * Předvyplnění z řádku účtenky. Open Food Facts má přednost: co už OFF kandidát vyplnil, se
   * nepřepisuje, a dorazí-li OFF později, přepíše to sám ([applyOffCandidate]). Nepřepisuje ani
   * nic, co mezitím vybral uživatel. Gramáž jde vždy jako dvojice — u návrhu modelu jen
   * jednotka bez čísla, číslo opíše uživatel z obalu.
   */
  private fun applyReceiptDefaults(defaults: ReceiptLineProductDefaults) {
    val off = offDefaults
    val offHasNetContent = off?.netContentUom != null
    if (!netContentTouched && !offHasNetContent && !isVariableWeight && netContentUom == null) {
      if (defaults.isVariableWeight) {
        isVariableWeight = true
      } else if (defaults.netContentUom != null && defaults.netContentUom != "PCS") {
        netContentUom = defaults.netContentUom
        defaults.netContentValue?.let { netContentValue = formatNetContentInput(it) }
        netContentUomSuggested = defaults.netContentSource == "AI"
      }
    }
    val category = defaults.category
    if (category != null && !categoryTouched && off?.categoryId == null && selectedCategoryId == null) {
      categorySuggested = defaults.categorySource == "AI"
      val loaded = categories.find { it.id == category.id }
      if (loaded != null) onCategorySelected(loaded) else pendingCategoryId = category.id
    }
  }

  /** Předvyplní formulář z OFF kandidáta — nepřepisuje pole, která kandidát nemá (necháme
   *  prázdné pro ruční vyplnění), ani to, co uživatel už vyplnil sám (sken kódu až do
   *  rozepsaného formuláře, [onCodeScanned]). Snímek pro submit() si uloží stranou do
   *  offDefaults. */
  private fun applyOffCandidate(candidate: ExternalProductCandidate) {
    offCandidate = candidate
    val defaults = offDefaultsFrom(candidate)
    // Názvy předchozího kandidáta (opakovaný sken) — nezměněné v poli „Název" nejsou vlastní.
    val previousOffNames = listOfNotNull(offDefaults?.name) + sourceNames.values
    offDefaults = defaults
    // Názvy v dalších jazycích, které uživatel vyplnil dřív, než naskenoval kód
    // (onCodeScanned), mají přednost před OFF — OFF doplní jen prázdné jazyky. changedNames je
    // pak pošle jako vlastní úpravu, OFF hodnoty zůstanou mimo core.product_name (ODbL).
    // Nezměněné názvy PŘEDCHOZÍHO kandidáta (opakovaný sken) se zahodí — proti novému zdroji
    // by vypadaly jako ručně zadané ([userOwnNames]).
    val ownNames = userOwnNames(otherNames, sourceNames)
    sourceNames = offNamesFrom(candidate)
    otherNames = sourceNames + ownNames
    // Sekce ostatních jazyků se ZÁMĚRNĚ nerozbaluje sama, ani když OFF zná zboží jen
    // cizojazyčně — ten název je vidět v upozornění pod polem "Název" a rozbalená sekce by
    // místo toho ukázala hlavně prázdná pole jazyků, které nikdo nevyplní.
    // Název z OFF v jazyce appky má přednost před předvyplněnou zkratkou z účtenky („Nakl.
    // okurky 680g…"), ne ale před tím, co uživatel mezitím sám napsal. Bez názvu v jazyce appky
    // zůstane zkratka — cizojazyčný se sem nikdy nedosazuje (offDefaultsFrom). Nezměněný název
    // předchozího kandidáta se nahradí nebo vyprázdní ([nameAfterOffCandidate]).
    name = nameAfterOffCandidate(name, nameTouched, previousOffNames, defaults.name)
    // Ručně vyplněnou značku (formulář otevřený bez kódu, kód naskenovaný až potom) OFF nepřepíše.
    if (brandName.isBlank()) defaults.brandName?.let { brandName = it }
    // Co uživatel mezitím zadal sám, OFF nepřepíše — stejně jako u názvu (nameTouched).
    if (!netContentTouched && defaults.netContentUom != null) {
      netContentValue = defaults.netContentValue?.let(::formatNetContentInput).orEmpty()
      netContentUom = defaults.netContentUom
      netContentUomSuggested = false
      isVariableWeight = false
    }
    defaults.categoryId?.takeIf { !categoryTouched }?.let { id ->
      categorySuggested = false
      val category = categories.find { it.id == id }
      if (category != null) onCategorySelected(category) else pendingCategoryId = id
    }
  }

  fun onOtherNameChange(lang: String, value: String) {
    otherNames = otherNames + (lang to value)
  }

  fun toggleOtherNames() {
    otherNamesExpanded = !otherNamesExpanded
  }

  fun toggleMoreLangs() {
    moreLangsExpanded = !moreLangsExpanded
  }

  fun onNameChange(value: String) {
    nameTouched = true
    name = value
    loadSuggestions(value)
  }

  /**
   * Nabídka existujících položek. S názvem podobné položky, BEZ názvu (a s vybraným obchodem)
   * celá lokální nabídka té provozovny — u bezkódového zboží nevznikají duplicity ani tak
   * překlepy jako tím, že člověk nemá co odklepnout, tak ať vidí, co v obchodě je, dřív než
   * začne vymýšlet vlastní název (docs/reputace.md, "Zboží bez čárového kódu").
   */
  private fun loadSuggestions(value: String) {
    suggestionsJob?.cancel()
    val storeId = selectedStore?.id
    // V režimu editace nedává nabídka podobných položek smysl — zboží už existuje. Prázdný
    // dotaz bez obchodu by znamenal výpis celého katalogu, ne nabídku.
    if (isEditing || (value.isBlank() && storeId == null)) {
      suggestions = emptyList()
      return
    }
    browsingStoreOffer = value.isBlank()
    suggestionsJob = viewModelScope.launch {
      delay(SUGGESTIONS_DEBOUNCE_MS)
      suggestionsLoading = true
      try {
        suggestions = graphQlClient.productSuggestions(value, storeId)
      } catch (e: Exception) {
        // Chyba v nabídce nesmí blokovat založení nového zboží.
      } finally {
        suggestionsLoading = false
      }
    }
  }

  /** Uživatel si vybral existující nabídnutou položku místo založení nové (docs/reputace.md). */
  fun useExisting(summary: ProductSummary) = useExistingProduct(summary.id, alias = name.trim().ifBlank { null })

  /**
   * Uživatel použil zboží, které už kód má ([existingForCode]). Bez aliasu: položku nenašel
   * názvem, ale kódem, takže napsaný název není označení, pod kterým ji v obchodě zná
   * (NavigationResults.productAlias).
   */
  fun useExistingByCode() {
    val existing = existingForCode ?: return
    useExistingProduct(existing.id, alias = null)
  }

  private fun useExistingProduct(productId: String, alias: String?) {
    usingExisting = true
    saving = true
    saveError = null
    matchedAlias = alias
    viewModelScope.launch {
      try {
        created = graphQlClient.productById(productId)
      } catch (e: Exception) {
        saveError = e.toUiText()
        usingExisting = false
      } finally {
        saving = false
      }
    }
  }

  private var storeSelectionTouched = false

  fun onStoreQueryChange(query: String) {
    storeSelectionTouched = true
    selectedStore = null
    storeSearching = false
    storeQuery = query
    storeSearchJob?.cancel()
    if (query.isBlank()) {
      lastStoreStore.clear()
      storeSuggestions = emptyList()
      selectedStore = null
      return
    }
    storeSearchJob = viewModelScope.launch {
      delay(STORE_SEARCH_DEBOUNCE_MS)
      storeSearching = true
      try {
        storeSuggestions = graphQlClient.searchStores(query = query).items
      } catch (e: Exception) {
        // Chyba našeptávače nesmí blokovat formulář; uživatel může pokus zopakovat.
      } finally {
        storeSearching = false
      }
    }
  }

  fun onStoreSelected(store: Store) {
    storeSelectionTouched = true
    storeSearchJob?.cancel()
    storeSearching = false
    selectedStore = store
    storeQuery = storeLabel(store, countryStore.country)
    lastStoreStore.remember(store)
    loadSuggestions(name)
  }

  /** Kód naskenovaný tlačítkem u pole EAN (ROUTE_SCAN_CODE) — jen do prázdného pole. */
  fun onCodeScanned(scanned: String) {
    if (isEditing) return
    code = scanned.trim()
    // Stejně jako web (`product-form.ts` onScanned): sken má předvyplnit z OFF a upozornit na
    // existující zboží, jinak by se kód jen opsal a OFF data by přišla vniveč.
    if (code.isNotEmpty()) lookUpCode(code)
  }

  fun onNewStoreCreated(store: Store) {
    onStoreSelected(store)
    storeSuggestions = emptyList()
  }

  private fun loadRememberedStore() {
    // Snapshot je k dispozici hned a bez sítě (LastStoreStore) — formulář jde vyplnit i bez
    // signálu. Ze serveru se pak jen obnoví čerstvá podoba, když to jde. Předvyplnění není
    // volba uživatele, takže příznak storeSelectionTouched zůstává neshozený a odpověď
    // serveru ho smí přepsat.
    if (initialStoreId == null) {
      lastStoreStore.remembered()?.let { store ->
        onStoreSelected(store)
        storeSelectionTouched = false
      }
    }
    val id = initialStoreId ?: lastStoreStore.rememberedId() ?: return
    viewModelScope.launch {
      try {
        val store = graphQlClient.storeById(id)
        if (!storeSelectionTouched) {
          if (store == null) {
            if (id != initialStoreId) lastStoreStore.clear()
          } else {
            onStoreSelected(store)
          }
        }
      } catch (e: Exception) {
        // Poslední obchod je jen pohodlný prefill, jeho výpadek formulář neblokuje.
      }
    }
  }

  val canSubmit: Boolean
    get() = hasEnoughName && selectedCategoryId != null && !saving &&
      (isEditing || code.isNotBlank() || selectedStore != null)

  fun submit(context: Context) {
    val categoryId = selectedCategoryId ?: return
    if (!hasEnoughName) return

    saving = true
    saveError = null
    photoUploadFailed = false

    if (isEditing) {
      updateExisting(categoryId)
      return
    }

    viewModelScope.launch {
      try {
        // Kód se od nabídky kandidáta pořád musí shodovat — jinak uživatel kód smazal/přepsal
        // (bezkódová položka, jiné zboží) a appka musí uložit přes createProduct, ne
        // createProductFromOff (OFF hodnoty se nesmí zapsat do core.product jako vlastní).
        val candidate = offCandidateForSubmit
        val defaults = offDefaults
        val primary = primaryName ?: return@launch
        val product = if (candidate != null && defaults != null) {
          graphQlClient.createProductFromOff(buildOffInput(candidate, defaults, categoryId, primary))
        } else {
          val visible = submittedNetContent()
          graphQlClient.createProduct(
            CreateProductInput(
              // Bez OFF je name vždy vyplněné (resolvePrimaryName), případně v jiném jazyce.
              name = primary.name.orEmpty(),
              nameLang = primary.nameLang,
              names = changedNames(otherNames, sourceNames, primary.nameLang),
              brandName = brandName.trim().ifBlank { null },
              categoryId = categoryId,
              // unitBase odvozuje visibleNetContent z vybrané jednotky — formulář se na něj
              // neptá vlastní otázkou.
              unitBase = visible.unitBase,
              netContentValue = visible.netContentValue,
              netContentUom = visible.netContentUom,
              piecesInPack = piecesInPack.toIntOrNull(),
              isVariableWeight = visible.isVariableWeight,
              storeId = selectedStore?.id,
              code = code.trim().ifBlank { null },
            ),
          )
        }
        // Zboží už existuje — fotky se nahrávají VÝHRADNĚ na existující záznam
        // (docs/datovy-model.md), teprve teď má appka kam je poslat. `created` se nastaví AŽ
        // po uploadu — ProductFormScreen na něj reaguje okamžitou navigací pryč
        // (LaunchedEffect(viewModel.created)), dřívější nastavení by upload utnulo.
        uploadPendingPhotos(context, product.id)
        created = product
      } catch (e: Exception) {
        saveError = e.toUiText()
      } finally {
        saving = false
      }
    }
  }

  /**
   * Patch nad core.product_user_edit — pole beze změny oproti [editDefaults] se posílají jako
   * null ([buildUpdateProductInput], zrcadlo webového `buildUpdateProductInput`). Fotky se
   * v editaci nenahrávají, ty se spravují v galerii na detailu.
   */
  private fun updateExisting(categoryId: String) {
    val defaults = editDefaults ?: return
    val id = editingProductId ?: return
    val visible = submittedNetContent()
    viewModelScope.launch {
      try {
        val input = buildUpdateProductInput(
          name = name,
          nameLang = nameLang,
          names = changedNames(otherNames, sourceNames, nameLang),
          brandName = brandName,
          categoryId = categoryId,
          netContent = visible,
          piecesInPack = piecesInPack.toIntOrNull(),
          defaults = defaults,
        )
        created = graphQlClient.updateProduct(id, input)
      } catch (e: Exception) {
        saveError = e.toUiText()
      } finally {
        saving = false
      }
    }
  }

  /**
   * Nahraje vybrané fotky (fotka zboží první, pak etiketa) na právě založený produkt —
   * sekvenčně, ne najednou. Selhání jedné fotky nezastaví druhou ani neshodí založení zboží
   * (`photoUploadFailed`); produkt v tu chvíli už existuje, fotku jde doplnit později z jeho
   * detailu.
   */
  private suspend fun uploadPendingPhotos(context: Context, productId: String) {
    for (upload in pendingPhotoUploads(itemPhotoUri, labelPhotoUri)) {
      try {
        // Jazyk obalu na fotce = jazyk appky: uživatel fotí to balení, které má v ruce,
        // a u etikety (LABEL) je jazyk podstata věci — je to fotka TEXTU složení.
        AppContainer.mediaClient.upload(
          context, "PRODUCT", productId, upload.value, kind = upload.kind, lang = nameLang,
        )
      } catch (e: Exception) {
        photoUploadFailed = true
      }
    }
  }

  /**
   * Založení nad potvrzeným OFF kandidátem — pole, která uživatel nezměnil oproti offDefaults,
   * se posílají jako null, ať je dál dodává OFF a nevznikne zbytečný core.product_user_edit
   * patch. Gramáž/objem se posílá vždy spolu s jednotkou (viz netContentForOffSubmit).
   */
  private fun buildOffInput(
    candidate: ExternalProductCandidate,
    defaults: OffDefaults,
    categoryId: String,
    primary: PrimaryName,
  ): CreateProductFromOffInput {
    val trimmedBrand = brandName.trim().ifBlank { null }
    val visible = submittedNetContent()
    val (offNetContentValue, offNetContentUom) = netContentForOffSubmit(visible, defaults)
    return CreateProductFromOffInput(
      code = candidate.code,
      // Prázdné pole "Název" = nechat název z OFF (null); bez názvu z OFF vybere
      // resolvePrimaryName ručně vyplněný jiný jazyk a ten se vyřadí z names.
      name = primary.name?.takeIf { it != defaults.name },
      nameLang = primary.nameLang,
      names = changedNames(otherNames, sourceNames, primary.nameLang),
      brandName = if (trimmedBrand == defaults.brandName) null else trimmedBrand,
      categoryId = if (categoryId == defaults.categoryId) null else categoryId,
      unitBase = visible.unitBase,
      netContentValue = offNetContentValue,
      netContentUom = offNetContentUom,
      piecesInPack = piecesInPack.toIntOrNull(),
      isVariableWeight = visible.isVariableWeight,
    )
  }

  /**
   * Gramáž/objem + váhové zboží tak, jak smí odejít do serveru — očištěné o pole, která
   * formulář zrovna neukazuje ([visibleNetContent]). Jediná cesta, kterou tahle trojice do
   * submitu chodí; sáhnout na stav přímo by propustilo hodnotu zbylou po přepnutí jednotky.
   */
  private fun submittedNetContent(): VisibleNetContent = visibleNetContent(
    netContentValue = netContentValue.replace(',', '.').toDoubleOrNull(),
    netContentUom = netContentUom,
    isVariableWeight = isVariableWeight,
    // U váhového zboží formulář jednotku neukazuje, takže hmotnost/objem se u editace musí
    // vzít z uloženého zboží — jinak by se rozlévané víno tiše překlopilo na hmotnost.
    storedUnitBase = editDefaults?.unitBase,
  )

  /**
   * Gramáž/objem pro CreateProductFromOffInput — hodnota a jednotka se MUSÍ posílat vždy jako
   * dvojice, nikdy jen jedna z nich: server by jinak spočítal netContentBase ze staré OFF
   * hodnoty spárované s novou jednotkou z formuláře (250 g vs. 0,25 kg je 1000× větší číslo).
   * Shoda s OFF defaultem v hodnotě I jednotce (nebo nic nezadáno) → obojí null, ať hodnotu dál
   * dodává OFF; jinak (uživatel opravil číslo nebo přepnul jednotku, nebo OFF žádnou gramáž
   * nedal) obojí z formuláře.
   */
  private fun netContentForOffSubmit(current: VisibleNetContent, defaults: OffDefaults): Pair<Double?, String?> {
    val currentValue = current.netContentValue ?: return null to null
    val changed = defaults.netContentValue == null ||
      current.netContentUom != defaults.netContentUom ||
      kotlin.math.abs(currentValue - defaults.netContentValue) >= 1e-9
    return if (!changed) null to null else currentValue to current.netContentUom
  }

  /** Kód v poli pořád patří k nabídnutému OFF kandidátovi / nalezenému zboží — jinak ho
   *  uživatel smazal nebo přepsal (bezkódová položka, jiné zboží) a appka musí uložit přes
   *  createProduct, ne createProductFromOff, a nalezené zboží už nenabízet. */
  private fun sameCode(code: String, otherCode: String): Boolean {
    val normalized = normalizeCode(code)
    return normalized.isNotEmpty() && normalized == normalizeCode(otherCode)
  }

}
