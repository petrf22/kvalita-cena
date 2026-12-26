package cz.kvalitacena.ui.search

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.lifecycle.compose.LifecycleResumeEffect
import cz.kvalitacena.AppContainer
import cz.kvalitacena.R
import cz.kvalitacena.ui.common.countryNameRes
import cz.kvalitacena.ui.common.countryToOffer
import cz.kvalitacena.ui.theme.Spacing

/**
 * Nabídka přepnout zemi, když je telefon v síti jiného státu, než je v Nastavení. Nikdy
 * nepřepne sama — země patří k účtu a změní se i na webu. „Teď ne" platí pro danou zemi, dokud
 * se telefon nevrátí do sítě země z Nastavení. Funguje i bez připojení (volba se odešle později,
 * CountrySync).
 */
@Composable
fun CountryOfferCard(modifier: Modifier = Modifier) {
  val store = AppContainer.countryStore
  var network by remember { mutableStateOf(AppContainer.networkCountry.current()) }
  LifecycleResumeEffect(Unit) {
    network = AppContainer.networkCountry.current()
    onPauseOrDispose {}
  }
  LaunchedEffect(network, store.country) {
    if (network == store.country) store.dismissOffer(null)
  }
  val offered = countryToOffer(network, store.country, store.dismissedOffer) ?: return

  OutlinedCard(modifier = modifier.fillMaxWidth()) {
    Column(Modifier.padding(Spacing.lg), verticalArrangement = Arrangement.spacedBy(Spacing.md)) {
      Text(
        stringResource(R.string.country_offer_text, stringResource(countryNameRes(offered))),
        style = MaterialTheme.typography.bodyMedium,
      )
      FlowRow(horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
        Button(onClick = {
          store.select(offered)
          AppContainer.countrySync.onSelected()
        }) { Text(stringResource(R.string.country_offer_switch)) }
        TextButton(onClick = { store.dismissOffer(offered) }) { Text(stringResource(R.string.country_offer_later)) }
      }
    }
  }
}
