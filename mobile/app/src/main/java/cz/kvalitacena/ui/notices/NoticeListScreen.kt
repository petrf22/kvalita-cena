package cz.kvalitacena.ui.notices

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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import cz.kvalitacena.AppContainer
import cz.kvalitacena.R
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
 * testů a ocenění, nejnovější první, s filtrem sentimentu a druhu. Položka je [NoticeCard]
 * v zkrácené podobě: zboží z vazeb (miniatura a název) vede na detail zboží, zdroj do prohlížeče.
 *
 * Čtyři stavy (docs/design.md): načítání přes celou obrazovku, dokud nedorazí první odpověď;
 * prázdný seznam bez filtru jako [StateMessage], prázdný filtr krátkou zprávou s jeho zrušením;
 * chyba s „Zkusit znovu"; bez signálu pruh [OfflineBanner] a po návratu signálu se seznam
 * načte sám — offline appka nic neodesílá, jen čte, takže tu není co „odeslat později".
 */
@Composable
fun NoticeListScreen(onProductClick: (String) -> Unit) {
  val viewModel: NoticeListViewModel = viewModel(
    factory = viewModelFactory { initializer { NoticeListViewModel(AppContainer.graphQlClient) } },
  )
  val online by AppContainer.networkMonitor.online.collectAsState()

  // Po návratu signálu načíst, co offline nešlo (první stránka i donačtení).
  LaunchedEffect(online) {
    if (!online) return@LaunchedEffect
    if (viewModel.error != null) viewModel.refresh()
    else if (viewModel.loadMoreError != null) viewModel.retryLoadMore()
  }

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
      !viewModel.hasFilter && viewModel.items.isEmpty() && !viewModel.loading && viewModel.error == null -> StateMessage(
        title = stringResource(R.string.notices_empty_title),
        text = stringResource(R.string.notices_empty_text),
      )
      else -> NoticeList(viewModel, online, onProductClick)
    }
  }
}

@Composable
private fun NoticeList(viewModel: NoticeListViewModel, online: Boolean, onProductClick: (String) -> Unit) {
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
    item(key = "filters") {
      NoticeFilters(
        sentiment = viewModel.sentiment,
        kind = viewModel.kind,
        kindScroll = kindScroll,
        onSentiment = viewModel::selectSentiment,
        onKind = viewModel::toggleKind,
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
    if (viewModel.hasFilter && viewModel.items.isEmpty() && !viewModel.loading && viewModel.error == null) {
      item(key = "filter-empty") {
        Column(
          Modifier.fillMaxWidth().padding(vertical = Spacing.lg),
          horizontalAlignment = Alignment.CenterHorizontally,
          verticalArrangement = Arrangement.spacedBy(Spacing.sm),
        ) {
          Text(
            stringResource(R.string.notices_filter_empty),
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
          )
          TextButton(onClick = viewModel::clearFilters) { Text(stringResource(R.string.notices_filter_clear)) }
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
