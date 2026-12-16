package cz.kvalitacena.ui.notices

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.ScrollState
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
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import cz.kvalitacena.AppContainer
import cz.kvalitacena.BuildConfig
import cz.kvalitacena.R
import cz.kvalitacena.network.Category
import cz.kvalitacena.notice.NoticeNotifications
import cz.kvalitacena.notice.NoticeWork
import cz.kvalitacena.ui.common.NOTICE_NEGATIVE
import cz.kvalitacena.ui.common.NOTICE_POSITIVE
import cz.kvalitacena.ui.common.NoticeCard
import cz.kvalitacena.ui.common.NoticeTone
import cz.kvalitacena.ui.common.OfflineBanner
import cz.kvalitacena.ui.common.StateMessage
import cz.kvalitacena.ui.common.kindsForSentiment
import cz.kvalitacena.ui.common.noticeIconRes
import cz.kvalitacena.ui.common.noticeKindLabel
import cz.kvalitacena.ui.common.noticeTone
import cz.kvalitacena.ui.common.sentimentOfKind
import cz.kvalitacena.ui.theme.Spacing

/** Kolik položek před koncem seznamu se začne načítat další stránka (stejně jako hledání). */
private const val LOAD_MORE_THRESHOLD = 3

/**
 * Seznam upozornění ke zboží (docs/upozorneni.md) — stažení z prodeje, nálezy úřadů, výsledky
 * testů a ocenění, nejnovější první, s filtrem sentimentu a druhu a s nastavením „Země zdroje"
 * a „Kategorie" (jen v telefonu, [NoticeFilterSheet]). Položka je [NoticeCard] ve zkrácené
 * podobě: zboží z vazeb (miniatura a název) vede na detail zboží, zdroj do prohlížeče.
 *
 * Přihlášenému nad seznamem sekce „Týká se tvého zboží" (`myNoticeMatches` — zboží z jeho cen
 * a potvrzených účtenek, bez ohledu na zemi zdroje) s nabídkou oznámení o nových nálezech
 * (notice/NoticeWork.kt — kontroluje telefon sám, žádný push).
 *
 * Čtyři stavy (docs/design.md): načítání přes celou obrazovku, dokud nedorazí první odpověď;
 * prázdno bez jakéhokoli filtru jako [StateMessage], prázdný filtr krátkou zprávou s jeho
 * zrušením nebo úpravou; chyba s „Zkusit znovu"; bez signálu pruh [OfflineBanner] a po návratu
 * signálu se seznam načte sám — offline appka nic neodesílá, jen čte, takže tu není co
 * „odeslat později". Sekce vlastního zboží má stejné stavy v malém.
 */
