package cz.kvalitacena.ui.product

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenu
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ExposedDropdownMenuAnchorType
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import coil3.compose.AsyncImage
import cz.kvalitacena.AppContainer
import cz.kvalitacena.R
import cz.kvalitacena.network.ProductSummary
import cz.kvalitacena.ui.common.NavigationResults
import cz.kvalitacena.ui.common.PhotoSlot
import cz.kvalitacena.ui.common.SearchableDropdown
import cz.kvalitacena.ui.common.SingleLineTextField
import cz.kvalitacena.ui.common.StorePicker
import cz.kvalitacena.ui.common.categoryChoicesFor
import cz.kvalitacena.ui.common.isReceiptItem
import cz.kvalitacena.ui.common.netContentUomLabel
import cz.kvalitacena.ui.common.openUrl
import cz.kvalitacena.ui.common.rememberMoneyFormatter
import cz.kvalitacena.ui.common.rememberNetContentLabeler
import cz.kvalitacena.ui.navigation.LocalNavigationExitGuard
import cz.kvalitacena.ui.navigation.ReportUnsavedChanges
import cz.kvalitacena.ui.theme.Spacing

/**
 * Založení zboží — nejdřív nabídne podobné existující položky (i bezkódové druhové, viz
 * ProductFormViewModel), teprve když se mezi nimi nic nehodí, jde založit nové. `barcode` je
 * naskenovaný kód, který se v katalogu nenašel (viz PriceEntryScreen), nebo EAN z řádku
 * účtenky (ReceiptDetailScreen), předvyplní pole kódu; `null` zakládá bezkódovou druhovou
 * položku (ze záložky Hledat, viz SearchScreen). Když kód v katalogu už nějaké zboží má,
 * nabídne ho formulář k použití nad ostatními poli.
 *
 * `onCreated` (výchozí = zavolá `onDone`) odlišuje úspěch od zrušení — SearchScreen ho
 * přepisuje, ať po založení naskočí rovnou na zápis ceny nového zboží, místo aby se appka jen
 * vrátila zpět (`onDone` zůstává čisté "zrušit"/zavřít, stejné jako dřív).
 *
 * Se zadaným [productId] přejde do režimu editace existujícího zboží — používá ji
 * ProductDetailScreen (`onDone` po uložení). V editaci appka skryje návrhy podobných položek
 * a fotoslots (fotky se spravují v galerii na detailu) a čárový kód je jen ke čtení.
 */
