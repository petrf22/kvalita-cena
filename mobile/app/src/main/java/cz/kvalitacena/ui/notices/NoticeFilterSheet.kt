package cz.kvalitacena.ui.notices

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.res.stringResource
import cz.kvalitacena.R
import cz.kvalitacena.network.Category
import cz.kvalitacena.ui.common.NOTICE_COUNTRY_EU
import cz.kvalitacena.ui.common.UiText
import cz.kvalitacena.ui.common.noticeCountryName
import cz.kvalitacena.ui.theme.Spacing
import java.text.Collator

/**
 * Panel „Země zdroje" a „Kategorie" nad seznamem upozornění. Výběr se ukládá jen v telefonu
 * (ui/settings/NoticeFilterStore.kt) a projeví se po zavření panelu — tlačítkem i stažením
 * dolů, ať platí, co uživatel vidí zaškrtnuté, a seznam se nenačítá znovu po každém čipu.
 *
 * Prázdný výběr = „Všechny" (čip, který je zapnutý, když žádná konkrétní volba není) — stejný
 * význam, jaký má prázdný seznam pro server.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun NoticeFilterSheet(
  appCountry: String,
  initialCountries: Set<String>,
  initialCategories: Set<String>,
  knownCountries: List<String>,
  rootCategories: List<Category>,
  categoriesLoading: Boolean,
  categoriesError: UiText?,
  online: Boolean,
  onRetryCategories: () -> Unit,
  onApply: (countries: Set<String>, categories: Set<String>) -> Unit,
) {
  val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
  var countries by remember { mutableStateOf(initialCountries) }
  var categories by remember { mutableStateOf(initialCategories) }

  ModalBottomSheet(onDismissRequest = { onApply(countries, categories) }, sheetState = sheetState) {
    Column(
      Modifier.fillMaxWidth().verticalScroll(rememberScrollState())
        .padding(horizontal = Spacing.lg).padding(bottom = Spacing.xl),
      verticalArrangement = Arrangement.spacedBy(Spacing.md),
    ) {
      Text(stringResource(R.string.notices_source_title), style = MaterialTheme.typography.titleMedium)

      Column(verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
        Text(stringResource(R.string.notices_source_countries_label), style = MaterialTheme.typography.titleSmall)
        Text(
          stringResource(R.string.notices_source_countries_hint),
          style = MaterialTheme.typography.bodySmall,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        FlowRow(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
          FilterChip(
            selected = countries.isEmpty(),
            onClick = { countries = emptySet() },
            label = { Text(stringResource(R.string.notices_source_countries_all)) },
          )
          orderedCountries(noticeCountryOptions(appCountry, knownCountries, countries), appCountry).forEach { (code, name) ->
            FilterChip(
              selected = code in countries,
              onClick = { countries = toggleChoice(countries, code) },
              label = { Text(name) },
            )
          }
        }
      }

      Column(verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
        Text(stringResource(R.string.notices_source_categories_label), style = MaterialTheme.typography.titleSmall)
        Text(
          stringResource(R.string.notices_source_categories_hint),
          style = MaterialTheme.typography.bodySmall,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        when {
          rootCategories.isEmpty() && categoriesLoading -> Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
          }
          rootCategories.isEmpty() -> Column(verticalArrangement = Arrangement.spacedBy(Spacing.xs)) {
            Text(
              if (online) categoriesError?.asString().orEmpty() else stringResource(R.string.notices_source_categories_offline),
              style = MaterialTheme.typography.bodySmall,
              color = if (online) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
            )
            TextButton(onClick = onRetryCategories) { Text(stringResource(R.string.common_retry)) }
          }
          else -> FlowRow(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
            FilterChip(
              selected = categories.isEmpty(),
              onClick = { categories = emptySet() },
              label = { Text(stringResource(R.string.notices_source_categories_all)) },
            )
            rootCategories.forEach { category ->
              FilterChip(
                selected = category.slug in categories,
                onClick = { categories = toggleChoice(categories, category.slug) },
                label = { Text(category.name) },
              )
            }
            FilterChip(
              selected = NOTICE_CATEGORY_OTHER in categories,
              onClick = { categories = toggleChoice(categories, NOTICE_CATEGORY_OTHER) },
              label = { Text(stringResource(R.string.notices_category_other)) },
            )
          }
        }
      }

      Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(Spacing.sm, Alignment.End)) {
        TextButton(onClick = {
          countries = defaultNoticeCountries(appCountry)
          categories = emptySet()
        }) {
          Text(stringResource(R.string.notices_source_reset))
        }
        Button(onClick = { onApply(countries, categories) }) { Text(stringResource(R.string.notices_source_done)) }
      }
    }
  }
}

/**
 * Země s lokalizovaným názvem: země appky a EU napřed (výchozí výběr), ostatní abecedně podle
 * názvu v jazyce appky — kódy by Čechovi seřadily Německo (DE) před Českem (CZ) jen náhodou.
 */
@Composable
internal fun orderedCountries(codes: Collection<String>, appCountry: String): List<Pair<String, String>> {
  val collator = Collator.getInstance(LocalConfiguration.current.locales[0])
  val named = codes.distinct().map { it to noticeCountryName(it) }
  val pinned = listOf(appCountry, NOTICE_COUNTRY_EU)
  val head = pinned.mapNotNull { code -> named.find { it.first == code } }
  val tail = named.filter { it.first !in pinned }.sortedWith { a, b -> collator.compare(a.second, b.second) }
  return head + tail
}
