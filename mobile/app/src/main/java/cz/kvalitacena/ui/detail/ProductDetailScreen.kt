package cz.kvalitacena.ui.detail

import android.widget.Toast
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import cz.kvalitacena.AppContainer
import cz.kvalitacena.R
import cz.kvalitacena.network.ExternalLink
import cz.kvalitacena.network.PriceCurrent
import cz.kvalitacena.network.ProductReview
import cz.kvalitacena.ui.common.LabelValueRow
import cz.kvalitacena.ui.common.NavigationResults
import cz.kvalitacena.ui.common.NoticeCard
import cz.kvalitacena.ui.common.NoticeTone
import cz.kvalitacena.ui.common.tone
import cz.kvalitacena.ui.common.PhotoGallery
import cz.kvalitacena.ui.common.PhotoPicker
import cz.kvalitacena.ui.common.QualityBadge
import cz.kvalitacena.ui.common.StarRatingDisplay
import cz.kvalitacena.ui.common.StarRatingInput
import cz.kvalitacena.ui.common.formatRelativeDate
import cz.kvalitacena.ui.common.isReceiptItem
import cz.kvalitacena.ui.common.netContentLabel
import cz.kvalitacena.ui.common.openUrl
import cz.kvalitacena.ui.common.priceKindLabel
import cz.kvalitacena.ui.common.rememberMoneyFormatter
import cz.kvalitacena.ui.navigation.LocalNavigationExitGuard
import cz.kvalitacena.ui.navigation.ReportUnsavedChanges
import cz.kvalitacena.ui.theme.Spacing
import java.time.LocalDate

/**
 * Detail produktu: název, fotky, graf vývoje ceny (rozklikávací rozsah), nejlevnější obchod,
 * odkazy do otevřených databází (Open Food Facts), počet hlášení/cena/datum/obchod po řádcích
 * — klik na obchod vede na jeho detail (adresa, mapa, fotky), viz StoreDetailScreen.
 * Hodnocení kvality hvězdičkami (5 nejlepší) vyžaduje přihlášení. Upozornění ke zboží
 * (`Product.notices`, docs/upozorneni.md) jsou karty [NoticeCard]: stažení z prodeje hned pod
 * názvem, ostatní nad cenami; chodí s detailem, vlastní načítání ani cache nemají. Stejně
 * chodí akce z letáků (`Product.announcements`, docs/letaky.md) — blok „Akce v letácích"
 * ([PriceAnnouncementSection]) mezi cenami po obchodech a grafem, jen když nějaká platí.
 *
 * Zboží z účtenky (`createdVia = RECEIPT`, ui/common/ReceiptItem.kt) má pod názvem štítek
 * s vysvětlením, co na něm ověřené není, a přihlášenému nabídne „Spárovat se zbožím"
 * ([ReceiptItemRematchSheet]). Po sloučení se detail nahradí cílovým zbožím
 * ([onOpenProduct] s `replaceCurrent = true` — zdroj už neexistuje).
 */
