package cz.kvalitacena.ui.store

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cz.kvalitacena.R
import cz.kvalitacena.network.CreateStoreInput
import cz.kvalitacena.network.GeocodeCandidate
import cz.kvalitacena.network.GraphQlAppException
import cz.kvalitacena.network.GraphQlClient
import cz.kvalitacena.network.OsmStoreCandidate
import cz.kvalitacena.network.RetailChain
import cz.kvalitacena.network.Store
import cz.kvalitacena.network.UpdateStoreInput
import cz.kvalitacena.ui.common.KNOWN_COUNTRIES
import cz.kvalitacena.ui.common.newStoreCountry
import cz.kvalitacena.ui.common.newStoreCountrySuggestion
import cz.kvalitacena.ui.common.UiText
import cz.kvalitacena.ui.common.companyIdDigits
import cz.kvalitacena.ui.common.companyIdLabelRes
import cz.kvalitacena.ui.common.parseCoordinates
import cz.kvalitacena.ui.common.toUiText
import cz.kvalitacena.ui.receipt.StorePrefill
import cz.kvalitacena.ui.receipt.besideOsmCandidate
import cz.kvalitacena.ui.settings.CountryStore
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

private const val SIMILAR_CHECK_DEBOUNCE_MS = 400L
private const val CHAIN_SEARCH_DEBOUNCE_MS = 300L

// Delší než kontrola podobných obchodů — geokódování jde na rate-limitovanou třetí stranu
// (Nominatim, nejvýš 1 dotaz/s napříč celou appkou), takže se nesmí spouštět po každém písmenu.
private const val GEOCODE_DEBOUNCE_MS = 800L

/**
 * Založení provozovny mimo skenování/GPS — pro zápis ceny bez sdílení polohy nebo zpětně
 * z domova (docs/datovy-model.md, "Identita provozovny"). Vyžaduje přihlášení (backend
 * StoreService). Tahle obrazovka sama přihlášení nekontroluje — gating je na vstupním bodě
 * (StorePicker "+ Přidat nový obchod" se anonymovi vůbec nenabídne, viz StorePicker.kt), stejně
 * jako na webu (frontend shared/store-picker.ts). Kdyby appka sem přesto pustila anonyma,
 * GraphQL vrátí UNAUTHORIZED a chyba se prostě zobrazí, stejně jako u rateProduct.
 *
 * Se zadaným [editingStoreId] přejde do režimu editace existující provozovny (patch nad
 * core.store_user_edit, `updateStore`) — používá ji StoreDetailScreen. Webový protějšek:
 * frontend shared/store-form.ts.
 */