@Composable
fun NoticeListScreen(onProductClick: (String) -> Unit, onOpenAccount: () -> Unit) {
  val viewModel: NoticeListViewModel = viewModel(
    factory = viewModelFactory {
      initializer {
        NoticeListViewModel(
          AppContainer.graphQlClient,
          AppContainer.noticeFilterStore,
          AppContainer.countryStore,
          AppContainer.authRepository,
          AppContainer.noticePrefs,
        )
      }
    },
  )
  val context = LocalContext.current
  val online by AppContainer.networkMonitor.online.collectAsState()
  val loggedIn by AppContainer.authRepository.isLoggedIn.collectAsState()
  val sessionKnown by AppContainer.authRepository.sessionKnown.collectAsState()
  var filterSheetOpen by rememberSaveable { mutableStateOf(false) }

  // Stav přihlášení z uloženého refresh tokenu (isLoggedIn), nikdy z access tokenu. Návrat
  // z detailu zboží sekci znovu nenačítá; odhlášení za běhu ji schová.
  LaunchedEffect(loggedIn, sessionKnown) {
    if (loggedIn) {
      if (!viewModel.ownLoaded && !viewModel.ownLoading) viewModel.loadOwn()
    } else if (sessionKnown) {
      viewModel.clearOwn()
    }
  }
  // Oznámení o nových upozorněních říká totéž, co sekce právě ukázala.
  LaunchedEffect(viewModel.ownLoaded) {
    if (viewModel.ownLoaded) NoticeNotifications.cancel(context)
  }

  // Po návratu signálu načíst, co offline nešlo (první stránka i donačtení, sekce, kategorie).
  LaunchedEffect(online) {
    if (!online) return@LaunchedEffect
    if (viewModel.error != null) viewModel.refresh()
    else if (viewModel.loadMoreError != null) viewModel.retryLoadMore()
    if (loggedIn && viewModel.ownError != null) viewModel.loadOwn()
    if (viewModel.categoriesError != null) viewModel.loadOptions()
  }

  val showOwn = loggedIn
  val noFilterAtAll = !viewModel.hasFilter && !viewModel.hasSourceFilter
  Column(Modifier.fillMaxSize()) {
    if (!online) OfflineBanner(stringResource(R.string.notices_offline_banner))
    when {
      !viewModel.loadedOnce && viewModel.error == null -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        CircularProgressIndicator()
      }
      !viewModel.loadedOnce -> StateMessage(
        title = stringResource(if (online) R.string.notices_error_title else R.string.notices_offline_title),
        text = if (online) viewModel.error?.asString() else stringResource(R.string.notices_offline_text),
        actionLabel = stringResource(R.string.common_retry),
        onAction = viewModel::refresh,
      )
      // Bez filtru prázdno = žádné aktivní upozornění vůbec; filtry by tu neměly co nabídnout.
      // Přihlášenému se ale ukáže seznam — sekce vlastního zboží má vlastní prázdný stav.
      noFilterAtAll && !showOwn && viewModel.items.isEmpty() && !viewModel.loading && viewModel.error == null ->
        StateMessage(
          title = stringResource(R.string.notices_empty_title),
          text = stringResource(R.string.notices_empty_text),
        )
      else -> NoticeList(
        viewModel = viewModel,
        online = online,
        showOwn = showOwn,
        showLoginHint = sessionKnown && !loggedIn,
        onProductClick = onProductClick,
        onOpenAccount = onOpenAccount,
        onEditSource = { filterSheetOpen = true },
      )
    }
  }

  if (filterSheetOpen) {
    NoticeFilterSheet(
      appCountry = viewModel.appCountry,
      initialCountries = viewModel.countries.toSet(),
      initialCategories = viewModel.categories.toSet(),
      knownCountries = viewModel.knownCountries,
      rootCategories = viewModel.rootCategories,
      categoriesLoading = viewModel.categoriesLoading,
      categoriesError = viewModel.categoriesError,
      online = online,
      onRetryCategories = viewModel::loadOptions,
      onApply = { countries, categories ->
        filterSheetOpen = false
        viewModel.applySourceFilter(countries, categories)
      },
    )
  }
}

@Composable
private fun NoticeList(
  viewModel: NoticeListViewModel,
  online: Boolean,
  showOwn: Boolean,
  showLoginHint: Boolean,
  onProductClick: (String) -> Unit,
  onOpenAccount: () -> Unit,
  onEditSource: () -> Unit,
) {
  val listState = rememberLazyListState()
  // Mimo položku LazyColumn, ať řada druhů po odrolování a návratu nezačíná znovu od kraje.
  val kindScroll = rememberScrollState()
  val shouldLoadMore by remember {
    derivedStateOf {
      val lastVisible = listState.layoutInfo.visibleItemsInfo.lastOrNull()?.index ?: 0
      lastVisible >= listState.layoutInfo.totalItemsCount - LOAD_MORE_THRESHOLD
    }
  }
  LaunchedEffect(shouldLoadMore, viewModel.items.size) {
    if (shouldLoadMore) viewModel.loadMore()
  }

  LazyColumn(
    state = listState,
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(Spacing.lg),
    verticalArrangement = Arrangement.spacedBy(Spacing.md),
  ) {
    item(key = "intro") {
      Text(
        stringResource(R.string.notices_intro),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
    }
    if (showOwn) {
      ownSection(viewModel, online, onProductClick)
      item(key = "all-header") {
        Text(
          stringResource(R.string.notices_all_title),
          style = MaterialTheme.typography.titleMedium,
          modifier = Modifier.padding(top = Spacing.lg),
        )
      }
    } else if (showLoginHint) {
      item(key = "own-login") { OwnLoginHint(onOpenAccount) }
    }
    item(key = "filters") {
      NoticeFilters(
        sentiment = viewModel.sentiment,
        kind = viewModel.kind,
        kindScroll = kindScroll,
        onSentiment = viewModel::selectSentiment,
        onKind = viewModel::toggleKind,
      )
    }
    item(key = "source-filter") {
      SourceFilterSummary(
        appCountry = viewModel.appCountry,
        countries = viewModel.countries,
        categories = viewModel.categories,
        rootCategories = viewModel.rootCategories,
        onEdit = onEditSource,
      )
    }
    if (viewModel.loading) {
      item(key = "loading") {
        Box(Modifier.fillMaxWidth().padding(Spacing.lg), contentAlignment = Alignment.Center) {
          CircularProgressIndicator()
        }
      }
    }
    viewModel.error?.let { message ->
      item(key = "error") {
        Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
          Text(
            if (online) message.asString() else stringResource(R.string.notices_offline_text),
            style = MaterialTheme.typography.bodySmall,
            color = if (online) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
          )
          TextButton(onClick = viewModel::refresh) { Text(stringResource(R.string.common_retry)) }
        }
      }
    }
    items(viewModel.items, key = { it.id }) { notice ->
      NoticeCard(notice = notice, onProductClick = onProductClick, collapsible = true)
    }
    if (viewModel.items.isEmpty() && !viewModel.loading && viewModel.error == null) {
      item(key = "list-empty") {
        when {
          viewModel.hasFilter -> ListEmpty(
            text = stringResource(R.string.notices_filter_empty),
            actionLabel = stringResource(R.string.notices_filter_clear),
            onAction = viewModel::clearFilters,
          )
          viewModel.hasSourceFilter -> ListEmpty(
            text = stringResource(R.string.notices_source_empty),
            actionLabel = stringResource(R.string.notices_source_edit),
            onAction = onEditSource,
          )
          else -> ListEmpty(text = stringResource(R.string.notices_empty_text))
        }
      }
    }
    if (viewModel.loadingMore) {
      item(key = "loading-more") {
        Box(Modifier.fillMaxWidth().padding(Spacing.lg), contentAlignment = Alignment.Center) {
          CircularProgressIndicator()
        }
      }
    }
    viewModel.loadMoreError?.let { message ->
      item(key = "load-more-error") {
        Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally) {
          Text(
            if (online) message.asString() else stringResource(R.string.notices_offline_text),
            style = MaterialTheme.typography.bodySmall,
            color = if (online) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
          )
          TextButton(onClick = viewModel::retryLoadMore) { Text(stringResource(R.string.common_retry)) }
        }
      }
    }
  }
}

