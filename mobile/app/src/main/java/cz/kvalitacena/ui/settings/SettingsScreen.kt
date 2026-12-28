package cz.kvalitacena.ui.settings

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenu
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ExposedDropdownMenuAnchorType
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import cz.kvalitacena.AppContainer
import cz.kvalitacena.R
import cz.kvalitacena.network.CountryInfo
import cz.kvalitacena.ui.common.KNOWN_COUNTRIES
import cz.kvalitacena.ui.common.SingleLineTextField
import cz.kvalitacena.ui.common.countryNameRes
import cz.kvalitacena.ui.feedback.FeedbackUnreadBadge
import cz.kvalitacena.ui.theme.Spacing
import cz.kvalitacena.ui.receipt.capture.CaptureThresholds

/**
 * Záložka "Nastavení" — jen samotné nastavování (jazyk/země/měna) + odkazy na "O aplikaci"
 * a právní dokumenty. Sekce Zdroje dat (ODbL požadavek "UI vždy uvede zdroj",
 * docs/datovy-model.md) a řádek s verzí appky se přesunuly do [cz.kvalitacena.ui.about.AboutScreen]
 * — tady zůstal jen odkaz. Přepínač jazyka (docs/lokalizace.md) je jediné místo v appce, kde
 * jde volba jazyka nastavit ručně — mobilní protějšek webové
 * frontend/src/app/features/settings/settings-page.ts.
 *
 * Přepínač zobrazovací měny (docs/lokalizace.md, "Kurzovní lístek a zobrazovací měna") je druhá,
 * nezávislá volba — [DisplayCurrency] `null` (měna obchodu) je výchozí, appka pak vůbec
 * neposílá X-Display-Currency a nic nepřepočítává ([DisplayCurrencyStore]).
 *
 * Odpočet před snímáním účtenky (docs/ai.md, `START_DELAY_CHOICES`) je jen lokální volba
 * v `ReceiptPrefs` — na server nejde a platí od příštího otevření snímání.
 */