class StoreFormViewModel(
  private val graphQlClient: GraphQlClient,
  private val editingStoreId: String? = null,
  private val countryStore: CountryStore,
  /** Země mobilní sítě (NetworkCountry), `null` = neznámá. */
  private val networkCountry: () -> String?,
  /** Uživatel si v Nastavení zapnul automatické otevírání mapy (AutoOpenMapStore). */
  private val autoOpenMap: () -> Boolean,
) : ViewModel() {

  val isEditing: Boolean get() = editingStoreId != null

  var name by mutableStateOf("")

  /**
   * Číselník řetězců pro našeptávání (docs/stav-implementace.md). Výběr předvyplní [name], ale
   * JEN pokud je pole názvu ještě prázdné — rozepsaný název se nikdy nepřepíše.
   */
  var chainQuery by mutableStateOf("")
    private set
  var chainId by mutableStateOf<String?>(null)
    private set
  var chainSuggestions by mutableStateOf<List<RetailChain>>(emptyList())
    private set
  var chainSearching by mutableStateOf(false)
    private set
  private var chainSearchJob: Job? = null

  var street by mutableStateOf("")
  var city by mutableStateOf("")
  var postalCode by mutableStateOf("")
  var ico by mutableStateOf("")
  var url by mutableStateOf("")

  /**
   * Určuje popisek/tvar IČO-NIP a viditelnost "Načíst z ARES" (docs/lokalizace.md). Uživatel ji
   * teď může i ručně přepsat ve formuláři (dřív šla jen natvrdo 'CZ', přepsatelná jen skrz
   * reverseGeocode "Použít mou polohu" — slovenský obchod založený z domova se tak ukládal jako
   * český a dostal CZK navěky, viz docs/lokalizace.md "Country selector v UI"). V režimu editace
   * jde ze store.country, při zakládání z účtenky nebo
   * [CountryStore] ([newStoreCountry]).
   */
  var country by mutableStateOf(newStoreCountry(countryStore.country))
    private set

  /**
   * Země mobilní sítě k potvrzení klepnutím ([onCountryChange]). Do [country] se sama nedostane:
   * ta jde hned do dotazů na server a země sítě smí ven až po potvrzení (docs/soukromi.md).
   */
  var suggestedCountry by mutableStateOf(
    if (isEditing) null else newStoreCountrySuggestion(networkCountry(), countryStore.country),
  )
    private set

  /**
   * Zemi určil uživatel, účtenka nebo OSM — ne jen Nastavení. Taková se nesmí přepsat
   * geokódováním (u pohraničí mění i měnu zápisu) ani se adresa nehledá v jiných zemích.
   */
  private var countryKnown = false

  /** Zemi formulář převzal z nalezené adresy — určuje měnu cen, uživatel ji má zkontrolovat. */
  var countryFromAddress by mutableStateOf(false)
    private set

  /** Země nalezené adresy — jen dokud je ta ve formuláři pouhý předpoklad z Nastavení. */
  private fun adoptCountry(code: String?) {
    if (isEditing || countryKnown || code == null || code == country || code !in KNOWN_COUNTRIES) return
    suggestedCountry = null
    if (assumedCountry == null) assumedCountry = country
    changeCountry(code)
    countryFromAddress = true
  }

  /** Předpoklad z Nastavení, než ho nahradila země nalezené adresy. */
  private var assumedCountry: String? = null

  /** Země převzatá ze zahozeného bodu by jinak určila zemi dalšího hledání i měnu cen. */
  private fun revertAdoptedCountry() {
    val assumed = assumedCountry ?: return
    if (!countryFromAddress) return
    countryFromAddress = false
    changeCountry(assumed)
  }

  fun onCountryChange(code: String) {
    countryKnown = true
    countryFromAddress = false
    suggestedCountry = null
    changeCountry(code)
    onAddressEdited()
  }

  /** Země vybraného řetězce — stejný název má v každé zemi jiný řetězec. */
  private var chainCountry: String? = null
  private var prefillChainJob: Job? = null
  /** Značka z účtenky nebo mapy; platí, dokud uživatel řetězec nevybere nebo nesmaže sám. */
  private var prefillBrand: String? = null

  /** Řetězec i rozběhnuté dotazy patří staré zemi. */
  private fun changeCountry(code: String) {
    if (code == country) return
    country = code
    chainSearchJob?.cancel()
    prefillChainJob?.cancel()
    chainSearching = false
    chainSuggestions = emptyList()
    if (chainId != null && chainCountry != code) {
      chainId = null
      chainCountry = null
      chainQuery = ""
    }
    if (chainId == null) prefillChainFromBrand(prefillBrand)
  }

  var loadingExisting by mutableStateOf(editingStoreId != null)
    private set

  var icoLookupLoading by mutableStateOf(false)
    private set
  var icoLookupError by mutableStateOf<UiText?>(null)
    private set

  // "Našli jsme podobné" — povinný krok před uložením (docs/datovy-model.md), server má
  // navíc tvrdou pojistku (uq_store_identity), tohle je jen včasné varování uživateli.
  // V režimu editace nedává smysl (obchod už existuje), viz onNameChange/onCityChange.
  var similarStores by mutableStateOf<List<Store>>(emptyList())
    private set
  private var similarCheckJob: Job? = null

  var showMap by mutableStateOf(false)
    private set

  var geocodeCandidates by mutableStateOf<List<GeocodeCandidate>>(emptyList())
    private set
  var geocodeAttribution by mutableStateOf<String?>(null)
    private set

  /**
   * Obce k adrese, kterou OSM nezná. Jen přesouvají mapu — poloha obchodu to není, takže se
   * neukládají a zemi formuláře nemění (tu převezme až označený bod).
   */
  var geocodeAreas by mutableStateOf<List<GeocodeCandidate>>(emptyList())
    private set
  var mapFocus by mutableStateOf<GeocodeCandidate?>(null)
    private set
  /**
   * Bod se vybírá k adrese, kterou OSM nezná: zpětné hledání by ji přepsalo adresou nejbližšího
   * známého domu, smí tedy doplnit jen prázdná pole.
   */
  private var keepAddress = false
  var coordinates by mutableStateOf("")
    private set
  var coordinatesInvalid by mutableStateOf(false)
    private set
  // Dva samostatné joby: fillAddress ruší jen doplňování adresy, ne běžící geokódování, ze
  // kterého ho jednoznačný kandidát volá (jinak by korutina rušila sama sebe).
  private var geocodeJob: Job? = null
  private var locationJob: Job? = null
  private var locationRequest = 0
  var locationMessage by mutableStateOf<UiText?>(null)
    private set
  var geocoding by mutableStateOf(false)
    private set
  var selectedCandidate by mutableStateOf<GeocodeCandidate?>(null)
    private set
  /** Bod, který se dohledal sám z adresy — oprava adresy ho smí zahodit ([onAddressEdited]). */
  private var autoCandidate: GeocodeCandidate? = null

  /**
   * Provozovna převzatá z nabídky OpenStreetMap — na rozdíl od [selectedCandidate]
   * (geokódovaná adresa, tedy pouhý BOD) odtud pochází i název a adresa, takže se obchod uloží
   * s `dataOrigin = OSM_DERIVED` (docs/datovy-model.md, pravidla 1 a 2).
   */
  var osmCandidate by mutableStateOf<OsmStoreCandidate?>(null)
    private set
  var osmAttribution by mutableStateOf<String?>(null)
    private set

  /** Formulář předvyplnila hlavička účtenky ([applyReceiptPrefill]) — stroj se mohl přečíst. */
  var prefilledFromReceipt by mutableStateOf(false)
    private set

  var manualLat by mutableStateOf<Double?>(null)
    private set
  var manualLon by mutableStateOf<Double?>(null)
    private set
  var locating by mutableStateOf(false)
    private set

  var saving by mutableStateOf(false)
    private set
  var saveError by mutableStateOf<UiText?>(null)
    private set
  var created by mutableStateOf<Store?>(null)
    private set

  /**
   * Id obchodu, se kterým se ten zakládaný srazil (`DUPLICATE_STORE`,
   * `extensions.existingId`) — formulář z toho udělá nabídku "tenhle obchod už známe, použij
   * ho" místo chybové hlášky, která by byla slepá ulička.
   */
  var duplicateStoreId by mutableStateOf<String?>(null)
    private set
  var loadingDuplicate by mutableStateOf(false)
    private set

  init {
    if (editingStoreId != null) loadExisting(editingStoreId)
  }

  private fun loadExisting(id: String) {
    viewModelScope.launch {
      try {
        graphQlClient.storeById(id)?.let { store ->
          name = store.name
          chainId = store.chain?.id
          chainCountry = store.chain?.country
          chainQuery = store.chain?.name.orEmpty()
          street = store.street.orEmpty()
          city = store.city
          postalCode = store.postalCode.orEmpty()
          ico = store.ico.orEmpty()
          url = store.url.orEmpty()
          country = store.country
          // Store (GraphQL) nevrací osmRef zvoleného kandidáta (jen core.store.osm_ref
          // interně), takže se u editace nedá obnovit "vybraný kandidát" — jen souřadnice
          // samotné. Dokud se souřadnice na mapě nezmění, uloží se zpátky jako COMMUNITY
          // (viz submit()) — menší nepřesnost v provenienci, ne v samotné poloze.
          manualLat = store.lat
          manualLon = store.lon
        }
      } catch (e: Exception) {
        saveError = e.toUiText()
      } finally {
        loadingExisting = false
      }
    }
  }

  /**
   * Předvyplnění z kandidáta vybraného v nabídce OpenStreetMap. Uživatel může cokoli přepsat —
   * značka původu zůstává, protože jde o to, ODKUD data pocházejí, ne jestli je pak ještě někdo
   * upravil.
   */
  fun applyOsmCandidate(candidate: OsmStoreCandidate, attribution: String?) {
    if (osmCandidate?.osmRef == candidate.osmRef) return
    osmCandidate = candidate
    osmAttribution = attribution
    name = candidate.name
    street = candidate.street.orEmpty()
    city = candidate.city.orEmpty()
    postalCode = candidate.postalCode.orEmpty()
    // Appka umí jen CZ/SK/PL; addr:country v OSM navíc často chybí. Neznámá země se ignoruje
    // a zůstane viewerova volba z Nastavení (docs/lokalizace.md).
    if (candidate.country in KNOWN_COUNTRIES) {
      suggestedCountry = null
      countryKnown = true
      changeCountry(candidate.country!!)
    }
    manualLat = candidate.lat
    manualLon = candidate.lon
    openMapIfAllowed()
    selectedCandidate = null
    geocodeCandidates = emptyList()
    prefillChainFromBrand(candidate.brand)
    scheduleSimilarCheck()
  }

  /**
   * Předvyplnění z hlavičky účtenky (ReceiptDetailScreen → „Obchod tu není — přidat nový"),
   * ať uživatel neopisuje, co už přečetl worker. Na rozdíl od [applyOsmCandidate] jsou to
   * vlastní data uživatele — `dataOrigin` zůstává OWN. Souřadnice se dohledají z adresy
   * ([scheduleGeocode]); ARES se sám nevolá, IČO z účtenky je sídlo firmy, ne provozovna.
   *
   * Vybral-li uživatel na účtence kandidáta z OpenStreetMap, přijde hlavička spolu s ním
   * (StoreFormScreen vyzvedává kandidáta PRVNÍ). Pak se z účtenky vezme jen IČO, u kandidáta
   * bez města i adresa ([besideOsmCandidate]): název zůstane z OSM a `dataOrigin` OSM_DERIVED — přečtený
   * tisk by jinak přepsal údaje, ke kterým se značka původu vztahuje. Pravidlo žije tady, ne
   * jen v pořadí vyzvedávání — volající (detail účtenky) předává celou hlavičku stejně jako
   * u ručního založení a co z ní platí, rozhoduje formulář, který o kandidátovi ví.
   */
  fun applyReceiptPrefill(prefill: StorePrefill) {
    if (isEditing || prefilledFromReceipt) return
    val osm = osmCandidate
    // Země první: závisí na ní hledání řetězce i geokódování. Kandidát z OSM se zemí má přednost.
    if (!countryKnown && osm?.country !in KNOWN_COUNTRIES) {
      suggestedCountry =
        newStoreCountrySuggestion(networkCountry(), countryStore.country, prefill.country, prefill.currency)
      changeCountry(newStoreCountry(countryStore.country, prefill.country))
      countryKnown = prefill.country in KNOWN_COUNTRIES
    }
    if (osm != null) {
      val beside = prefill.besideOsmCandidate(candidateHasCity = !osm.city.isNullOrBlank()) ?: return
      prefilledFromReceipt = true
      beside.ico?.let { ico = it }
      beside.city?.let {
        // Celá adresa z účtenky, i s prázdnými částmi — ne smíchaná s ulicí z OSM.
        street = beside.street.orEmpty()
        postalCode = beside.postalCode.orEmpty()
        city = it
      }
      // Bod je z OSM kandidáta — geokódovat adresu z účtenky nemá smysl.
      scheduleSimilarCheck()
      return
    }
    prefilledFromReceipt = true
    prefill.name?.let { name = it }
    prefill.street?.let { street = it }
    prefill.city?.let { city = it }
    prefill.postalCode?.let { postalCode = it }
    prefill.ico?.let { ico = it }
    prefillChainFromBrand(prefill.name)
    scheduleSimilarCheck()
    scheduleGeocode()
  }

  /**
   * Značka z OSM (nebo název z účtenky) se do pole řetězce dostane, JEN když jí odpovídá položka vlastního číselníku
   * (`core.retail_chain` je kurátorský, nový řetězec z OSM nevzniká). U nezávislého obchodu
   * bývá `brand` totéž co název — předvyplnit ho natvrdo by znamenalo ukázat vyplněný řetězec,
   * který na nic neodkazuje.
   */
  private fun prefillChainFromBrand(brand: String?) {
    val query = brand?.trim()?.takeIf { it.isNotBlank() } ?: return
    prefillBrand = query
    val requested = country
    prefillChainJob?.cancel()
    prefillChainJob = viewModelScope.launch {
      try {
        val match = unambiguousChain(query, graphQlClient.chains(query = query, country = requested))
        if (match == null || requested != country) return@launch
        onChainSelect(match)
        prefillBrand = query
        // Název stejný jako řetězec jen jinak psaný (OCR účtenky čte „ALBERT") — převzít
        // zápis z číselníku.
        if (name.equals(match.name, ignoreCase = true)) name = match.name
      } catch (e: Exception) {
        // Našeptávač je jen doporučující — chyba dotazu nesmí blokovat založení obchodu.
      }
    }
  }

  fun onNameChange(value: String) {
    name = value
    scheduleSimilarCheck()
  }

  fun onStreetChange(value: String) {
    street = value
    onAddressEdited()
  }

  fun onPostalCodeChange(value: String) {
    postalCode = value
    onAddressEdited()
  }

  fun onChainQueryChange(value: String) {
    chainQuery = value
    // Vlastní psaní má přednost před značkou z účtenky nebo mapy.
    prefillBrand = null
    prefillChainJob?.cancel()
    // Smazání textu zruší i vazbu na řetězec — dokud uživatel nevybere jinou položku z nabídky,
    // psaní nad vybraným řetězcem ho jen přepisuje, ne mění (stejný princip jako web nzAllowClear).
    if (value.isBlank()) chainId = null
    chainSearchJob?.cancel()
    chainSearchJob = viewModelScope.launch {
      delay(CHAIN_SEARCH_DEBOUNCE_MS)
      chainSearching = true
      try {
        chainSuggestions = graphQlClient.chains(query = value.trim().ifBlank { null }, country = country)
      } catch (e: CancellationException) {
        throw e
      } catch (e: Exception) {
        // Našeptávač je jen doporučující — chyba dotazu nesmí blokovat založení obchodu.
      } finally {
        if (isActive) chainSearching = false
      }
    }
  }

  fun onChainSelect(chain: RetailChain) {
    prefillBrand = null
    // Opožděné předvyplnění nesmí přepsat ruční výběr.
    prefillChainJob?.cancel()
    chainId = chain.id
    chainCountry = chain.country ?: country
    chainQuery = chain.name
    // Předvyplní název JEN pokud je pole ještě prázdné — rozepsaný název výběr nikdy nepřepíše.
    if (name.isBlank()) {
      onNameChange(chain.name)
    }
  }

  fun onCityChange(value: String) {
    city = value
    scheduleSimilarCheck()
    onAddressEdited()
  }

  /**
   * Souřadnice se dohledají SAMY z vyplněné adresy — dřív na to bylo tlačítko "Najít
   * souřadnice", které uživatel nenašel, takže obchody vznikaly bez polohy a v okolí je pak
   * nikdo nenajde (`StoreRepository.findNearby` filtruje `lat IS NOT NULL`).
   *
   * Nikdy nepřepíše bod, který už obchod má — ať z mapy, z "Použít mou polohu", nebo z OSM
   * kandidáta. Stejný princip "doplň jen prázdné" jako u [useMyLocation] a [lookupIco].
   */
  private fun scheduleGeocode() {
    geocodeJob?.cancel()
    if (city.isBlank() || hasCoordinates()) return
    geocodeJob = viewModelScope.launch {
      delay(GEOCODE_DEBOUNCE_MS)
      // Uživatel čeká na GPS — automatické hledání by její odpověď zahodilo jako zastaralou.
      if (!locating) geocode(silent = true)
    }
  }

  /**
   * Ruční oprava adresy nebo země: bod dohledaný sám ani nevybraná nabídka ke staré adrese už
   * neplatí (jinak by se český obchod uložil se slovenským bodem), hledá se znovu. Bod, který
   * uživatel vybral, zůstává.
   */
  private fun onAddressEdited() {
    clearAreas()
    if (selectedCandidate != null && selectedCandidate === autoCandidate) {
      selectedCandidate = null
      revertAdoptedCountry()
    }
    if (selectedCandidate == null) geocodeCandidates = emptyList()
    scheduleGeocode()
  }

  /** Bod je vybraný, obec dosloužila; [keepAddress] platí dál i pro doladění značky. */
  private fun leaveAreas() {
    geocodeAreas = emptyList()
    mapFocus = null
  }

  private fun clearAreas() {
    leaveAreas()
    keepAddress = false
  }

  /**
   * Poloha se našla bez klepnutí: otevření mapy stahuje dlaždice přímo od poskytovatele, takže
   * bez svolení z Nastavení patří uživateli (docs/soukromi.md).
   */
  private fun openMapIfAllowed() {
    if (autoOpenMap()) showMap = true
  }

  /** Přesune mapu na obec, bod nevybírá. */
  fun focusArea(area: GeocodeCandidate) {
    mapFocus = area
    showMap = true
  }

  fun onCoordinatesChange(value: String) {
    coordinates = value
    coordinatesInvalid = false
  }

  /** Souřadnice opsané z jiné mapy — ruční bod jako klepnutí do mapy, ale adresu nepřepisují. */
  fun applyCoordinates() {
    val point = parseCoordinates(coordinates)
    coordinatesInvalid = point == null
    if (point == null) return
    showMap = true
    // Platí i pro následné doladění značky na mapě.
    keepAddress = true
    onMapPointSelected(point.first, point.second)
  }

  private fun hasCoordinates(): Boolean =
    selectedCandidate != null || osmCandidate != null || (manualLat != null && manualLon != null)

  private fun scheduleSimilarCheck() {
    similarCheckJob?.cancel()
    if (isEditing || name.isBlank() || city.isBlank()) {
      similarStores = emptyList()
      return
    }
    similarCheckJob = viewModelScope.launch {
      delay(SIMILAR_CHECK_DEBOUNCE_MS)
      try {
        similarStores = graphQlClient.searchStores(query = name, city = city, first = 5).items
      } catch (e: Exception) {
        // Kontrola podobných je jen doporučující — chyba dotazu nesmí blokovat založení.
      }
    }
  }

  /** [onFound] se volá jen při reálném nálezu — pro odlišení "formulář se skutečně změnil" od
   *  neúspěšného pokusu, viz `formDirty` ve `StoreFormScreen`. */
  fun lookupIco(onFound: () -> Unit = {}) {
    val trimmed = ico.trim()
    if (!isIcoShapeValid(trimmed, country) || trimmed.isBlank()) {
      val digits = companyIdDigits(country)
      icoLookupError = UiText.Res(
        R.string.store_company_id_shape_invalid,
        listOf(UiText.Res(companyIdLabelRes(country)), digits ?: 0),
      )
      return
    }
    icoLookupLoading = true
    icoLookupError = null
    viewModelScope.launch {
      try {
        val company = graphQlClient.companyByIco(trimmed)
        if (company == null) {
          icoLookupError = UiText.Res(R.string.store_company_id_not_found_in_registry)
        } else {
          onFound()
          if (name.isBlank()) name = company.name
          if (street.isBlank()) company.street?.let { street = it }
          if (city.isBlank()) company.city?.let { city = it }
          if (postalCode.isBlank()) company.postalCode?.let { postalCode = it }
        }
      } catch (e: Exception) {
        icoLookupError = e.toUiText()
      } finally {
        icoLookupLoading = false
      }
    }
  }

  /**
   * Ruční zopakování — automaticky to dělá [scheduleGeocode]. Tlačítko zůstává kvůli tomu, že
   * dohledání může tiše selhat (Nominatim blokuje datacentrové IP, docs/spusteni.md), a chybový
   * stav musí jít zopakovat (docs/design.md).
   */
  fun geocode(silent: Boolean = false) {
    if (city.isBlank()) return
    val request = ++locationRequest
    val address = listOf(street, city, postalCode, country)
    geocoding = true
    geocodeJob?.cancel()
    locating = false
    locationMessage = null
    // Jen nabídka obcí: keepAddress platí, dokud se adresa nezmění (onAddressEdited) — bod
    // označený během opakovaného hledání by jinak přepsal adresu z účtenky.
    leaveAreas()
    geocodeJob = viewModelScope.launch {
      try {
        val result = graphQlClient.geocodeAddress(
          street.trim().ifBlank { null }, city.trim(), postalCode.trim().ifBlank { null }, country,
          searchOtherCountries = !isEditing && !countryKnown,
        )
        if (request != locationRequest || address != listOf(street, city, postalCode, country)) return@launch
        geocodeAttribution = result.attribution
        // I když se nenajde ani obec — zapsaná adresa je pořád lepší než nejbližší známý dům.
        // Výpadek nic neříká, ochrana z předchozího hledání zůstává.
        if (result.status == "OK") keepAddress = result.candidates.isEmpty()
        if (result.candidates.size == 1) {
          // Jediný nález není co vybírat — formulář ho rovnou použije a jen to oznámí
          // (store_location_found_from_address ve StoreFormScreen).
          geocodeCandidates = emptyList()
          val candidate = result.candidates.single()
          autoCandidate = if (silent) candidate else null
          if (silent) {
            usePoint(candidate)
            openMapIfAllowed()
          } else selectCandidate(candidate)
        } else if (result.candidates.isNotEmpty()) {
          geocodeCandidates = result.candidates
          // Nový seznam kandidátů znamená novou volbu — dosavadní bod se musí zahodit, jinak
          // by submit() uložil souřadnice i osmRef kandidáta k PŘEDCHOZÍ adrese. Prázdný
          // seznam a chyba bod naopak zachovají (docs/overeni-zadavani-obchodu.md).
          selectedCandidate = null
          manualLat = null
          manualLon = null
        } else {
          geocodeCandidates = emptyList()
          // Automatické dohledání při psaní adresy je u prázdného výsledku TICHÉ: obchod jde
          // uložit i bez souřadnic (docs/datovy-model.md), takže to není chyba.
          if (result.status != "OK") locationMessage = UiText.Res(R.string.store_location_unavailable)
          else if (result.areas.isNotEmpty()) {
            geocodeAreas = result.areas
            result.areas.singleOrNull()?.let {
              if (silent) {
                mapFocus = it
                openMapIfAllowed()
              } else focusArea(it)
            }
          }
          else if (!silent) locationMessage = UiText.Res(R.string.store_location_not_found)
        }
      } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
      } catch (e: Exception) {
        if (request == locationRequest) {
          geocodeCandidates = emptyList()
          locationMessage = UiText.Res(R.string.store_location_not_found)
        }
      } finally {
        if (request == locationRequest) geocoding = false
      }
    }
  }

  fun selectCandidate(candidate: GeocodeCandidate) {
    showMap = true
    usePoint(candidate)
    fillAddress(candidate.lat, candidate.lon, false)
  }

  /**
   * Jen bod, jeho `osmRef` a země. Automatický nález adresu NEDOPLŇUJE: text z OSM, který si
   * nikdo nevyžádal, by se uložil jako vlastní data (`dataOrigin` OWN, docs/datovy-model.md).
   */
  private fun usePoint(candidate: GeocodeCandidate) {
    adoptCountry(candidate.country)
    selectedCandidate = candidate
    manualLat = null
    manualLon = null
  }

  /** Klik/přetažení značky na mapě (LocationMap, editable) — ruční bod, ne kandidát z geokódování. */
  fun onMapPointSelected(lat: Double, lon: Double) {
    // Naplánované automatické hledání by přepsalo rozhodnutí uživatele.
    geocodeJob?.cancel()
    leaveAreas()
    selectedCandidate = null
    manualLat = lat
    manualLon = lon
    fillAddress(lat, lon, !keepAddress)
  }

  /**
   * Lístek se bere HNED, ne až v [fillAddress] — čekání na GPS trvá a uživatel mezitím může
   * stisknout "Najít souřadnice"; opožděná poloha by pak novější hledání přebila. Obrazovka
   * volá [beginLocating] před zjišťováním polohy a číslo předá zpět do [useMyLocation].
   */
  fun beginLocating(): Int {
    geocodeJob?.cancel()
    geocoding = false
    locating = true
    locationMessage = null
    return ++locationRequest
  }

  /** Poloha se nezjistila (odmítnuté oprávnění, prázdný fix) — spinner nesmí zůstat viset. */
  fun cancelLocating(request: Int) {
    if (request != locationRequest) return
    locating = false
    // Hledání podle adresy ustoupilo GPS, bez ní se dokončí.
    scheduleGeocode()
  }

  fun useMyLocation(lat: Double, lon: Double, request: Int) {
    if (request != locationRequest) return
    showMap = true
    // Syrová hodnota schválně: manualLat/Lon je souřadnice PROVOZOVNY (uloží se do
    // core.store), zaokrouhlení by ji degradovalo. Pro Nominatim zaokrouhluje server
    // (GeocodingService.reverseGeocode, docs/soukromi.md).
    manualLat = lat
    manualLon = lon
    selectedCandidate = null
    leaveAreas()
    fillAddress(lat, lon, false)
  }

  private fun fillAddress(lat: Double, lon: Double, replace: Boolean) {
    val request = ++locationRequest
    locationJob?.cancel()
    val oldStreet = street
    val oldCity = city
    val oldPostalCode = postalCode
    locating = true
    geocoding = false
    locationMessage = null
    locationJob = viewModelScope.launch {
      try {
        val result = graphQlClient.reverseGeocode(lat, lon)
        if (request != locationRequest) return@launch
        // Výpadek Nominatimu není "tady žádná adresa není" — pole zůstanou, jak jsou, jinak by
        // klepnutí do mapy smazalo adresu vyplněnou ručně nebo převzatou z OpenStreetMap.
        if (result.status != "OK") {
          geocodeAttribution = result.attribution
          locationMessage = UiText.Res(R.string.store_location_unavailable)
          return@launch
        }
        // Pole, které uživatel mezitím přepsal, zůstává jeho. Při replace (klik do mapy =
        // celá adresa nového bodu) se chybějící část MAŽE — jinak by po ulici zbyl kus
        // předchozí adresy a vznikla by smíchaná, ale zdánlivě platná adresa.
        fun merged(current: String, old: String, incoming: String?): String = when {
          current != old -> current
          replace -> incoming.orEmpty()
          current.isBlank() -> incoming ?: current
          else -> current
        }
        street = merged(street, oldStreet, result.street)
        city = merged(city, oldCity, result.city)
        postalCode = merged(postalCode, oldPostalCode, result.postalCode)
        adoptCountry(result.country)
        geocodeAttribution = result.attribution
        if (result.street.isNullOrBlank() && result.city.isNullOrBlank() && result.postalCode.isNullOrBlank())
          locationMessage = UiText.Res(R.string.store_location_not_found)
        scheduleSimilarCheck()
      } catch (e: kotlinx.coroutines.CancellationException) {
        throw e
      } catch (e: Exception) {
        if (request == locationRequest) locationMessage = UiText.Res(R.string.store_location_not_found)
      } finally {
        if (request == locationRequest) locating = false
      }
    }
  }

  fun submit() {
    if (!isStoreFormValid(name, city) || !isIcoShapeValid(ico, country) || !isUrlShapeValid(url)) return
    saving = true
    saveError = null
    duplicateStoreId = null
    val lat = selectedCandidate?.lat ?: manualLat
    val lon = selectedCandidate?.lon ?: manualLon
    // geoSource je původ BODU, dataOrigin původ TEXTU (docs/datovy-model.md, pravidlo 1) —
    // u převzaté provozovny může uživatel bod posunout na mapě; pak je bod jeho (COMMUNITY),
    // i když název a adresa zůstávají z OSM. osmRef u OSM_DERIVED vždy ukazuje na obchod, ne
    // na geokódovaný bod, jinak by se značka původu odkazovala na cizí záznam.
    val osm = osmCandidate
    val pointFromOsm = selectedCandidate != null ||
      (osm != null && manualLat == osm.lat && manualLon == osm.lon)
    val geoSource = if (pointFromOsm) "OSM" else if (lat != null) "COMMUNITY" else null
    val osmRef = osm?.osmRef ?: selectedCandidate?.osmRef
    // OSM_DERIVED jen u provozovny převzaté z nabídky — u pouhého geokódování adresy pochází
    // z OpenStreetMap bod, ne text, a značka původu se nedává (docs/datovy-model.md, pravidlo 1).
    val dataOrigin = if (osmCandidate != null) "OSM_DERIVED" else null

    viewModelScope.launch {
      try {
        created = if (isEditing) {
          val input = UpdateStoreInput(
            name = name.trim(),
            chainId = chainId,
            clearChain = chainId == null,
            street = street.trim().ifBlank { null },
            clearStreet = street.trim().isEmpty(),
            city = city.trim(),
            postalCode = postalCode.trim().ifBlank { null },
            clearPostalCode = postalCode.trim().isEmpty(),
            // country jde na rozdíl od zbytku patche rovnou do globální provozovny, gatováno
            // důvěrou autora (docs/lokalizace.md, "Country selector v UI") — server sám pozná
            // no-op podle rovnosti s aktuální hodnotou.
            country = country,
            ico = ico.trim().ifBlank { null },
            clearIco = ico.trim().isEmpty(),
            lat = lat,
            lon = lon,
            geoSource = geoSource,
            osmRef = osmRef,
            url = url.trim().ifBlank { null },
            clearUrl = url.trim().isEmpty(),
          )
          graphQlClient.updateStore(editingStoreId!!, input)
        } else {
          val input = CreateStoreInput(
            name = name.trim(),
            chainId = chainId,
            street = street.trim().ifBlank { null },
            city = city.trim(),
            postalCode = postalCode.trim().ifBlank { null },
            country = country,
            ico = ico.trim().ifBlank { null },
            lat = lat,
            lon = lon,
            geoSource = geoSource,
            osmRef = osmRef,
            dataOrigin = dataOrigin,
            url = url.trim().ifBlank { null },
          )
          graphQlClient.createStore(input)
        }
      } catch (e: Exception) {
        saveError = e.toUiText()
        // Sražený obchod v katalogu už je — nabídnout ho je užitečnější než chybová hláška,
        // po které uživatel neví, co dál (server ho posílá v extensions.existingId).
        duplicateStoreId = (e as? GraphQlAppException)?.takeIf { it.code == "DUPLICATE_STORE" }?.existingId
      } finally {
        saving = false
      }
    }
  }

  /** "Tenhle obchod už známe — použít ho": načte existující provozovnu a vrátí ji volajícímu. */
  fun useDuplicateStore() {
    val id = duplicateStoreId ?: return
    loadingDuplicate = true
    viewModelScope.launch {
      try {
        val existing = graphQlClient.storeById(id)
        duplicateStoreId = null
        if (existing != null) {
          saveError = null
          created = existing
        } else {
          // PENDING obchod jiného autora (docs/reputace.md) — viditelný jen jemu. Tichý klik
          // by vypadal jako nefunkční tlačítko.
          saveError = UiText.Res(R.string.store_form_existing_store_pending)
        }
      } catch (e: Exception) {
        saveError = e.toUiText()
      } finally {
        loadingDuplicate = false
      }
    }
  }
}
