package cz.kvalitacena.ui.receipt.detail

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.FilterChip
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import coil3.compose.AsyncImage
import cz.kvalitacena.AppContainer
import cz.kvalitacena.R
import cz.kvalitacena.network.ProductNotice
import cz.kvalitacena.network.ProductSummary
import cz.kvalitacena.network.Receipt
import cz.kvalitacena.network.ReceiptLine
import cz.kvalitacena.ui.common.NavigationResults
import cz.kvalitacena.ui.common.NoticeIcon
import cz.kvalitacena.ui.common.NoticeSummaryRow
import cz.kvalitacena.ui.common.NoticeTone
import cz.kvalitacena.ui.common.ReceiptNoticeSummary
import cz.kvalitacena.ui.common.mostSevere
import cz.kvalitacena.ui.common.noticeColors
import cz.kvalitacena.ui.common.receiptNoticeSummary
import cz.kvalitacena.ui.common.tone
import cz.kvalitacena.ui.common.ReceiptItemBadge
import cz.kvalitacena.ui.common.StorePicker
import cz.kvalitacena.ui.common.ZoomableImage
import cz.kvalitacena.ui.common.globalGtinOrNull
import cz.kvalitacena.ui.common.isReceiptItem
import cz.kvalitacena.ui.receipt.ReceiptMoney
import cz.kvalitacena.ui.receipt.hasCurrencyMismatch
import cz.kvalitacena.ui.receipt.isCurrencyAssumed
import cz.kvalitacena.ui.receipt.rememberReceiptMoney
import cz.kvalitacena.ui.common.formatShortDate
import cz.kvalitacena.ui.common.rememberNetContentLabeler
import cz.kvalitacena.ui.common.storeLabel
import cz.kvalitacena.ui.common.OfflineBanner
import cz.kvalitacena.ui.receipt.ReceiptLoginRequired
import cz.kvalitacena.ui.common.StateMessage
import cz.kvalitacena.ui.receipt.formatReceiptDateTime
import cz.kvalitacena.ui.receipt.processingStatusExplanation
import cz.kvalitacena.ui.receipt.processingStatusLabel
import cz.kvalitacena.ui.receipt.receiptStorePrefill
import cz.kvalitacena.ui.theme.Spacing
import java.text.NumberFormat
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.ZoneOffset
import kotlin.math.abs

/** Rozměr náhledu dílu účtenky v řádku obrázků — rozměr komponenty, ne rozestup (docs/design.md). */
private val THUMB_WIDTH = 72.dp
private val THUMB_HEIGHT = 96.dp

/**
 * Detail účtenky: hlavička s obchodem a datem nákupu (obojí se stane údajem všech cen
 * z účtenky), řádky se stavem párování a akcemi, zveřejnění vybraných řádků — i nespárovaných,
 * ty se zapíšou na „zboží z účtenky" — a náhled obrázků, dokud je server nesmaže
 * (docs/soukromi.md, „Účtenky" — 30 dní od zpracování). Nesedí-li kontrolní součet, nad
 * seznamem je upozornění a podezřelé řádky jsou zvýrazněné ([SumWarningCard], [needsCheck]).
 *
 * Ťuknutí na řádek otevře spodní panel ([ReceiptLineSheet]) s tím, co řádek potřebuje — hledání
 * zboží, potvrzení návrhu, nebo ignorování; průvodce „Doplnit nerozpoznané" jím projde jen
 * řádky, na které appka sama nestačí (`guideQueue`). Menu tří teček zůstává jako zkratka.
 *
 * `onCreateProduct` dostane id řádku (formulář si podle něj stáhne předvyplnění kategorie
 * a gramáže), čitelný název řádku ([shownLabel] — `labelDisplay`, u starších
 * účtenek syrový tisk) a EAN (`barcode`), ale jen globální GTIN ([globalGtinOrNull]) —
 * `internalCode` bývá i vnitroobchodní kód řetězce nebo kód váhové etikety, který by se jinak
 * uložil jako čárový kód cizího zboží. Přednost má EAN, který uživatel zadal nebo naskenoval
 * v hledání u řádku (`onScanCode` → ROUTE_SCAN_CODE, výsledek přes
 * `NavigationResults.scannedCode`).
 */