/**
 * Sekce „Týká se tvého zboží" — zboží z vlastních cen a potvrzených účtenek (server počítá na
 * vyžádání, nic neukládá). Filtruje se jen kategoriemi, ne zemí: nález z Německa se týká
 * stejného EAN. Stavy v malém: načítání, chyba s opakováním (offline jiným textem), prázdno.
 */
private fun LazyListScope.ownSection(viewModel: NoticeListViewModel, online: Boolean, onProductClick: (String) -> Unit) {
  item(key = "own-header") {
    Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
      Text(stringResource(R.string.notices_own_title), style = MaterialTheme.typography.titleMedium)
      Text(
        stringResource(R.string.notices_own_hint),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
    }
  }
  val error = viewModel.ownError
  when {
    error != null -> item(key = "own-error") {
      Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
        Text(
          if (online) error.asString() else stringResource(R.string.notices_own_offline),
          style = MaterialTheme.typography.bodySmall,
          color = if (online) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
        )
        TextButton(onClick = viewModel::loadOwn) { Text(stringResource(R.string.common_retry)) }
      }
    }
    !viewModel.ownLoaded || viewModel.ownLoading -> item(key = "own-loading") {
      Box(Modifier.fillMaxWidth().padding(Spacing.sm), contentAlignment = Alignment.Center) {
        CircularProgressIndicator()
      }
    }
    viewModel.ownGroups.isEmpty() -> item(key = "own-empty") {
      Text(
        stringResource(
          if (viewModel.categories.isEmpty()) R.string.notices_own_empty else R.string.notices_own_empty_filtered,
        ),
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
    }
    else -> items(viewModel.ownGroups, key = { "own-${it.notice.id}" }) { group ->
      NoticeCard(
        notice = group.notice,
        onProductClick = onProductClick,
        collapsible = true,
        ownProducts = group.products,
        isNew = group.notice.id in viewModel.ownNewIds,
      )
    }
  }
  item(key = "own-notifications") { NotificationOffer() }
}

/**
 * Nabídka oznámení o nových upozorněních k vlastnímu zboží (Android 13+ bez oprávnění). Appka
 * se sama při startu neptá — jen tady, na místě, kde je vidět, k čemu oznámení je, a jen
 * jednou (stejně jako u účtenek po prvním odeslání). V debug buildu navíc kontrola hned.
 */
@Composable
private fun NotificationOffer() {
  val context = LocalContext.current
  val prefs = AppContainer.noticePrefs
  var needsPermission by remember { mutableStateOf(NoticeNotifications.needsPermission(context)) }
  var asked by remember { mutableStateOf(prefs.notificationPermissionAsked) }
  val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {
    needsPermission = NoticeNotifications.needsPermission(context)
  }
  Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
    if (needsPermission && !asked) {
      Text(
        stringResource(R.string.notices_own_notifications_offer),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
      OutlinedButton(onClick = {
        asked = true
        prefs.notificationPermissionAsked = true
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          launcher.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
      }) {
        Text(stringResource(R.string.notices_own_notifications_enable))
      }
    }
    if (BuildConfig.DEBUG) {
      TextButton(onClick = { NoticeWork.checkNow(context.applicationContext) }) {
        Text(stringResource(R.string.notices_debug_check_now))
      }
    }
  }
}