@Composable
fun ProductDetailScreen(
  productId: String,
  onWriteObservation: () -> Unit,
  onNavigateToAccount: () -> Unit,
  onStoreClick: (String) -> Unit,
  onEditProduct: (String) -> Unit,
  onOpenProduct: (productId: String, replaceCurrent: Boolean) -> Unit,
) {
  val viewModel: ProductDetailViewModel = viewModel(
    factory = viewModelFactory { initializer { ProductDetailViewModel(AppContainer.graphQlClient, productId) } },
  )
  val context = LocalContext.current
  val isLoggedIn by AppContainer.authRepository.isLoggedIn.collectAsState()
  val online by AppContainer.networkMonitor.online.collectAsState()
  var productActionsExpanded by remember { mutableStateOf(false) }
  ReportUnsavedChanges(viewModel.reviewModalVisible && reviewTextDirty(viewModel))

  // Po návratu z editace (ProductFormScreen productId != null) vyzvedne výsledek stejným vzorem
  // jako StoreDetailScreen NavigationResults.updatedStore.
  LaunchedEffect(Unit) {
    NavigationResults.updatedProduct?.let {
      viewModel.onProductUpdated(it)
      NavigationResults.updatedProduct = null
    }
  }

  // Sloučené zboží z účtenky zmizelo — detail ho nahradí cílem a potvrdí to Toastem, který
  // přežije navigaci (stejný vzor jako zápis ceny v PriceEntryScreen).
  val mergedMessage = stringResource(R.string.receipt_item_rematch_merged)
  LaunchedEffect(viewModel.rematchResult) {
    val result = viewModel.rematchResult ?: return@LaunchedEffect
    if (result.merged) {
      viewModel.dismissRematchResult()
      Toast.makeText(context, mergedMessage, Toast.LENGTH_SHORT).show()
      onOpenProduct(result.product.id, true)
    }
  }

  when {
    viewModel.loading -> {
      Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
    }

    viewModel.notFound -> {
      Box(modifier = Modifier.fillMaxSize().padding(Spacing.xl), contentAlignment = Alignment.Center) {
        Text(stringResource(R.string.product_not_found), style = MaterialTheme.typography.bodyLarge)
      }
    }

    else -> {
      val product = viewModel.product!!
      Column(modifier = Modifier.fillMaxSize()) {
      Column(modifier = Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(Spacing.lg)) {
        Text(product.name, style = MaterialTheme.typography.headlineSmall)
        // Název může být z jiného jazyka než appka — pak to musí být vidět, ať je jasné, že
        // chybí překlad, ne že se zboží tak jmenuje (docs/lokalizace.md).
        val appLang = LocalConfiguration.current.locales[0].language
        product.nameLang?.takeIf { it != appLang }?.let { lang ->
          Text(
            productNameLangLabel(lang),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
        }
        // Stažení z prodeje (HIGH, „nejíst, vrátit") hned pod názvem, nad fotkami — musí být
        // vidět bez posouvání. Ostatní upozornění jsou až nad cenami (docs/upozorneni.md).
        val (alertNotices, otherNotices) = product.notices.partition { it.tone == NoticeTone.ALERT }
        alertNotices.forEach { notice ->
          Gap()
          NoticeCard(notice = notice, productId = product.id)
        }
        // Hned pod názvem: u zboží z účtenky je název jediné, co pochází z tisku — co z údajů
        // níž platí, musí být jasné dřív, než je člověk začne číst.
        if (product.isReceiptItem) {
          Gap()
          ReceiptItemNotice(isLoggedIn = isLoggedIn, onRematch = viewModel::openRematch, onLogin = onNavigateToAccount)
        }

        Gap()
        // Obrázky obalu/etikety z OFF se řadí za vlastní fotky — u zboží, které vlastní fotku
        // ještě nemá, jsou jediné, co jde ukázat, a dřív se z nich zobrazovala jen neklikatelná
        // 32dp miniatura u atribuce. `externalImage` je fallback pro starší snapshoty, kde
        // server plnou sadu `externalImages` nevrací.
        PhotoGallery(
          photos = product.photos,
          onPhotosChange = viewModel::onPhotosChange,
          modifier = Modifier.fillMaxWidth(),
          externalImages = product.externalImages.ifEmpty { listOfNotNull(product.externalImage) },
        )
        if (isLoggedIn) {
          PhotoPicker(
            recordType = "PRODUCT",
            recordId = productId,
            existingPhotoCount = product.photos.size,
            onUploaded = { photo -> viewModel.onPhotosChange(product.photos + photo) },
            modifier = Modifier.padding(top = Spacing.xs),
          )
        }
        Gap()

        // Atribuce zdroje/licence MUSÍ být vidět — ODbL (docs/datovy-model.md).
        product.catalogAttribution?.let { attribution ->
          Text(attribution, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
          Gap()
        }

        val subtitle = listOfNotNull(
          product.brand?.name,
          product.category.name,
          netContentLabel(product.netContentValue, product.netContentUom, product.isVariableWeight),
        ).joinToString(" · ")
        if (subtitle.isNotBlank()) Text(subtitle, style = MaterialTheme.typography.bodyMedium)

        // --- Štítky uživatelské vrstvy (docs/datovy-model.md) + nahlášení ---
        Row(
          modifier = Modifier.fillMaxWidth().padding(top = Spacing.xs),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.Top,
        ) {
          FlowRow(
            modifier = Modifier.weight(1f),
            horizontalArrangement = Arrangement.spacedBy(Spacing.sm),
          ) {
            // U zboží z účtenky „Neověřeno" říká už blok pod názvem, podrobněji.
            if (!product.verified && !product.isReceiptItem) {
              AssistChip(onClick = {}, label = { Text(stringResource(R.string.common_unverified)) })
            }
            if (product.editedByMe) {
              AssistChip(onClick = {}, label = { Text(stringResource(R.string.product_edited_by_me)) })
            }
            if (product.status == "DRAFT") {
              AssistChip(onClick = {}, label = { Text(stringResource(R.string.product_draft_pending)) })
            }
          }
          if (isLoggedIn) {
            Box {
              IconButton(onClick = { productActionsExpanded = true }) {
                Icon(
                  painter = painterResource(R.drawable.ic_more_vert),
                  contentDescription = stringResource(R.string.product_actions),
                )
              }
              DropdownMenu(
                expanded = productActionsExpanded,
                onDismissRequest = { productActionsExpanded = false },
              ) {
                DropdownMenuItem(
                  text = { Text(stringResource(R.string.common_edit)) },
                  onClick = { productActionsExpanded = false; onEditProduct(productId) },
                )
                DropdownMenuItem(
                  text = { Text(stringResource(R.string.common_report)) },
                  enabled = !viewModel.flagging,
                  onClick = { productActionsExpanded = false; viewModel.flagProduct() },
                )
              }
            }
          }
        }
        viewModel.flagMessage?.let {
          Text(it.asString(), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Gap()

        // Nález úřadu, výsledek testu, ocenění — nad cenami, protože mění, jak cenu číst.
        otherNotices.forEach { notice ->
          NoticeCard(notice = notice, productId = product.id)
          Gap()
        }

        // Cena je primární obsah detailu — patří před graf, kvalitu a recenze.
        val stats = product.stats
        Text(stringResource(R.string.product_cheapest_title), style = MaterialTheme.typography.titleMedium)
        if (stats?.bestPrice != null && stats.cheapestStore != null) {
          val store = stats.cheapestStore
          LabelValueRow(
            modifier = Modifier.padding(top = Spacing.xs).clickable { onStoreClick(store.id) },
            label = {
              Text(store.name, style = MaterialTheme.typography.bodyLarge)
              Text(store.city, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            },
            value = {
              Text(
                rememberMoneyFormatter(stats.bestPriceConverted?.currency ?: stats.bestPriceCurrency)
                  .format(stats.bestPriceConverted?.amount ?: stats.bestPrice),
                style = MaterialTheme.typography.bodyLarge,
                softWrap = false,
              )
            },
          )
        } else {
          Text(stringResource(R.string.product_no_price_yet), style = MaterialTheme.typography.bodyMedium)
        }
        Gap()
        HorizontalDivider()
        Gap()

        Text(stringResource(R.string.product_prices_by_store), style = MaterialTheme.typography.titleMedium)
        if (product.prices.isEmpty()) {
          Text(stringResource(R.string.product_no_price_be_first), style = MaterialTheme.typography.bodyMedium)
        } else {
          Column(modifier = Modifier.padding(top = Spacing.sm)) {
            product.prices.forEach { price -> PriceRow(price, onClick = { onStoreClick(price.store.id) }) }
          }
        }
        Gap()
        HorizontalDivider()
        Gap()

        // --- Akce v letácích — oznámení řetězců, ne ceny z regálu: vlastní blok, do cen po
        // obchodech ani do grafu nevstupuje (docs/letaky.md). Bez platné akce blok chybí celý.
        val today = LocalDate.now()
        val announcements = visibleAnnouncements(product.announcements, today)
        if (announcements.isNotEmpty()) {
          PriceAnnouncementSection(announcements = announcements, productUnitBase = product.unitBase, today = today)
          Gap()
          HorizontalDivider()
          Gap()
        }

        // --- Graf vývoje ceny ---
        Text(stringResource(R.string.product_price_trend), style = MaterialTheme.typography.titleMedium)
        Row(modifier = Modifier.padding(top = Spacing.xs), horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
          CHART_RANGES.forEach { (days, labelRes) ->
            FilterChip(
              selected = viewModel.selectedDays == days,
              onClick = { viewModel.onDaysChange(days) },
              label = { Text(stringResource(labelRes)) },
            )
          }
        }
        Row(modifier = Modifier.padding(top = Spacing.xs), horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
          listOf("REGULAR", "PROMO").forEach { kind ->
            FilterChip(
              selected = viewModel.selectedPriceKind == kind,
              onClick = { viewModel.onPriceKindChange(kind) },
              label = { Text(priceKindLabel(kind)) },
            )
          }
        }
        Gap()
        if (viewModel.historyLoading) {
          Box(modifier = Modifier.fillMaxWidth().padding(Spacing.lg), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
          }
        } else {
          val history = viewModel.history
          val chartPoints = if (history?.displayCurrency != null) {
            history.points.map { it.copy(unitPrice = it.convertedUnitPrice ?: it.unitPrice) }
          } else {
            history?.points ?: emptyList()
          }
          PriceChart(
            points = chartPoints,
            currency = history?.displayCurrency ?: history?.currency,
            modifier = Modifier.fillMaxWidth(),
          )
        }
        Gap()
        HorizontalDivider()
        Gap()

        // --- Kvalita ---
        QualityBadge(average = product.quality?.average, count = product.quality?.count ?: 0)
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = Spacing.xs)) {
          StarRatingInput(
            value = product.myQualityRating,
            onRate = { stars -> if (isLoggedIn) viewModel.rate(stars) else onNavigateToAccount() },
          )
          if (product.myQualityRating != null) {
            TextButton(onClick = { viewModel.openReviewModal() }) {
              Text(
                stringResource(
                  if (product.myReviewText != null) R.string.review_edit else R.string.review_write,
                ),
              )
            }
          }
        }
        if (!isLoggedIn) {
          Text(
            stringResource(R.string.product_quality_requires_login),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
        }
        viewModel.ratingError?.let {
          Text(it.asString(), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        }
        Gap()
        HorizontalDivider()
        Gap()

        // --- Recenze (text k hodnocení) ---
        Text(
          stringResource(R.string.review_section_title, viewModel.reviewsTotalCount),
          style = MaterialTheme.typography.titleMedium,
        )
        viewModel.reviewFlagMessage?.let {
          Text(it.asString(), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        when {
          viewModel.reviewsLoginRequired -> {
            Text(
              stringResource(R.string.review_login_required),
              style = MaterialTheme.typography.bodySmall,
              color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
          }

          viewModel.reviews.isEmpty() && !viewModel.reviewsLoading -> {
            Text(stringResource(R.string.review_empty), style = MaterialTheme.typography.bodyMedium)
          }

          else -> {
            Column(modifier = Modifier.padding(top = Spacing.sm)) {
              viewModel.reviews.forEach { review ->
                ReviewRow(
                  review = review,
                  flagging = viewModel.reviewFlaggingId == review.id,
                  isLoggedIn = isLoggedIn,
                  onFlag = { viewModel.flagReview(review) },
                )
              }
            }
            if (viewModel.reviewsHasMore) {
              TextButton(onClick = { viewModel.loadMoreReviews() }, enabled = !viewModel.reviewsLoading) {
                Text(stringResource(R.string.review_load_more))
              }
            }
          }
        }
        Gap()
        HorizontalDivider()
        Gap()

        // --- Vaše cena (poslední vlastní zápisy, i dřív než je zpracuje agregace) ---
        if (product.myPrices.isNotEmpty()) {
          HorizontalDivider()
          Gap()
          Text(stringResource(R.string.product_my_price), style = MaterialTheme.typography.titleMedium)
          Column(modifier = Modifier.padding(top = Spacing.sm)) {
            product.myPrices.forEach { mp ->
              LabelValueRow(
                label = "${mp.store.name} — ${priceKindLabel(mp.priceKind)}",
                value = rememberMoneyFormatter(mp.converted?.currency ?: mp.currency)
                  .format(mp.converted?.amount ?: mp.priceAmount),
              )
              Text(
                formatRelativeDate(mp.observedAt),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
              )
            }
          }
          Gap()
        }

        // --- Názvy na účtenkách (core.product_store_label) — jak zboží tisknou obchody ---
        if (product.storeLabels.isNotEmpty()) {
          HorizontalDivider()
          Gap()
          Text(stringResource(R.string.product_store_labels_title), style = MaterialTheme.typography.titleMedium)
          Text(
            stringResource(R.string.product_store_labels_hint),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
          Column(modifier = Modifier.padding(top = Spacing.sm)) {
            product.storeLabels.forEach { label ->
              LabelValueRow(
                label = label.label,
                value = label.chainName ?: label.storeName.orEmpty(),
              )
            }
          }
          Gap()
        }

        // --- Další informace (odkazy do otevřených databází) ---
        if (product.externalLinks.isNotEmpty()) {
          HorizontalDivider()
          Gap()
          Text(stringResource(R.string.product_more_info), style = MaterialTheme.typography.titleMedium)
          Column(modifier = Modifier.padding(top = Spacing.sm)) {
            product.externalLinks.forEach { link -> ExternalLinkRow(link, onClick = { openUrl(context, link.url) }) }
          }
          Gap()
        }

      }

      Button(
        onClick = onWriteObservation,
        modifier = Modifier.fillMaxWidth().padding(horizontal = Spacing.lg, vertical = Spacing.md),
      ) {
        Text(stringResource(R.string.product_write_observation))
      }

      if (viewModel.reviewModalVisible) {
        ReviewDialog(viewModel)
      }
      if (viewModel.rematchOpen) {
        ReceiptItemRematchSheet(viewModel, online)
      }
      viewModel.rematchResult?.takeIf { !it.merged }?.let { result ->
        // Vlastní ceny jsou přesunuté, zbytek čeká na hlasy dalších lidí (docs/reputace.md).
        AlertDialog(
          onDismissRequest = viewModel::dismissRematchResult,
          title = { Text(stringResource(R.string.receipt_item_rematch_moved_title)) },
          text = { Text(stringResource(R.string.receipt_item_rematch_moved_text, result.votes, result.votesRequired)) },
          confirmButton = {
            TextButton(onClick = {
              viewModel.dismissRematchResult()
              onOpenProduct(result.product.id, false)
            }) { Text(stringResource(R.string.receipt_item_rematch_open_target)) }
          },
          dismissButton = {
            TextButton(onClick = viewModel::dismissRematchResult) { Text(stringResource(R.string.common_ok)) }
          },
        )
      }
    }
  }
}
}

@Composable
private fun ReviewRow(review: ProductReview, flagging: Boolean, isLoggedIn: Boolean, onFlag: () -> Unit) {
  Column(modifier = Modifier.fillMaxWidth().padding(vertical = Spacing.sm)) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
      StarRatingDisplay(average = review.stars.toDouble(), starSize = 14.dp)
      Text(review.authorName, style = MaterialTheme.typography.bodyMedium)
      Text(
        formatRelativeDate(review.createdAt),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
      if (review.updatedAt != null) {
        Text(
          stringResource(R.string.review_edited),
          style = MaterialTheme.typography.bodySmall,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
      }
    }
    Text(review.text, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = Spacing.xs))
    if (!review.mine && isLoggedIn) {
      TextButton(onClick = onFlag, enabled = !flagging) {
        Text(stringResource(R.string.common_report))
      }
    }
    HorizontalDivider(modifier = Modifier.padding(top = Spacing.sm))
  }
}

@Composable
private fun ReviewDialog(viewModel: ProductDetailViewModel) {
  val exitGuard = LocalNavigationExitGuard.current
  fun closeSafely() {
    if (reviewTextDirty(viewModel)) {
      exitGuard.requestNavigation { viewModel.closeReviewModal() }
    } else {
      viewModel.closeReviewModal()
    }
  }
  AlertDialog(
    onDismissRequest = ::closeSafely,
    title = { Text(stringResource(R.string.review_dialog_title)) },
    text = {
      Column {
        viewModel.reviewError?.let {
          Text(it.asString(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
          Gap()
        }
        OutlinedTextField(
          value = viewModel.reviewText,
          onValueChange = { viewModel.reviewText = it },
          placeholder = { Text(stringResource(R.string.review_text_placeholder)) },
          minLines = 4,
          modifier = Modifier.fillMaxWidth(),
        )
        Text(
          stringResource(
            R.string.review_chars_remaining,
            MAX_REVIEW_TEXT_LENGTH - viewModel.reviewText.trim().length,
          ),
          style = MaterialTheme.typography.bodySmall,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
      }
    },
    confirmButton = {
      TextButton(
        onClick = { viewModel.saveReviewText() },
        enabled = viewModel.reviewText.isNotBlank() && !viewModel.reviewSaving,
      ) {
        if (viewModel.reviewSaving) CircularProgressIndicator(modifier = Modifier.size(18.dp))
        else Text(stringResource(R.string.review_save))
      }
    },
    dismissButton = {
      Row {
        if (viewModel.product?.myReviewText != null) {
          TextButton(onClick = { viewModel.deleteReviewText() }, enabled = !viewModel.reviewSaving) {
            Text(stringResource(R.string.review_delete))
          }
        }
        TextButton(onClick = ::closeSafely) {
          Text(stringResource(R.string.common_cancel))
        }
      }
    },
  )
}

private fun productReviewBaseline(viewModel: ProductDetailViewModel): String =
  viewModel.product?.myReviewText ?: ""

private fun reviewTextDirty(viewModel: ProductDetailViewModel): Boolean =
  viewModel.reviewText != productReviewBaseline(viewModel)

@Composable
private fun PriceRow(price: PriceCurrent, onClick: () -> Unit) {
  Column(modifier = Modifier.fillMaxWidth().clickable(onClick = onClick).padding(vertical = Spacing.sm)) {
    LabelValueRow(
      label = "${price.store.name} — ${priceKindLabel(price.priceKind)}",
      value = price.priceAmount?.let { rememberMoneyFormatter(price.currency).format(it) } ?: "–",
    )
    Text(
      stringResource(R.string.product_reported_summary, price.nObs, formatRelativeDate(price.lastObservedAt)),
      style = MaterialTheme.typography.bodySmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    HorizontalDivider(modifier = Modifier.padding(top = Spacing.sm))
  }
}

@Composable
private fun ExternalLinkRow(link: ExternalLink, onClick: () -> Unit) {
  OutlinedButton(onClick = onClick, modifier = Modifier.fillMaxWidth().padding(vertical = Spacing.xs)) {
    Column {
      Text(link.label)
      // Atribuce zdroje/licence MUSÍ být vidět — ODbL (docs/datovy-model.md).
      Text(link.attribution, style = MaterialTheme.typography.bodySmall)
    }
  }
}

@Composable
private fun Gap() {
  androidx.compose.foundation.layout.Spacer(modifier = Modifier.height(Spacing.md))
}

/** Jméno jazyka pro štítek u názvu ("německy") — přes `values/`, jako zbytek appky. */
@Composable
private fun productNameLangLabel(lang: String): String = when (lang) {
  "cs" -> stringResource(R.string.lang_cs)
  "sk" -> stringResource(R.string.lang_sk)
  "en" -> stringResource(R.string.lang_en)
  "pl" -> stringResource(R.string.lang_pl)
  "de" -> stringResource(R.string.lang_de)
  else -> lang
}