@Composable
fun ReceiptDetailScreen(
  receiptId: String,
  onCreateProduct: (lineId: String, name: String, barcode: String?, storeId: String?) -> Unit,
  onScanCode: () -> Unit,
  onAddStore: () -> Unit,
  onProductClick: (String) -> Unit,
  onRescan: () -> Unit,
  onDeleted: () -> Unit,
  onOpenAccount: () -> Unit,
) {
  val sessionKnown by AppContainer.authRepository.sessionKnown.collectAsState()
  val isLoggedIn by AppContainer.authRepository.isLoggedIn.collectAsState()
  if (!sessionKnown) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
    return
  }
  if (!isLoggedIn) {
    ReceiptLoginRequired(onOpenAccount)
    return
  }

  val viewModel: ReceiptDetailViewModel = viewModel(
    factory = viewModelFactory {
      initializer {
        ReceiptDetailViewModel(
          receiptId, AppContainer.graphQlClient, AppContainer.mediaClient, AppContainer.networkMonitor.online,
          country = { AppContainer.countryStore.country },
          receiptPrefs = AppContainer.receiptPrefs,
        )
      }
    },
  )
  val online by AppContainer.networkMonitor.online.collectAsState()

  LaunchedEffect(Unit) {
    NavigationResults.newStore?.let {
      NavigationResults.newStore = null
      viewModel.onStoreCreated(it)
    }
    NavigationResults.newProduct?.let {
      NavigationResults.newProduct = null
      // Alias pro zápis ceny (PriceEntryScreen) tu nedává smysl — označení se učí z řádku.
      NavigationResults.productAlias = null
      viewModel.onProductFormResult(it.id, NavigationResults.newProductCreated)
    }
    NavigationResults.scannedCode?.let {
      NavigationResults.scannedCode = null
      viewModel.onScannedCode(it)
    }
  }
  LaunchedEffect(viewModel.deleted) {
    if (viewModel.deleted) onDeleted()
  }
  LaunchedEffect(online) {
    if (online && viewModel.error != null) viewModel.load()
  }

  val receipt = viewModel.receipt
  Column(Modifier.fillMaxSize()) {
    if (!online) OfflineBanner(stringResource(R.string.receipt_detail_offline))
    when {
      viewModel.loading && receipt == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        CircularProgressIndicator()
      }
      viewModel.notFound -> StateMessage(
        title = stringResource(R.string.receipt_detail_not_found_title),
        text = stringResource(R.string.receipt_detail_not_found_text),
      )
      receipt == null -> StateMessage(
        title = stringResource(if (online) R.string.receipts_error_title else R.string.receipts_offline_title),
        text = if (online) viewModel.error?.asString() else stringResource(R.string.receipt_detail_offline),
        actionLabel = stringResource(R.string.common_retry),
        onAction = viewModel::load,
      )
      else -> ReceiptContent(
        receipt = receipt,
        viewModel = viewModel,
        online = online,
        onCreateProduct = { line ->
          viewModel.startNewProduct(line)
          onCreateProduct(line.id, line.newProductName, globalGtinOrNull(line.internalCode), receipt.store?.id)
        },
        onAddStore = onAddStore,
        onProductClick = onProductClick,
        onRescan = onRescan,
        modifier = Modifier.weight(1f),
      )
    }
  }

  viewModel.sheetLine?.let { line ->
    ReceiptLineSheet(
      line = line,
      money = rememberReceiptMoney(receipt),
      viewModel = viewModel,
      onCreateProduct = {
        // EAN z hledání (naskenovaný z obalu) má přednost — účtenka sama EAN nenese.
        val code = viewModel.codeForNewProduct() ?: globalGtinOrNull(line.internalCode)
        viewModel.startNewProduct(line)
        onCreateProduct(line.id, line.newProductName, code, receipt?.store?.id)
      },
      onScanCode = onScanCode,
      onProductClick = onProductClick,
    )
  }
  viewModel.publishResult?.let { result ->
    AlertDialog(
      onDismissRequest = viewModel::dismissPublishResult,
      title = { Text(stringResource(R.string.receipt_confirm_result_title)) },
      text = {
        Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
          Text(stringResource(R.string.receipt_confirm_result_confirmed, result.published))
          if (result.asReceiptItems > 0) {
            Text(
              stringResource(R.string.receipt_confirm_result_receipt_items, result.asReceiptItems),
              style = MaterialTheme.typography.bodyMedium,
            )
            Text(
              stringResource(R.string.receipt_confirm_result_receipt_items_hint),
              style = MaterialTheme.typography.bodySmall,
              color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
          }
          if (result.skipped.isNotEmpty()) {
            Text(
              stringResource(R.string.receipt_confirm_result_skipped, result.skipped.size),
              style = MaterialTheme.typography.titleSmall,
            )
            result.skipped.forEach { line ->
              Text(
                "${line.shownLabel} — ${skipReasonText(line.skipReason)}",
                style = MaterialTheme.typography.bodySmall,
              )
            }
          }
        }
      },
      confirmButton = { TextButton(onClick = viewModel::dismissPublishResult) { Text(stringResource(R.string.common_ok)) } },
    )
  }
}