@Composable
fun ProductFormScreen(
  barcode: String?,
  productId: String? = null,
  onDone: () -> Unit,
  onAddStore: () -> Unit = {},
  onCreated: (productId: String) -> Unit = { onDone() },
  onScanCode: () -> Unit = {},
  initialName: String? = null,
  initialStoreId: String? = null,
  receiptLineId: String? = null,
) {
  val viewModel: ProductFormViewModel = viewModel(
    factory = viewModelFactory {
      initializer {
        ProductFormViewModel(
          AppContainer.graphQlClient,
          barcode,
          AppContainer.countryStore,
          AppContainer.networkCountry::current,
          AppContainer.lastStoreStore,
          productId,
          initialName,
          initialStoreId,
          receiptLineId,
        )
      }
    },
  )
  var formDirty by rememberSaveable { mutableStateOf(false) }
  val exitGuard = LocalNavigationExitGuard.current
  ReportUnsavedChanges(formDirty && viewModel.created == null)

  LaunchedEffect(viewModel.created) {
    viewModel.created?.let {
      formDirty = false
      if (viewModel.isEditing) {
        NavigationResults.updatedProduct = it
        onDone()
      } else {
        NavigationResults.newProduct = it
        NavigationResults.newProductCreated = !viewModel.usingExisting
        NavigationResults.productAlias = if (viewModel.usingExisting) viewModel.matchedAlias else null
        onCreated(it.id)
      }
    }
  }

  val context = LocalContext.current
  val isLoggedIn by AppContainer.authRepository.isLoggedIn.collectAsState()

  LaunchedEffect(Unit) {
    NavigationResults.newStore?.let {
      viewModel.onNewStoreCreated(it)
      NavigationResults.newStore = null
    }
    NavigationResults.scannedCode?.let {
      formDirty = true
      viewModel.onCodeScanned(it)
      NavigationResults.scannedCode = null
    }
  }

  if (viewModel.loadingExisting) {
    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
    return
  }

  Column(modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(Spacing.lg)) {
    Text(
      stringResource(if (viewModel.isEditing) R.string.product_form_edit_title else R.string.product_form_title),
      style = MaterialTheme.typography.headlineSmall,
    )
    Gap()

    if (!viewModel.isEditing && viewModel.code.isBlank()) {
      Text(
        stringResource(R.string.product_form_store_first_hint),
        style = MaterialTheme.typography.bodyMedium,
      )
      StorePicker(
        query = viewModel.storeQuery,
        onQueryChange = { formDirty = true; viewModel.onStoreQueryChange(it) },
        suggestions = viewModel.storeSuggestions,
        searching = viewModel.storeSearching,
        selectedStoreId = viewModel.selectedStore?.id,
        onSelect = { formDirty = true; viewModel.onStoreSelected(it) },
        onAddNew = onAddStore,
        isLoggedIn = isLoggedIn,
        homeCountry = AppContainer.countryStore.country,
        modifier = Modifier.fillMaxWidth(),
      )
      Gap()
    }

    // ODbL vyžaduje, aby appka u převzatých dat vždy uvedla zdroj (docs/datovy-model.md) —
    // celá karta je klikací na candidate.sourceUrl, stejný vzor jako ExternalLinkRow v detailu.
    viewModel.offCandidate?.let { candidate ->
      OutlinedButton(
        onClick = { openUrl(context, candidate.sourceUrl) },
        modifier = Modifier.fillMaxWidth().padding(vertical = Spacing.xs),
      ) {
        Row(
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(Spacing.sm),
          modifier = Modifier.fillMaxWidth(),
        ) {
          candidate.image?.let { image ->
            AsyncImage(
              model = image.thumbnailUrl,
              contentDescription = candidate.name,
              modifier = Modifier.size(40.dp).clip(RoundedCornerShape(4.dp)),
              contentScale = ContentScale.Crop,
            )
          }
          Column {
            Text(stringResource(R.string.product_form_off_banner_title), style = MaterialTheme.typography.bodyMedium)
            Text(candidate.attribution, style = MaterialTheme.typography.bodySmall)
          }
        }
      }
      Gap()
    }

    val genericTag = stringResource(R.string.product_form_generic_tag)
    val receiptItemTag = stringResource(R.string.product_form_receipt_item_tag)
    val unconfirmedTag = stringResource(R.string.product_form_unconfirmed_tag)
    val chainScope = stringResource(R.string.product_form_chain_scope)
    val storeScope = stringResource(R.string.product_form_store_scope)
    // Gramáž patří i sem: duplicity u bezkódového zboží vznikají hlavně tím, že v nabídce
    // podobných položek nejde 0,5 l odlišit od 1,5 l (ui/common/NetContent.kt).
    val netContentLabeler = rememberNetContentLabeler()
    val summaryLabel: (ProductSummary) -> String = { summary ->
      // Zboží z účtenky je taky druhová položka, ale bez ověřených náležitostí — má vlastní značku.
      val kind = when {
        summary.isReceiptItem -> " ($receiptItemTag)"
        summary.isGeneric -> " ($genericTag)"
        else -> ""
      }
      val unconfirmed = if (summary.status == "DRAFT") " ($unconfirmedTag)" else ""
      val brand = summary.brand?.name?.let { "$it · " } ?: ""
      val netContent = netContentLabeler(
        summary.netContentValue,
        summary.netContentUom,
        summary.isVariableWeight,
      )?.let { " · $it" }.orEmpty()
      val scope = when (summary.catalogScope) {
        "CHAIN" -> summary.scopeChain?.name?.let { " · $chainScope: $it" }.orEmpty()
        "STORE" -> summary.scopeStore?.name?.let { " · $storeScope: $it" }.orEmpty()
        else -> ""
      }
      "${summary.name}$kind$unconfirmed — $brand${summary.category.name}$netContent$scope"
    }

    // Kód (typicky EAN z řádku účtenky) už v katalogu nějaké zboží má — nové se stejným kódem
    // server nezaloží (DUPLICATE_PRODUCT_CODE), proto nabídka stojí nad formulářem a vzhledem
    // odpovídá nabídce obchodu níž. Po klepnutí se vrací jako existující, ne nově založené
    // (NavigationResults.newProductCreated = false), takže řádek účtenky se jen spáruje.
    viewModel.existingForCode?.let { existing ->
      Text(
        stringResource(R.string.product_form_existing_by_code_title),
        style = MaterialTheme.typography.titleSmall,
      )
      OutlinedButton(
        onClick = { viewModel.useExistingByCode() },
        enabled = !viewModel.saving,
        modifier = Modifier.fillMaxWidth().padding(vertical = Spacing.xs),
      ) {
        Text(summaryLabel(existing), style = MaterialTheme.typography.bodyMedium)
      }
      Text(
        stringResource(R.string.product_form_existing_by_code_hint),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
      Gap()
    }

    // Nabídka obchodu se ukáže JEŠTĚ NEŽ uživatel začne psát — u bezkódového zboží vznikají
    // duplicity hlavně tím, že člověk nevidí, co v obchodě už je, a název si vymyslí
    // (docs/reputace.md, "Zboží bez čárového kódu"). Dropdown níž se otevře až při psaní,
    // proto samostatný seznam, ne jen jeho naplnění.
    if (viewModel.browsingStoreOffer && viewModel.suggestions.isNotEmpty()) {
      Text(
        stringResource(R.string.product_form_store_offer_title),
        style = MaterialTheme.typography.titleSmall,
      )
      viewModel.suggestions.forEach { summary ->
        OutlinedButton(
          onClick = { viewModel.useExisting(summary) },
          modifier = Modifier.fillMaxWidth().padding(vertical = Spacing.xs),
        ) {
          Text(summaryLabel(summary), style = MaterialTheme.typography.bodyMedium)
        }
      }
      Gap()
    }

    SearchableDropdown(
      query = viewModel.name,
      onQueryChange = { formDirty = true; viewModel.onNameChange(it) },
      suggestions = viewModel.suggestions,
      onSelect = { viewModel.useExisting(it) },
      itemLabel = summaryLabel,
      // Popisek nese jazyk: pole "Název" je VŽDY v jazyce appky (docs/lokalizace.md), takže
      // do něj nikdy nespadne cizojazyčný název z OFF — ten se ukáže v upozornění a v sekci
      // ostatních jazyků níž.
      label = stringResource(
        R.string.product_form_name_label_with_lang,
        stringResource(R.string.product_form_name_label),
        langName(viewModel.nameLang),
      ),
      loading = viewModel.suggestionsLoading,
      modifier = Modifier.fillMaxWidth(),
    )
    if (viewModel.suggestions.isNotEmpty() && !viewModel.browsingStoreOffer) {
      Text(
        stringResource(R.string.product_form_suggestions_hint),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
    }
    // Text i barva jdou ze stejné podmínky jako validace (nameHint): „nepovinné" se ukáže jen
    // tam, kde formulář bez názvu v jazyce appky opravdu jde uložit. Tlačítko text zkopíruje
    // do pole, kde ho uživatel jen upraví.
    when (val hint = viewModel.nameHint) {
      is NameHint.Foreign -> {
        Text(
          stringResource(
            if (hint.optional) R.string.product_form_foreign_name_warning
            else R.string.product_form_foreign_name_required,
            langName(hint.lang),
            hint.name,
          ),
          style = MaterialTheme.typography.bodySmall,
          color = if (hint.optional) MaterialTheme.colorScheme.onSurfaceVariant
          else MaterialTheme.colorScheme.error,
        )
        TextButton(onClick = { formDirty = true; viewModel.copyForeignName() }) {
          Text(stringResource(R.string.product_form_copy_foreign_name, langName(hint.lang)))
        }
      }
      NameHint.CopiedUnchanged -> Text(
        stringResource(R.string.product_form_copied_name_unchanged),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.error,
      )
      null -> {}
    }
    Gap()

    TextButton(onClick = { viewModel.toggleOtherNames() }) {
      Text(
        stringResource(
          if (viewModel.otherNamesExpanded) R.string.product_form_other_names_hide
          else R.string.product_form_other_names_show,
        ),
      )
    }
    if (viewModel.otherNamesExpanded) {
      Text(
        stringResource(R.string.product_form_other_names_hint),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
      // Jazyk zvolené země jde první a sám o sobě — kdo má appku česky a nakupuje na Slovensku,
      // opisuje z obalu slovenský název. Zbylé jazyky jsou za druhým rozkliknutím, ať formulář
      // nezačíná čtyřmi prázdnými poli, která nikdo nevyplní.
      viewModel.countryLang?.let { lang -> OtherNameField(viewModel, lang) { formDirty = true } }
      TextButton(onClick = { viewModel.toggleMoreLangs() }) {
        Text(
          stringResource(
            if (viewModel.moreLangsExpanded) R.string.product_form_other_names_more_hide
            else R.string.product_form_other_names_more_show,
          ),
        )
      }
      if (viewModel.moreLangsExpanded) {
        viewModel.moreLangs.forEach { lang -> OtherNameField(viewModel, lang) { formDirty = true } }
      }
    }
    Gap()

    // LocalConfiguration.current.locales[0], ne Locale.getDefault() — appka může jazyk
    // přepnout za běhu (docs/lokalizace.md), stejný důvod jako RelativeDate.kt/Money.kt.
    val locale = LocalConfiguration.current.locales[0]
    val categoryChoices = remember(viewModel.categories, viewModel.categoryQuery, locale) {
      categoryChoicesFor(viewModel.categoryQuery, viewModel.categories, locale)
    }
    SearchableDropdown(
      query = viewModel.categoryQuery,
      onQueryChange = { formDirty = true; viewModel.onCategoryQueryChange(it) },
      suggestions = categoryChoices,
      onSelect = { formDirty = true; viewModel.onCategoryChosen(it.category) },
      itemLabel = { it.label },
      label = stringResource(R.string.product_form_category_label),
      modifier = Modifier.fillMaxWidth(),
    )
    if (viewModel.categorySuggested) SuggestedHint(stringResource(R.string.product_form_category_suggested))
    Gap()

    SingleLineTextField(
      value = viewModel.brandName,
      onValueChange = { formDirty = true; viewModel.brandName = it },
      label = stringResource(R.string.product_form_brand_label),
      modifier = Modifier.fillMaxWidth(),
    )
    Gap()

    // Váhové zboží stojí NAD gramáží a skryje ji celou: server u něj net_content_base vždy
    // nastaví na 1 (NetContentCalculator vrací 1 ještě před kontrolou jednotky) a za kg/l/kus se
    // cena označuje až při zápisu ceny (QuantityBasis). Ptát se tu na jednotku i číslo by byly
    // dvě otázky, na jejichž odpovědi se nikdo nikdy nepodívá.
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
      Text(
        stringResource(R.string.product_form_variable_weight_label),
        style = MaterialTheme.typography.bodyMedium,
        modifier = Modifier.weight(1f),
      )
      Switch(checked = viewModel.isVariableWeight, onCheckedChange = { formDirty = true; viewModel.onVariableWeightChosen(it) })
    }
    Text(
      stringResource(R.string.product_form_variable_weight_hint),
      style = MaterialTheme.typography.bodySmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    Gap()

    if (!viewModel.isVariableWeight) {
      // Jednotka jde PŘED číslo, protože se v tom pořadí i zadává: uživatel vybere „g" a opíše
      // z obalu 60. Prázdná volba („—") je zároveň jediný způsob, jak říct „cena platí za celé
      // balení" — dřívější volba Kus/Hmotnost/Objem byla jen jiný převlek téhož a nutila
      // odpovídat na otázku, na kterou u rohlíku odpověď není. Přepočet na kg/l dělá server
      // (net_content_base), do formuláře se nikdy nevrací přepočtená hodnota.
      Row(verticalAlignment = Alignment.Top, modifier = Modifier.fillMaxWidth()) {
        NetContentUomDropdown(
          selected = viewModel.netContentUom,
          onSelect = { formDirty = true; viewModel.onNetContentUomChosen(it) },
          // Širší než jen na „g"/„ml" — vejde se i popisek prázdné volby („nevyplněno").
          modifier = Modifier.width(160.dp),
        )
        if (viewModel.netContentUom != null) {
          SingleLineTextField(
            value = viewModel.netContentValue,
            onValueChange = { input -> if (input.matches(Regex("^\\d*[.,]?\\d*$"))) { formDirty = true; viewModel.onNetContentValueChosen(input) } },
            label = stringResource(R.string.product_form_net_content_label),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
            modifier = Modifier.padding(start = Spacing.sm).weight(1f),
          )
        }
      }
      if (viewModel.netContentUom == null) {
        Text(
          stringResource(R.string.product_form_net_content_none_hint),
          style = MaterialTheme.typography.bodySmall,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
      } else if (viewModel.netContentUomSuggested) {
        SuggestedHint(stringResource(R.string.product_form_unit_suggested))
      }
      Gap()
    }

    SingleLineTextField(
      value = viewModel.piecesInPack,
      onValueChange = { input -> if (input.all(Char::isDigit)) { formDirty = true; viewModel.piecesInPack = input } },
      label = stringResource(R.string.product_form_pieces_in_pack_label),
      keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
      modifier = Modifier.fillMaxWidth(),
    )
    Gap()

    HorizontalDivider()
    Gap()

    SingleLineTextField(
      value = viewModel.code,
      onValueChange = { formDirty = true; viewModel.code = it },
      label = stringResource(R.string.product_form_code_label),
      readOnly = viewModel.isEditing,
      keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
      // Opisovat 13 číslic z obalu je zdroj překlepů — prázdné pole nabídne sken fotoaparátem
      // (ScanScreen v režimu „vrátit kód", ROUTE_SCAN_CODE).
      trailingIcon = if (!viewModel.isEditing && viewModel.code.isBlank()) {
        {
          IconButton(onClick = onScanCode) {
            Icon(
              painter = painterResource(R.drawable.ic_tab_scan),
              contentDescription = stringResource(R.string.product_form_scan_code),
            )
          }
        }
      } else {
        null
      },
      modifier = Modifier.fillMaxWidth(),
    )
    Text(
      if (viewModel.isEditing) {
        stringResource(R.string.product_form_code_read_only_hint)
      } else {
        stringResource(R.string.product_form_code_hint, rememberMoneyFormatter("CZK").format(45))
      },
      style = MaterialTheme.typography.bodySmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    Gap()

    if (!viewModel.isEditing) {
      // Obě fotky se ukládají s jazykem obalu (= jazyk appky). U etikety je to podstata věci —
      // je to fotka TEXTU složení (docs/lokalizace.md, docs/ai.md).
      PhotoSlot(
        label = stringResource(
          R.string.product_form_item_photo_label_with_lang,
          stringResource(R.string.product_form_item_photo_label),
          langName(viewModel.nameLang),
        ),
        onUriChange = { formDirty = true; viewModel.itemPhotoUri = it },
        modifier = Modifier.fillMaxWidth(),
      )
      Gap()
      PhotoSlot(
        label = stringResource(
          R.string.product_form_label_photo_label_with_lang,
          stringResource(R.string.product_form_label_photo_label),
          langName(viewModel.nameLang),
        ),
        onUriChange = { formDirty = true; viewModel.labelPhotoUri = it },
        modifier = Modifier.fillMaxWidth(),
      )
      Gap()
    }

    viewModel.saveError?.let {
      Text(it.asString(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
      Gap()
    }
    if (viewModel.saving && (viewModel.itemPhotoUri != null || viewModel.labelPhotoUri != null)) {
      Text(
        stringResource(R.string.product_form_uploading_photos),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
      Gap()
    }
    if (viewModel.photoUploadFailed) {
      Text(
        stringResource(R.string.product_form_photo_upload_failed_warning),
        color = MaterialTheme.colorScheme.error,
        style = MaterialTheme.typography.bodySmall,
      )
      Gap()
    }

    Button(
      onClick = { viewModel.submit(context) },
      enabled = viewModel.canSubmit,
      modifier = Modifier.fillMaxWidth(),
    ) {
      if (viewModel.saving) {
        CircularProgressIndicator(modifier = Modifier.size(20.dp))
      } else {
        Text(stringResource(if (viewModel.isEditing) R.string.product_form_submit_edit else R.string.product_form_submit))
      }
    }
    Gap()
    OutlinedButton(
      onClick = { exitGuard.requestNavigation(onDone) },
      enabled = !viewModel.saving,
      modifier = Modifier.fillMaxWidth(),
    ) {
      Text(
        stringResource(
          if (viewModel.isEditing) R.string.common_cancel else R.string.product_form_back_without_creating,
        ),
      )
    }
  }
}

@Composable
private fun Gap() {
  androidx.compose.foundation.layout.Spacer(modifier = Modifier.height(Spacing.md))
}

/** Jedno pole názvu v dalším jazyce — stejné pro jazyk země i pro jazyky za „Další jazyky". */
@Composable
private fun OtherNameField(viewModel: ProductFormViewModel, lang: String, onEdit: () -> Unit) {
  OutlinedTextField(
    value = viewModel.otherNames[lang].orEmpty(),
    onValueChange = { onEdit(); viewModel.onOtherNameChange(lang, it) },
    label = { Text(langName(lang)) },
    singleLine = true,
    modifier = Modifier.fillMaxWidth(),
  )
}

/**
 * Jednotka, ve které se zadává gramáž/objem, a zároveň jediná otázka na základní jednotku:
 * z g/kg vyjde MASS, z ml/l VOLUME ([unitBaseForUom]) a prázdná volba znamená „cena platí za
 * balení". Nabídka musí sedět na serverovém `NetContentCalculator`, jinak by uložení skončilo
 * chybou UOM_MISMATCH.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NetContentUomDropdown(
  selected: String?,
  onSelect: (String?) -> Unit,
  modifier: Modifier = Modifier,
) {
  var expanded by remember { mutableStateOf(false) }

  ExposedDropdownMenuBox(
    expanded = expanded,
    onExpandedChange = { expanded = it },
    modifier = modifier,
  ) {
    SingleLineTextField(
      value = netContentUomLabel(selected),
      onValueChange = {},
      readOnly = true,
      label = stringResource(R.string.product_form_net_content_uom_label),
      trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
      modifier = Modifier.menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable).fillMaxWidth(),
    )
    ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
      (listOf(null) + NET_CONTENT_UOM_CHOICES).forEach { value ->
        DropdownMenuItem(
          text = { Text(netContentUomLabel(value)) },
          onClick = {
            onSelect(value)
            expanded = false
          },
        )
      }
    }
  }
}

/**
 * Jméno jazyka pro popisky a upozornění ("česky", "německy") — přes `values/` resources, takže
 * se překládá stejně jako zbytek appky (docs/lokalizace.md). Neznámý kód se ukáže tak, jak
 * přišel; nastat může jen u dat ze serveru, ne u jazyků appky.
 */
@Composable
private fun langName(lang: String): String = when (lang) {
  "cs" -> stringResource(R.string.lang_cs)
  "sk" -> stringResource(R.string.lang_sk)
  "en" -> stringResource(R.string.lang_en)
  "pl" -> stringResource(R.string.lang_pl)
  "de" -> stringResource(R.string.lang_de)
  else -> lang
}

/**
 * Poznámka pod polem, které předvyplnil lokální model podle názvu z účtenky (docs/ai.md,
 * „Návrh kategorie a jednotky") — model nikdy nerozhoduje, uživatel má vědět, že jde
 * o návrh ke kontrole. Po vlastní volbě zmizí.
 */
@Composable
private fun SuggestedHint(text: String) {
  Text(
    text,
    style = MaterialTheme.typography.bodySmall,
    color = MaterialTheme.colorScheme.tertiary,
    modifier = Modifier.padding(top = Spacing.xs),
  )
}