/** Anonymovi: sekce vlastního zboží existuje, jen potřebuje přihlášení. */
@Composable
private fun OwnLoginHint(onOpenAccount: () -> Unit) {
  Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
    Text(
      stringResource(R.string.notices_own_login_hint),
      style = MaterialTheme.typography.bodySmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    TextButton(onClick = onOpenAccount, contentPadding = PaddingValues(vertical = Spacing.xs)) {
      Text(stringResource(R.string.login_sign_in))
    }
  }
}

/** Prázdný seznam pod filtry — říká proč a nabízí, co s tím. */
@Composable
private fun ListEmpty(text: String, actionLabel: String? = null, onAction: (() -> Unit)? = null) {
  Column(
    Modifier.fillMaxWidth().padding(vertical = Spacing.lg),
    horizontalAlignment = Alignment.CenterHorizontally,
    verticalArrangement = Arrangement.spacedBy(Spacing.sm),
  ) {
    Text(
      text,
      style = MaterialTheme.typography.bodyMedium,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
      textAlign = TextAlign.Center,
    )
    if (actionLabel != null && onAction != null) {
      TextButton(onClick = onAction) { Text(actionLabel) }
    }
  }
}

/**
 * Co seznam zrovna ukazuje podle nastavení — země zdroje a kategorie jedním řádkem, „Upravit"
 * otevře [NoticeFilterSheet]. Nastavení se pamatuje, takže musí být vidět, jinak by „málo
 * upozornění" vypadalo jako chyba.
 */
@Composable
private fun SourceFilterSummary(
  appCountry: String,
  countries: List<String>,
  categories: List<String>,
  rootCategories: List<Category>,
  onEdit: () -> Unit,
) {
  val countriesText = if (countries.isEmpty()) {
    stringResource(R.string.notices_source_summary_all)
  } else {
    orderedCountries(countries, appCountry).joinToString(", ") { it.second }
  }
  val otherLabel = stringResource(R.string.notices_category_other)
  val categoriesText = if (categories.isEmpty()) {
    stringResource(R.string.notices_source_summary_all)
  } else {
    // Pořadí jako v panelu (strom kategorií, „Ostatní" na konci); dokud číselník nedorazí, slug.
    val ordered = rootCategories.filter { it.slug in categories }.map { it.name } +
      categories.filter { slug -> slug != NOTICE_CATEGORY_OTHER && rootCategories.none { it.slug == slug } } +
      listOfNotNull(otherLabel.takeIf { NOTICE_CATEGORY_OTHER in categories })
    ordered.joinToString(", ")
  }
  Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
      Text(
        stringResource(R.string.notices_source_countries_summary, countriesText),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
      Text(
        stringResource(R.string.notices_source_categories_summary, categoriesText),
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
    }
    TextButton(onClick = onEdit) { Text(stringResource(R.string.common_edit)) }
  }
}

/**
 * Filtr: sentiment (vše / varování / pozitivní) a pod ním druhy, které k němu patří. Druh má
 * ikonu svého tónu, ať je i v řadě čipů vidět, co je varování a co ocenění.
 */
@Composable
private fun NoticeFilters(
  sentiment: String?,
  kind: String?,
  kindScroll: ScrollState,
  onSentiment: (String?) -> Unit,
  onKind: (String) -> Unit,
) {
  Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
    Row(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
      listOf(
        null to R.string.notices_filter_all,
        NOTICE_NEGATIVE to R.string.notices_filter_negative,
        NOTICE_POSITIVE to R.string.notices_filter_positive,
      ).forEach { (value, label) ->
        FilterChip(
          selected = sentiment == value,
          onClick = { onSentiment(value) },
          label = { Text(stringResource(label)) },
        )
      }
    }
    Row(Modifier.fillMaxWidth().horizontalScroll(kindScroll), horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
      kindsForSentiment(sentiment).forEach { value ->
        // Typická závažnost druhu (docs/upozorneni.md) — HIGH má jen stažení z prodeje.
        val tone: NoticeTone = noticeTone(sentimentOfKind(value), if (value == "RECALL") "HIGH" else "INFO")
        FilterChip(
          selected = kind == value,
          onClick = { onKind(value) },
          label = { Text(noticeKindLabel(value)) },
          leadingIcon = {
            Icon(
              painterResource(noticeIconRes(tone)),
              contentDescription = null,
              modifier = Modifier.size(FilterChipDefaults.IconSize),
            )
          },
        )
      }
    }
  }
}