@Composable
fun SettingsScreen(
  onOpenAbout: () -> Unit = {},
  onOpenFeedback: () -> Unit = {},
  onOpenTerms: () -> Unit = {},
  onOpenPrivacy: () -> Unit = {},
) {
  var countryOptions by remember { mutableStateOf<List<CountryInfo>>(emptyList()) }
  LaunchedEffect(Unit) {
    // Číselník je jen doplněk pro select options — výpadek appku nesmí zablokovat, zůstane
    // statický fallback KNOWN_COUNTRIES.
    runCatching { AppContainer.graphQlClient.countries() }.onSuccess {
      countryOptions = it
      // Číselník nese i výchozí jazyk země (app.i18n.country-locale) — formulář zboží podle
      // něj nabízí druhý jazyk názvu, takže si ho CountryStore odloží do prefs.
      AppContainer.countryStore.applyCountries(it)
    }
  }

  Column(modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(Spacing.lg)) {
    Text(stringResource(R.string.settings_title), style = MaterialTheme.typography.headlineSmall)
    Spacer()

    val current = currentAppLang()
    LanguageDropdown(selected = current, onSelect = { LocaleController.setLang(it) })
    Spacer()
    HorizontalDivider()
    Spacer()

    val countryStore = AppContainer.countryStore
    val availableCountries = countryOptions.map { it.code }.ifEmpty { KNOWN_COUNTRIES.toList() }
    CountryDropdown(
      selected = countryStore.country,
      options = availableCountries,
      onSelect = { code ->
        countryStore.select(code)
        countryStore.applyCountries(countryOptions)
        AppContainer.countrySync.onSelected()
      },
    )
    Spacer()
    Text(
      stringResource(R.string.settings_country_note),
      style = MaterialTheme.typography.bodySmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    Spacer()
    HorizontalDivider()
    Spacer()

    val store = AppContainer.displayCurrencyStore
    val currentCurrency = store.currency
    CurrencyDropdown(selected = currentCurrency, onSelect = { store.select(it) })
    Spacer()
    Text(
      stringResource(R.string.settings_currency_note),
      style = MaterialTheme.typography.bodySmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    Spacer()
    HorizontalDivider()
    Spacer()

    val radiusStore = AppContainer.nearbyRadiusStore
    NearbyRadiusDropdown(selected = radiusStore.radius, onSelect = { radiusStore.select(it) })
    Spacer()
    Text(
      stringResource(R.string.settings_nearby_radius_note),
      style = MaterialTheme.typography.bodySmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    Spacer()
    HorizontalDivider()
    Spacer()

    val autoOpenMapStore = AppContainer.autoOpenMapStore
    Row(
      modifier = Modifier.fillMaxWidth().toggleable(
        value = autoOpenMapStore.enabled,
        role = Role.Switch,
        onValueChange = { autoOpenMapStore.select(it) },
      ),
      horizontalArrangement = Arrangement.spacedBy(Spacing.sm),
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Text(
        stringResource(R.string.settings_auto_open_map),
        style = MaterialTheme.typography.bodyLarge,
        modifier = Modifier.weight(1f),
      )
      Switch(checked = autoOpenMapStore.enabled, onCheckedChange = null)
    }
    Spacer()
    Text(
      stringResource(R.string.settings_auto_open_map_note),
      style = MaterialTheme.typography.bodySmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    Spacer()
    HorizontalDivider()
    Spacer()

    val receiptPrefs = AppContainer.receiptPrefs
    var captureDelay by remember { mutableIntStateOf(receiptPrefs.captureStartDelaySeconds) }
    CaptureDelayDropdown(
      selected = captureDelay,
      onSelect = {
        receiptPrefs.captureStartDelaySeconds = it
        captureDelay = it
      },
    )
    Spacer()
    Text(
      stringResource(R.string.settings_capture_delay_note),
      style = MaterialTheme.typography.bodySmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    Spacer()
    HorizontalDivider()
    Spacer()

    Text(
      stringResource(R.string.settings_about_link),
      style = MaterialTheme.typography.bodyMedium,
      color = MaterialTheme.colorScheme.primary,
      modifier = Modifier.clickable(onClick = onOpenAbout),
    )
    Spacer()
    // Odznak s nepřečtenými odpověďmi správce (zpětná vazba) — stejný počet jako na záložce.
    val feedbackUnread by AppContainer.feedbackUnread.count.collectAsState()
    Row(
      modifier = Modifier.clickable(onClick = onOpenFeedback),
      horizontalArrangement = Arrangement.spacedBy(Spacing.sm),
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Text(
        stringResource(R.string.settings_feedback_link),
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.primary,
      )
      if (feedbackUnread > 0) FeedbackUnreadBadge(feedbackUnread)
    }
    Spacer()
    HorizontalDivider()
    Spacer()

    Text(stringResource(R.string.settings_legal_title), style = MaterialTheme.typography.titleMedium)
    Spacer()
    Text(
      stringResource(R.string.settings_terms_link),
      style = MaterialTheme.typography.bodyMedium,
      color = MaterialTheme.colorScheme.primary,
      modifier = Modifier.clickable(onClick = onOpenTerms),
    )
    Spacer()
    Text(
      stringResource(R.string.settings_privacy_link),
      style = MaterialTheme.typography.bodyMedium,
      color = MaterialTheme.colorScheme.primary,
      modifier = Modifier.clickable(onClick = onOpenPrivacy),
    )
  }
}

@Composable
private fun Spacer() {
  androidx.compose.foundation.layout.Spacer(modifier = Modifier.height(Spacing.md))
}

/**
 * Combobox místo dřívější řady `FilterChip` (jedna na jazyk) — s přibývajícími jazyky/měnami
 * (docs/lokalizace.md počítá s dalšími) by řádek chipů přetekl na malých obrazovkách. Stejná
 * `ExposedDropdownMenuBox` konvence jako `PriceKindDropdown`/`QuantityBasisDropdown`
 * (ui/price/PriceEntryScreen.kt).
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun LanguageDropdown(selected: AppLang, onSelect: (AppLang) -> Unit) {
  var expanded by remember { mutableStateOf(false) }

  ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = it }) {
    SingleLineTextField(
      value = selected.endonym,
      onValueChange = {},
      readOnly = true,
      label = stringResource(R.string.settings_language),
      trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
      modifier = Modifier.menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable).fillMaxWidth(),
    )
    ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
      AppLang.entries.forEach { lang ->
        DropdownMenuItem(
          text = { Text(lang.endonym) },
          onClick = {
            onSelect(lang)
            expanded = false
          },
        )
      }
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CountryDropdown(selected: String, options: List<String>, onSelect: (String) -> Unit) {
  var expanded by remember { mutableStateOf(false) }

  ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = it }) {
    SingleLineTextField(
      value = stringResource(countryNameRes(selected)),
      onValueChange = {},
      readOnly = true,
      label = stringResource(R.string.settings_country),
      trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
      modifier = Modifier.menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable).fillMaxWidth(),
    )
    ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
      options.forEach { code ->
        DropdownMenuItem(
          text = { Text(stringResource(countryNameRes(code))) },
          onClick = {
            onSelect(code)
            expanded = false
          },
        )
      }
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CurrencyDropdown(selected: DisplayCurrency?, onSelect: (DisplayCurrency?) -> Unit) {
  var expanded by remember { mutableStateOf(false) }
  val storeDefaultLabel = stringResource(R.string.settings_currency_store_default)

  ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = it }) {
    SingleLineTextField(
      value = selected?.code ?: storeDefaultLabel,
      onValueChange = {},
      readOnly = true,
      label = stringResource(R.string.settings_currency),
      trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
      modifier = Modifier.menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable).fillMaxWidth(),
    )
    ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
      DropdownMenuItem(
        text = { Text(storeDefaultLabel) },
        onClick = {
          onSelect(null)
          expanded = false
        },
      )
      DisplayCurrency.entries.forEach { currency ->
        DropdownMenuItem(
          text = { Text(currency.code) },
          onClick = {
            onSelect(currency)
            expanded = false
          },
        )
      }
    }
  }
}

/**
 * Okruh hledání obchodů v okolí ([NearbyRadiusStore]) — od 2026-09 se obchody v okolí hledají
 * samy při otevření zápisu ceny, takže "okolí" musí jít nastavit; dřív to byla natvrdo
 * pětikilometrová konstanta v GraphQlClient, o které uživatel nevěděl.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NearbyRadiusDropdown(selected: NearbyRadius, onSelect: (NearbyRadius) -> Unit) {
  var expanded by remember { mutableStateOf(false) }

  ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = it }) {
    SingleLineTextField(
      value = stringResource(selected.labelRes),
      onValueChange = {},
      readOnly = true,
      label = stringResource(R.string.settings_nearby_radius),
      trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
      modifier = Modifier.menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable).fillMaxWidth(),
    )
    ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
      NearbyRadius.entries.forEach { option ->
        DropdownMenuItem(
          text = { Text(stringResource(option.labelRes)) },
          onClick = {
            onSelect(option)
            expanded = false
          },
        )
      }
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CaptureDelayDropdown(selected: Int, onSelect: (Int) -> Unit) {
  var expanded by remember { mutableStateOf(false) }

  ExposedDropdownMenuBox(expanded = expanded, onExpandedChange = { expanded = it }) {
    SingleLineTextField(
      value = stringResource(R.string.settings_capture_delay_option, selected),
      onValueChange = {},
      readOnly = true,
      label = stringResource(R.string.settings_capture_delay),
      trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(expanded = expanded) },
      modifier = Modifier.menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable).fillMaxWidth(),
    )
    ExposedDropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
      CaptureThresholds.START_DELAY_CHOICES.forEach { seconds ->
        DropdownMenuItem(
          text = { Text(stringResource(R.string.settings_capture_delay_option, seconds)) },
          onClick = {
            onSelect(seconds)
            expanded = false
          },
        )
      }
    }
  }
}