@Composable
private fun ReceiptContent(
  receipt: Receipt,
  viewModel: ReceiptDetailViewModel,
  online: Boolean,
  onCreateProduct: (ReceiptLine) -> Unit,
  onAddStore: () -> Unit,
  onProductClick: (String) -> Unit,
  onRescan: () -> Unit,
  modifier: Modifier = Modifier,
) {
  var confirmDelete by remember { mutableStateOf(false) }
  var zoomedPath by remember { mutableStateOf<String?>(null) }
  // Hotové a ignorované řádky jsou sbalené — zajímá to, co ještě potřebuje člověka.
  var expandedGroups by remember { mutableStateOf<Set<LineGroup>>(emptySet()) }
  val processed = receipt.processingStatus == "PROCESSED"
  val money = rememberReceiptMoney(receipt)
  val canPublish = processed && receipt.lines.any { it.isPublishable() }
  // Upozornění na součet patří k tomu, co se teprve zveřejní — nad hotovou účtenkou už nic neřídí.
  val warning = sumWarning(receipt).takeIf { canPublish }

  Column(modifier.fillMaxWidth()) {
    LazyColumn(
      Modifier.weight(1f).fillMaxWidth(),
      contentPadding = PaddingValues(Spacing.lg),
      verticalArrangement = Arrangement.spacedBy(Spacing.md),
    ) {
      item { HeaderCard(receipt, viewModel, online, onAddStore, onRescan) }
      if (receipt.imagePaths.isNotEmpty() || receipt.imagesDeletedAt != null) {
        item { ImagesRow(receipt, viewModel, onOpen = { zoomedPath = it }) }
      }
      viewModel.actionError?.let { message ->
        item { Text(message.asString(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
      }
      if (processed) {
        // Upozornění ke zboží z TOHOTO nákupu (datum a řetězec filtruje server) — nad položkami,
        // stažení z prodeje jmenovitě (docs/upozorneni.md, „Vazby").
        receiptNoticeSummary(receipt.lines)?.let { summary ->
          item(key = "notices") { ReceiptNoticeBanner(summary, onProductClick) }
        }
        item {
          Text(
            stringResource(R.string.receipt_lines_title, receipt.lines.size),
            style = MaterialTheme.typography.titleMedium,
          )
        }
        if (receipt.lines.isEmpty()) {
          item {
            Text(
              stringResource(R.string.receipt_lines_empty),
              style = MaterialTheme.typography.bodyMedium,
              color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
          }
        }
        if (viewModel.showLoyaltyCard) {
          item(key = "loyalty-card") {
            LoyaltyCardRow(receipt, enabled = !viewModel.loyaltyCardSaving && !viewModel.confirming && online, viewModel::setLoyaltyCard)
          }
        }
        warning?.let {
          item(key = "sum-warning") {
            SumWarningCard(it, suspiciousCount = receipt.lines.count { line -> line.needsCheck(it) }, money = money)
          }
        }
        if (viewModel.guideCount > 0) {
          item {
            Button(onClick = viewModel::startGuide, modifier = Modifier.fillMaxWidth()) {
              Text(stringResource(R.string.receipt_guide_start, viewModel.guideCount))
            }
          }
        }
        groupedLines(receipt.lines).forEach { (group, groupLines) ->
          val collapsible = group == LineGroup.DONE || group == LineGroup.IGNORED
          val expanded = !collapsible || group in expandedGroups
          item(key = "group-$group") {
            GroupHeader(
              group = group,
              count = groupLines.size,
              collapsible = collapsible,
              expanded = expanded,
              onToggle = { expandedGroups = if (group in expandedGroups) expandedGroups - group else expandedGroups + group },
            )
          }
          if (expanded) {
            items(groupLines, key = { it.id }) { line ->
              LineRow(
                line = line,
                money = money,
                selected = line.id in viewModel.selected,
                busy = line.id in viewModel.busyLineIds,
                needsCheck = line.needsCheck(warning),
                onOpen = {
                  val product = line.product
                  if (line.status == "MATCHED" && product != null) onProductClick(product.id) else viewModel.openLine(line)
                },
                onToggle = { viewModel.toggleSelected(line.id) },
                onChoose = { viewModel.openLine(line); viewModel.showOtherProducts() },
                onCreate = { onCreateProduct(line) },
                onIgnore = { viewModel.ignore(line) },
                onUnmatch = { viewModel.unmatch(line) },
                onProductClick = onProductClick,
              )
            }
          }
        }
      }
      item {
        OutlinedButton(onClick = { confirmDelete = true }, modifier = Modifier.fillMaxWidth()) {
          Text(stringResource(R.string.receipt_delete))
        }
      }
    }
    if (canPublish) {
      ConfirmBar(receipt, viewModel, online)
    }
  }

  if (confirmDelete) {
    AlertDialog(
      onDismissRequest = { confirmDelete = false },
      title = { Text(stringResource(R.string.receipt_delete_title)) },
      text = { Text(stringResource(R.string.receipt_delete_text)) },
      confirmButton = {
        TextButton(onClick = { confirmDelete = false; viewModel.delete() }) { Text(stringResource(R.string.common_delete)) }
      },
      dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text(stringResource(R.string.common_cancel)) } },
    )
  }
  zoomedPath?.let { path ->
    Dialog(onDismissRequest = { zoomedPath = null }, properties = DialogProperties(usePlatformDefaultWidth = false)) {
      Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
        Box(Modifier.fillMaxSize()) {
          ZoomableImage(
            model = viewModel.images[path],
            contentDescription = stringResource(R.string.receipt_image),
            onZoomedChange = {},
            modifier = Modifier.fillMaxSize(),
          )
          IconButton(onClick = { zoomedPath = null }, modifier = Modifier.align(Alignment.TopEnd).padding(Spacing.sm)) {
            Icon(painterResource(R.drawable.ic_close), contentDescription = stringResource(R.string.common_close))
          }
        }
      }
    }
  }
}

@Composable
private fun HeaderCard(
  receipt: Receipt,
  viewModel: ReceiptDetailViewModel,
  online: Boolean,
  onAddStore: () -> Unit,
  onRescan: () -> Unit,
) {
  val homeCountry = AppContainer.countryStore.country
  val money = rememberReceiptMoney(receipt)
  var pickingDate by remember { mutableStateOf(false) }

  Card(Modifier.fillMaxWidth()) {
    Column(Modifier.padding(Spacing.lg), verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
      Text(
        receipt.store?.name ?: receipt.storeNameRaw ?: stringResource(R.string.receipt_unknown_store),
        style = MaterialTheme.typography.titleMedium,
      )
      Text(
        processingStatusLabel(receipt.processingStatus),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.primary,
      )
      receipt.totalAmount?.let {
        Text(stringResource(R.string.receipt_total, money.format(it)), style = MaterialTheme.typography.bodyMedium)
        val note = receipt.conversion?.let { rate ->
          stringResource(R.string.receipt_rate_note, formatShortDate(rate.rateDate))
        }
        val assumed = if (receipt.isCurrencyAssumed) stringResource(R.string.receipt_currency_assumed) else null
        listOfNotNull(note, assumed).forEach { text ->
          Text(text, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
      }
      if (receipt.processingStatus != "PROCESSED") {
        Text(
          processingStatusExplanation(receipt.processingStatus),
          style = MaterialTheme.typography.bodyMedium,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (receipt.processingStatus in setOf("UNREADABLE", "NOT_A_RECEIPT", "FAILED")) {
          Button(onClick = onRescan) { Text(stringResource(R.string.receipt_rescan)) }
        }
        return@Column
      }

      HorizontalDivider()
      // Obchod — potvrdit návrh serveru, nebo vybrat jiný. Bez obchodu nejde cenu zapsat.
      val store = receipt.store
      val suggested = receipt.suggestedStore
      when {
        viewModel.storeEditing || (store == null && suggested == null) -> {
          val raw = listOfNotNull(receipt.storeNameRaw, receipt.storeAddressRaw, receipt.storeIcoRaw?.let { stringResource(R.string.receipt_store_ico, it) })
          if (raw.isNotEmpty()) {
            Text(
              stringResource(R.string.receipt_store_raw, raw.joinToString(", ")),
              style = MaterialTheme.typography.bodySmall,
              color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
          }
          // Obchod v katalogu není, ale hlavička je přečtená: potvrzení otevře předvyplněný
          // formulář, protože údaje četl stroj a obchod uvidí všichni. Po založení se na účtenku
          // uloží sám (onStoreCreated). Webový protějšek: canConfirmRawStore.
          val prefill = receiptStorePrefill(receipt)
          if (store == null && suggested == null && prefill?.name != null) {
            Button(
              onClick = {
                NavigationResults.storePrefill = prefill
                onAddStore()
              },
              enabled = online && !viewModel.headerSaving,
            ) { Text(stringResource(R.string.receipt_store_confirm)) }
            Text(
              stringResource(R.string.receipt_store_confirm_raw_hint),
              style = MaterialTheme.typography.bodySmall,
              color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
          }
          // Nabídka z OpenStreetMap kolem adresy z účtenky — GPS tu nedává smysl, účtenka se
          // zpracovává doma. Načte se sama, jakmile je výběr obchodu vidět, a znovu po návratu
          // připojení, pokud se kvůli výpadku ptát nešlo (ReceiptOsmOffer.kt).
          val osmAtAddress = viewModel.osmQuery != null
          if (osmAtAddress) {
            LaunchedEffect(online, homeCountry) { viewModel.autoLoadOsmAtAddress() }
          }
          StorePicker(
            query = viewModel.storeQuery,
            onQueryChange = viewModel::onStoreQueryChange,
            suggestions = viewModel.storeSuggestions,
            searching = viewModel.storeSearching,
            selectedStoreId = store?.id,
            onSelect = viewModel::onStoreSelected,
            onAddNew = {
              NavigationResults.storePrefill = receiptStorePrefill(receipt)
              onAddStore()
            },
            osmState = viewModel.osmState,
            osmAtReceiptAddress = osmAtAddress,
            onSearchOsm = viewModel::loadOsmAtAddress,
            onSelectOsmCandidate = { candidate ->
              NavigationResults.osmStoreCandidate = candidate.candidate
              NavigationResults.osmStoreAttribution = viewModel.osmAttribution()
              // Kvůli IČO (a adrese u kandidáta bez města) — název nechá formulář z OSM
              // (StoreFormViewModel.applyReceiptPrefill, besideOsmCandidate).
              NavigationResults.storePrefill = receiptStorePrefill(receipt)
              onAddStore()
            },
            isLoggedIn = true,
            homeCountry = homeCountry,
            modifier = Modifier.fillMaxWidth(),
          )
          if (viewModel.storeEditing) {
            TextButton(onClick = { viewModel.storeEditing = false }) { Text(stringResource(R.string.common_cancel)) }
          }
        }
        store != null -> Row(verticalAlignment = Alignment.CenterVertically) {
          Text(
            stringResource(R.string.receipt_store, storeLabel(store, homeCountry)),
            style = MaterialTheme.typography.bodyMedium,
            modifier = Modifier.weight(1f),
          )
          TextButton(onClick = { viewModel.storeEditing = true }, enabled = !viewModel.headerSaving) {
            Text(stringResource(R.string.receipt_change))
          }
        }
        suggested != null -> Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
          Text(
            stringResource(R.string.receipt_store_suggested, storeLabel(suggested, homeCountry)),
            style = MaterialTheme.typography.bodyMedium,
          )
          Row(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
            Button(onClick = viewModel::confirmSuggestedStore, enabled = !viewModel.headerSaving) {
              Text(stringResource(R.string.receipt_store_confirm))
            }
            TextButton(onClick = { viewModel.storeEditing = true }) { Text(stringResource(R.string.receipt_store_other)) }
          }
        }
      }

      Row(verticalAlignment = Alignment.CenterVertically) {
        Text(
          formatReceiptDateTime(receipt.purchasedAt)?.let { stringResource(R.string.receipt_purchased_at, it) }
            ?: stringResource(R.string.receipt_purchased_at_missing),
          style = MaterialTheme.typography.bodyMedium,
          color = if (receipt.purchasedAt == null) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface,
          modifier = Modifier.weight(1f),
        )
        TextButton(onClick = { pickingDate = true }, enabled = !viewModel.headerSaving) {
          Text(stringResource(R.string.receipt_change))
        }
      }
      if (viewModel.headerSaving) CircularProgressIndicator(Modifier.size(20.dp))
    }
  }

  if (pickingDate) {
    PurchaseDateTimeDialog(
      initial = receipt.purchasedAt?.let { runCatching { OffsetDateTime.parse(it) }.getOrNull() },
      onPicked = { pickingDate = false; viewModel.setPurchasedAt(it) },
      onDismiss = { pickingDate = false },
    )
  }
}

/** Datum a pak čas nákupu — dva kroky, Material nemá jeden výběr obojího. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun PurchaseDateTimeDialog(initial: OffsetDateTime?, onPicked: (OffsetDateTime) -> Unit, onDismiss: () -> Unit) {
  val zone = ZoneId.systemDefault()
  val local = (initial ?: OffsetDateTime.now()).atZoneSameInstant(zone)
  val dateState = rememberDatePickerState(
    initialSelectedDateMillis = local.toLocalDate().atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli(),
  )
  val timeState = rememberTimePickerState(local.hour, local.minute, is24Hour = true)
  var pickedDate by remember { mutableStateOf<LocalDate?>(null) }

  val date = pickedDate
  if (date == null) {
    DatePickerDialog(
      onDismissRequest = onDismiss,
      confirmButton = {
        TextButton(onClick = {
          dateState.selectedDateMillis?.let {
            pickedDate = Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate()
          }
        }) { Text(stringResource(R.string.common_ok)) }
      },
      dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.common_cancel)) } },
    ) {
      DatePicker(state = dateState)
    }
  } else {
    AlertDialog(
      onDismissRequest = onDismiss,
      title = { Text(stringResource(R.string.receipt_purchase_time)) },
      text = { TimePicker(state = timeState) },
      confirmButton = {
        TextButton(onClick = {
          val time = LocalTime.of(timeState.hour, timeState.minute)
          onPicked(date.atTime(time).atZone(zone).toOffsetDateTime())
        }) { Text(stringResource(R.string.common_ok)) }
      },
      dismissButton = { TextButton(onClick = onDismiss) { Text(stringResource(R.string.common_cancel)) } },
    )
  }
}

@Composable
private fun ImagesRow(receipt: Receipt, viewModel: ReceiptDetailViewModel, onOpen: (String) -> Unit) {
  Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
    Text(stringResource(R.string.receipt_images_title), style = MaterialTheme.typography.titleSmall)
    if (receipt.imagePaths.isEmpty()) {
      Text(
        stringResource(R.string.receipt_images_deleted),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
      return@Column
    }
    Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
      receipt.imagePaths.forEach { path ->
        LaunchedEffect(path) { viewModel.loadImage(path) }
        val bytes = viewModel.images[path]
        Box(
          Modifier.size(THUMB_WIDTH, THUMB_HEIGHT)
            .clip(MaterialTheme.shapes.small)
            .clickable(enabled = bytes != null) { onOpen(path) },
          contentAlignment = Alignment.Center,
        ) {
          Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surfaceVariant) {}
          if (bytes == null) {
            CircularProgressIndicator(Modifier.size(20.dp))
          } else {
            AsyncImage(
              model = bytes,
              contentDescription = stringResource(R.string.receipt_image),
              contentScale = ContentScale.Crop,
              modifier = Modifier.fillMaxSize(),
            )
          }
        }
      }
    }
    Text(
      stringResource(R.string.receipt_images_retention),
      style = MaterialTheme.typography.bodySmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
  }
}

@Composable
private fun LineRow(
  line: ReceiptLine,
  money: ReceiptMoney,
  selected: Boolean,
  busy: Boolean,
  needsCheck: Boolean,
  onOpen: () -> Unit,
  onToggle: () -> Unit,
  onChoose: () -> Unit,
  onCreate: () -> Unit,
  onIgnore: () -> Unit,
  onUnmatch: () -> Unit,
  onProductClick: (String) -> Unit,
) {
  var menuOpen by remember { mutableStateOf(false) }
  val gtin = globalGtinOrNull(line.internalCode)
  // Zvýraznění ke kontrole: obrys v barvě chyby se šířkou obrysu karty z Material tématu —
  // čitelné v obou režimech, bez vlastní hodnoty mimo docs/design.md.
  val border = if (needsCheck) CardDefaults.outlinedCardBorder().copy(brush = SolidColor(MaterialTheme.colorScheme.error)) else null
  Card(onClick = onOpen, enabled = !busy, border = border, modifier = Modifier.fillMaxWidth()) {
    Row(Modifier.padding(vertical = Spacing.sm), verticalAlignment = Alignment.Top) {
      Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) {
        if (line.isPublishable()) {
          Checkbox(checked = selected, onCheckedChange = { onToggle() }, enabled = !busy)
        }
      }
      Column(Modifier.weight(1f).padding(top = Spacing.sm), verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
        Text(line.shownLabel, style = MaterialTheme.typography.titleSmall)
        // Syrový tisk a EAN hned pod názvem — podle nich server páruje, uživatel je porovná
        // s papírovou účtenkou a obalem. Vnitroobchodní kód se jako EAN neukazuje (globalGtinOrNull).
        LineSource(line.rawLabelIfDifferent, gtin)
        LinePriceSummary(line, money)
        line.product?.let { product ->
          Text(
            productLabel(product),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.primary,
            modifier = Modifier.clickable { onProductClick(product.id) },
          )
        }
        mostSevere(line.notices)?.let { LineNoticeHint(it) }
        if (line.product == null) {
          line.offCandidate?.let { candidate ->
            Text(offCandidateLabel(candidate), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary)
          }
        }
        Row(horizontalArrangement = Arrangement.spacedBy(Spacing.xs)) {
          LineStatusChip(line, matchedByGtin = gtin != null && line.matchSource == "CODE")
          if (line.product?.isReceiptItem == true || line.matchSource == "RECEIPT_ITEM") ReceiptItemBadge()
        }
        if (needsCheck) {
          Text(
            stringResource(R.string.receipt_line_needs_check),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.error,
          )
        }
        if (line.publishesAsReceiptItem() && selected) {
          // Zaškrtnutý nespárovaný řádek — bez věty by nebylo jasné, kam se cena zapíše.
          Text(
            stringResource(R.string.receipt_line_publish_as_item_hint),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
        }
        if (line.nonProduct && line.status != "IGNORED" && !line.confirmed) {
          Text(
            stringResource(R.string.receipt_line_non_product_hint),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
        }
        if (line.isPriceMissing() && line.skipReason == null) {
          // Bez ceny řádek zaškrtnout nejde — bez věty by prázdné místo vypadalo jako chyba.
          Text(
            stringResource(R.string.receipt_skip_price_missing),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
        }
        if (line.isFuzzyGuess()) {
          // Odhad není předem zaškrtnutý (ReceiptLineSelection.kt) — řádek musí říct proč a co
          // potvrzení udělá, jinak prázdné zaškrtávátko vypadá jako chyba.
          Text(
            stringResource(if (gtin != null) R.string.receipt_line_fuzzy_hint_ean else R.string.receipt_line_fuzzy_hint),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
        }
        line.skipReason?.let {
          Text(skipReasonText(it), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }
      }
      Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) {
        if (busy) {
          CircularProgressIndicator(Modifier.size(20.dp))
        } else if (line.status != "MATCHED") {
          IconButton(onClick = { menuOpen = true }) {
            Icon(painterResource(R.drawable.ic_more_vert), contentDescription = stringResource(R.string.receipt_line_actions))
          }
          DropdownMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
            if (line.status != "IGNORED") {
              DropdownMenuItem(
                text = {
                  Text(stringResource(if (line.status == "SUGGESTED") R.string.receipt_line_choose_other else R.string.receipt_line_choose))
                },
                onClick = { menuOpen = false; onChoose() },
              )
              DropdownMenuItem(
                text = { Text(stringResource(R.string.receipt_line_create)) },
                onClick = { menuOpen = false; onCreate() },
              )
            }
            if (line.status == "SUGGESTED" || line.status == "IGNORED") {
              DropdownMenuItem(
                text = {
                  Text(stringResource(if (line.status == "IGNORED") R.string.receipt_line_restore else R.string.receipt_line_unmatch))
                },
                onClick = { menuOpen = false; onUnmatch() },
              )
            }
            if (line.status != "IGNORED") {
              DropdownMenuItem(
                text = { Text(stringResource(R.string.receipt_line_ignore)) },
                onClick = { menuOpen = false; onIgnore() },
              )
            }
          }
        }
      }
    }
  }
}

/**
 * Nejzávažnější upozornění řádku pod spárovaným zbožím — ikona tónu a titulek; stažení
 * z prodeje v barvě chyby, ať se v dlouhé účtence neztratí. Všechna jsou v panelu řádku.
 */
@Composable
private fun LineNoticeHint(notice: ProductNotice) {
  val tone = notice.tone
  Row(horizontalArrangement = Arrangement.spacedBy(Spacing.xs), verticalAlignment = Alignment.CenterVertically) {
    NoticeIcon(tone)
    Text(
      notice.title,
      style = MaterialTheme.typography.bodySmall,
      color = if (tone == NoticeTone.ALERT) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
      maxLines = 2,
      overflow = TextOverflow.Ellipsis,
    )
  }
}

/**
 * Souhrn upozornění nad položkami účtenky: kolik položek nějaké má (jen když aspoň jedna),
 * barva podle nejzávažnějšího ([noticeColors]) a stažení z prodeje jmenovitě s odkazem na
 * detail zboží — u „nejíst, vrátit" nestačí, že je řádek někde v seznamu označený.
 */
@Composable
private fun ReceiptNoticeBanner(summary: ReceiptNoticeSummary, onProductClick: (String) -> Unit) {
  val colors = noticeColors(summary.tone)
  Card(
    colors = CardDefaults.cardColors(containerColor = colors.container, contentColor = colors.content),
    modifier = Modifier.fillMaxWidth(),
  ) {
    Column(Modifier.padding(Spacing.lg), verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
      Row(horizontalArrangement = Arrangement.spacedBy(Spacing.sm), verticalAlignment = Alignment.CenterVertically) {
        NoticeIcon(summary.tone, tint = LocalContentColor.current, contentDescription = null)
        Text(
          pluralStringResource(R.plurals.notice_receipt_summary, summary.lineCount, summary.lineCount),
          style = MaterialTheme.typography.titleSmall,
          modifier = Modifier.weight(1f),
        )
      }
      summary.alertLines.forEach { line ->
        val notice = line.notices.firstOrNull { it.tone == NoticeTone.ALERT } ?: return@forEach
        val product = line.product
        Column(
          Modifier.fillMaxWidth()
            .clip(MaterialTheme.shapes.small)
            .clickable(enabled = product != null) { product?.let { onProductClick(it.id) } }
            .padding(vertical = Spacing.xs),
          verticalArrangement = Arrangement.spacedBy(Spacing.xs),
        ) {
          Text(
            product?.let { productLabel(it) } ?: line.shownLabel,
            style = MaterialTheme.typography.bodyMedium,
            textDecoration = if (product != null) TextDecoration.Underline else null,
          )
          NoticeSummaryRow(notice, onContainer = true)
        }
      }
      Text(stringResource(R.string.notice_receipt_summary_hint), style = MaterialTheme.typography.bodySmall)
    }
  }
}

/** Množství × jednotková cena, celkem a sleva — jeden blok pro řádek i spodní panel. */
@Composable
internal fun LinePriceSummary(line: ReceiptLine, money: ReceiptMoney) {
  val locale = LocalConfiguration.current.locales[0]
  val quantityFormat = remember(locale) { NumberFormat.getNumberInstance(locale).apply { maximumFractionDigits = 4 } }
  val unitPrice = line.unitPrice?.let { money.format(it) }
  val quantity = line.quantity?.let { quantityFormat.format(it) }
  val detail = when {
    quantity != null && unitPrice != null -> stringResource(
      when (line.quantityUnit) {
        "KG" -> R.string.receipt_line_qty_kg
        "L" -> R.string.receipt_line_qty_l
        else -> R.string.receipt_line_qty_pcs
      },
      quantity,
      unitPrice,
    )
    else -> null
  }
  val total = line.lineTotal?.let { money.format(it) }
  listOfNotNull(detail, total).takeIf { it.isNotEmpty() }?.let {
    Text(it.joinToString("  ·  "), style = MaterialTheme.typography.bodySmall)
  }
  line.discountAmount?.takeIf { it > 0 }?.let {
    val discount = stringResource(R.string.receipt_line_discount, money.format(it))
    // Jaká cena potvrzením vznikne — klubová jen se zaškrtnutou kartou (nebo výslovně na účtence).
    val kind = when (line.discountPriceKind) {
      "CLUB_CARD" -> stringResource(R.string.receipt_line_discount_club)
      "PROMO" -> stringResource(R.string.receipt_line_discount_promo)
      "CLEARANCE" -> stringResource(R.string.receipt_line_discount_clearance)
      else -> null
    }
    Text(listOfNotNull(discount, kind).joinToString("  ·  "), style = MaterialTheme.typography.bodySmall)
  }
}

/**
 * „Nakoupeno s věrnostní kartou?" — Billa tiskne slevu bez slova „klub", takže klubová cena se
 * pozná až podle téhle volby. Tři stavy, ne zaškrtávátko: nevyplněno (null) = odhad z účtenky,
 * „Bez karty" (false) ho výslovně přebije — nezaškrtnuté políčko by obojí vydávalo za totéž.
 * Na server jde jen tahle volba u účtenky (docs/soukromi.md, „Účtenky").
 */
@Composable
private fun LoyaltyCardRow(receipt: Receipt, enabled: Boolean, onChange: (Boolean) -> Unit) {
  val used = receipt.loyaltyCardUsed
  Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
    Text(
      receipt.store?.chain?.let { stringResource(R.string.receipt_loyalty_card_chain, it.name) }
        ?: stringResource(R.string.receipt_loyalty_card),
      style = MaterialTheme.typography.bodyMedium,
    )
    Row(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
      FilterChip(
        selected = used == true,
        onClick = { if (used != true) onChange(true) },
        enabled = enabled,
        label = { Text(stringResource(R.string.receipt_loyalty_card_yes)) },
      )
      FilterChip(
        selected = used == false,
        onClick = { if (used != false) onChange(false) },
        enabled = enabled,
        label = { Text(stringResource(R.string.receipt_loyalty_card_no)) },
      )
    }
    Text(
      listOfNotNull(
        if (used == null) stringResource(R.string.receipt_loyalty_card_unset) else null,
        stringResource(R.string.receipt_loyalty_card_hint),
      ).joinToString(" "),
      style = MaterialTheme.typography.bodySmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
  }
}

@Composable
internal fun productLabel(product: ProductSummary): String {
  val netContent = rememberNetContentLabeler()(product.netContentValue, product.netContentUom, product.isVariableWeight)
  return listOfNotNull(product.brand?.name, product.name, netContent).joinToString(" · ")
}

/**
 * Syrový tisk z pokladny ([raw], jen když se liší od čitelného názvu) a EAN řádku v jednom
 * sekundárním řádku — stejná role jako množství a cena pod názvem, ať údaje o původu řádku
 * nezabírají každý vlastní řádek.
 */
@Composable
internal fun LineSource(raw: String?, gtin: String?) {
  val parts = listOfNotNull(raw, gtin?.let { stringResource(R.string.receipt_line_ean, it) })
  if (parts.isEmpty()) return
  Text(
    parts.joinToString("  ·  "),
    style = MaterialTheme.typography.bodySmall,
    color = MaterialTheme.colorScheme.onSurfaceVariant,
  )
}

/**
 * Stav řádku jako čip — barvy z tématu, fungují ve světlém i tmavém režimu. [matchedByGtin]
 * rozliší návrh podle EANu od návrhu podle textu účtenky: `matchSource == CODE` znamená i shodu
 * vnitroobchodního kódu řetězce, proto „podle EAN" jen u kódu, který je globální GTIN. Odhad
 * podle podobnosti názvu (FUZZY) má tón „vyžaduje pozornost" jako nespárovaný řádek, ne tón
 * jistého návrhu.
 */
@Composable
private fun LineStatusChip(line: ReceiptLine, matchedByGtin: Boolean) {
  val (label, container, content) = when {
    line.isFuzzyGuess() -> Triple(
      stringResource(R.string.receipt_line_status_fuzzy),
      MaterialTheme.colorScheme.tertiaryContainer,
      MaterialTheme.colorScheme.onTertiaryContainer,
    )
    line.status == "SUGGESTED" -> Triple(
      stringResource(
        when {
          line.matchSource == "USER" || line.matchSource == "NEW_PRODUCT" -> R.string.receipt_line_status_matched_by_you
          line.isOffSuggestion() -> R.string.receipt_line_status_suggested_off
          matchedByGtin -> R.string.receipt_line_status_suggested_by_ean
          else -> R.string.receipt_line_status_suggested
        },
      ),
      MaterialTheme.colorScheme.secondaryContainer,
      MaterialTheme.colorScheme.onSecondaryContainer,
    )
    line.status == "MATCHED" -> Triple(
      stringResource(if (line.confirmed) R.string.receipt_line_status_confirmed else R.string.receipt_line_status_matched),
      MaterialTheme.colorScheme.primaryContainer,
      MaterialTheme.colorScheme.onPrimaryContainer,
    )
    line.status == "IGNORED" -> Triple(
      stringResource(R.string.receipt_line_status_ignored),
      MaterialTheme.colorScheme.surfaceVariant,
      MaterialTheme.colorScheme.onSurfaceVariant,
    )
    else -> Triple(
      stringResource(R.string.receipt_line_status_unmatched),
      MaterialTheme.colorScheme.tertiaryContainer,
      MaterialTheme.colorScheme.onTertiaryContainer,
    )
  }
  Surface(color = container, contentColor = content, shape = MaterialTheme.shapes.small) {
    Text(label, style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(horizontal = Spacing.sm, vertical = Spacing.xs))
  }
}

@Composable
internal fun skipReasonText(reason: String?): String = stringResource(
  when (reason) {
    "DUPLICATE_SAME_DAY" -> R.string.receipt_skip_duplicate
    "RECEIPT_LINE_PRICE_MISSING" -> R.string.receipt_skip_price_missing
    "RECEIPT_LINE_NOT_MATCHED" -> R.string.receipt_skip_not_matched
    "RECEIPT_LINE_NOT_PRODUCT" -> R.string.receipt_skip_not_product
    "RECEIPT_ITEM_LIMIT" -> R.string.receipt_skip_item_limit
    "RECEIPT_LINE_MATCH_REJECTED" -> R.string.receipt_skip_match_rejected
    // Neznámý (i budoucí) kód nesmí appku shodit — obecná věta stačí.
    else -> R.string.receipt_skip_other
  },
)

/**
 * Upozornění nad seznamem řádků, když kontrolní součet nesedí ([SumWarning.Mismatch], s rozdílem,
 * když ho jde spočítat) nebo nešel ověřit ([SumWarning.Unknown]). Nic nezakazuje — výběr zůstává
 * předem zaškrtnutý, jen říká, na které řádky se podívat. Tón `tertiaryContainer` = „pozor",
 * ne chyba (stejně jako nespárovaný řádek).
 */
@Composable
private fun SumWarningCard(warning: SumWarning, suspiciousCount: Int, money: ReceiptMoney) {
  val text = when (warning) {
    is SumWarning.Mismatch -> {
      val printed = warning.printedTotal
      val computed = warning.computedTotal
      val difference = warning.difference
      if (printed != null && computed != null && difference != null) {
        stringResource(
          R.string.receipt_sum_mismatch_with_difference,
          money.format(computed),
          money.format(printed),
          money.format(abs(difference)),
        )
      } else {
        stringResource(R.string.receipt_sum_mismatch)
      }
    }
    SumWarning.Unknown -> stringResource(R.string.receipt_sum_unknown)
  }
  Card(
    colors = CardDefaults.cardColors(
      containerColor = MaterialTheme.colorScheme.tertiaryContainer,
      contentColor = MaterialTheme.colorScheme.onTertiaryContainer,
    ),
    modifier = Modifier.fillMaxWidth(),
  ) {
    Column(Modifier.padding(Spacing.lg), verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
      Text(stringResource(R.string.receipt_sum_title), style = MaterialTheme.typography.titleSmall)
      Text(text, style = MaterialTheme.typography.bodySmall)
      if (suspiciousCount > 0) {
        Text(stringResource(R.string.receipt_sum_suspicious, suspiciousCount), style = MaterialTheme.typography.bodySmall)
      }
    }
  }
}

/**
 * „Zveřejnit vybrané" — aktivní až s potvrzeným obchodem a datem nákupu (obojí se stane údajem
 * všech cen). Bez signálu tlačítko neodešle nic a lišta řekne, že zveřejnit půjde po připojení
 * — výběr zůstane, jak je; nejde o chybu (docs/design.md, „Offline").
 */
@Composable
private fun ConfirmBar(receipt: Receipt, viewModel: ReceiptDetailViewModel, online: Boolean) {
  val missingStore = receipt.store == null
  val missingDate = receipt.purchasedAt == null
  val wrongCurrency = receipt.hasCurrencyMismatch
  val count = viewModel.publishCount
  val asItems = viewModel.publishAsReceiptItemCount
  Surface(tonalElevation = 3.dp, modifier = Modifier.fillMaxWidth()) {
    Column(Modifier.padding(Spacing.lg), verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
      when {
        missingStore || missingDate -> Text(
          stringResource(if (missingStore) R.string.receipt_confirm_needs_store else R.string.receipt_confirm_needs_date),
          style = MaterialTheme.typography.bodySmall,
          color = MaterialTheme.colorScheme.error,
        )
        wrongCurrency -> Text(
          stringResource(
            R.string.receipt_currency_mismatch, receipt.printedCurrency.orEmpty(), receipt.storeCurrency.orEmpty(),
          ),
          style = MaterialTheme.typography.bodySmall,
          color = MaterialTheme.colorScheme.error,
        )
        !online -> Text(
          stringResource(R.string.receipt_publish_offline),
          style = MaterialTheme.typography.bodySmall,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        asItems > 0 -> Text(
          stringResource(R.string.receipt_publish_as_items, asItems),
          style = MaterialTheme.typography.bodySmall,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
      }
      Button(
        onClick = viewModel::confirm,
        enabled = !missingStore && !missingDate && !wrongCurrency && online && count > 0 && !viewModel.confirming &&
          !viewModel.loyaltyCardSaving,
        modifier = Modifier.fillMaxWidth(),
      ) {
        if (viewModel.confirming) CircularProgressIndicator(Modifier.size(20.dp))
        else Text(stringResource(R.string.receipt_confirm, count))
      }
    }
  }
}
