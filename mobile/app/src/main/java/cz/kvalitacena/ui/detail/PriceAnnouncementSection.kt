package cz.kvalitacena.ui.detail

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import cz.kvalitacena.AppContainer
import cz.kvalitacena.R
import cz.kvalitacena.network.PriceAnnouncement
import cz.kvalitacena.ui.common.LabelValueRow
import cz.kvalitacena.ui.common.chainLabel
import cz.kvalitacena.ui.common.formatShortDate
import cz.kvalitacena.ui.common.priceKindLabel
import cz.kvalitacena.ui.common.rememberMoneyFormatter
import cz.kvalitacena.ui.theme.Spacing
import java.time.LocalDate

/**
 * Blok „Akce v letácích" na detailu zboží (docs/letaky.md) — jen pro čtení. Akce z letáku je
 * oznámení řetězce, ne cena z regálu, proto má vlastní nadpis a vysvětlení a s „Cenami po
 * obchodech" ani s grafem se nemíchá. Volající ho vkládá jen pro neprázdný seznam
 * ([visibleAnnouncements]); vlastní načítání, chybu ani offline stav nemá — chodí s detailem
 * zboží stejně jako upozornění.
 */
@Composable
internal fun PriceAnnouncementSection(
  announcements: List<PriceAnnouncement>,
  productUnitBase: String,
  today: LocalDate,
  modifier: Modifier = Modifier,
) {
  Column(modifier = modifier.fillMaxWidth()) {
    Text(stringResource(R.string.product_announcements_title), style = MaterialTheme.typography.titleMedium)
    Text(
      stringResource(R.string.product_announcements_hint),
      style = MaterialTheme.typography.bodySmall,
      color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
    Column(modifier = Modifier.padding(top = Spacing.sm)) {
      announcements.forEach { announcement ->
        PriceAnnouncementRow(announcement, announcementDisplay(announcement, productUnitBase, today))
      }
    }
  }
}

@Composable
private fun PriceAnnouncementRow(announcement: PriceAnnouncement, display: AnnouncementDisplay) {
  val money = rememberMoneyFormatter(display.currency)
  val formattedPrice = money.format(display.price)
  val priceText = display.multibuyQty?.let { qty ->
    stringResource(R.string.product_announcement_multibuy, qty, formattedPrice)
  } ?: withUnit(formattedPrice, display.priceUnit)

  Column(modifier = Modifier.fillMaxWidth().padding(vertical = Spacing.sm)) {
    LabelValueRow(
      label = {
        Text(
          "${chainLabel(announcement.chain, AppContainer.countryStore.country)} — ${priceKindLabel(announcement.priceKind)}",
          style = MaterialTheme.typography.bodyMedium,
        )
        if (display.unitPrice != null && display.unitPriceUnit != null) {
          Text(
            withUnit(money.format(display.unitPrice), display.unitPriceUnit),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
        }
      },
      value = {
        Column(horizontalAlignment = Alignment.End) {
          Text(priceText, style = MaterialTheme.typography.bodyMedium, softWrap = false, textAlign = TextAlign.End)
          display.regularPrice?.let { regular ->
            val formattedRegular = money.format(regular)
            // Přeškrtnutí čtečka obrazovky nepřečte — bez popisku by zněla jako druhá cena akce.
            val regularDescription = stringResource(R.string.product_announcement_regular_price, formattedRegular)
            Text(
              formattedRegular,
              style = MaterialTheme.typography.bodySmall,
              color = MaterialTheme.colorScheme.onSurfaceVariant,
              textDecoration = TextDecoration.LineThrough,
              softWrap = false,
              modifier = Modifier.semantics { contentDescription = regularDescription },
            )
          }
        }
      },
    )
    Row(
      modifier = Modifier.padding(top = Spacing.xs),
      horizontalArrangement = Arrangement.spacedBy(Spacing.sm),
      verticalAlignment = Alignment.CenterVertically,
    ) {
      announcementOriginLabelRes(announcement.origin)?.let { AnnouncementOriginBadge(stringResource(it)) }
      // Budoucí akce začíná „od …" v primární barvě — nesmí vypadat, že už platí.
      Text(
        if (display.upcoming) {
          stringResource(
            R.string.product_announcement_upcoming,
            formatShortDate(announcement.validFrom),
            formatShortDate(announcement.validTo),
          )
        } else {
          stringResource(
            R.string.product_announcement_valid_range,
            formatShortDate(announcement.validFrom),
            formatShortDate(announcement.validTo),
          )
        },
        style = MaterialTheme.typography.bodySmall,
        color = if (display.upcoming) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
      )
    }
    HorizontalDivider(modifier = Modifier.padding(top = Spacing.sm))
  }
}

/**
 * Štítek původu akce — stejný tvar jako `ReceiptItemBadge` (ui/common/ReceiptItem.kt), tón
 * `secondaryContainer` = informace, ne varování. Barvy z tématu, takže sedí i v tmavém režimu.
 */
@Composable
private fun AnnouncementOriginBadge(label: String) {
  Surface(
    color = MaterialTheme.colorScheme.secondaryContainer,
    contentColor = MaterialTheme.colorScheme.onSecondaryContainer,
    shape = MaterialTheme.shapes.small,
  ) {
    Text(
      label,
      style = MaterialTheme.typography.labelSmall,
      modifier = Modifier.padding(horizontal = Spacing.sm, vertical = Spacing.xs),
    )
  }
}

/** Neznámý budoucí původ (appka enumy negeneruje) zůstane bez štítku — blok sám říká, odkud akce jsou. */
@StringRes
private fun announcementOriginLabelRes(origin: String): Int? = when (origin) {
  "LEAFLET" -> R.string.product_announcement_origin_leaflet
  else -> null
}

@Composable
private fun withUnit(formattedPrice: String, unit: AnnouncementUnit?): String = when (unit) {
  AnnouncementUnit.KG -> stringResource(R.string.unit_price_per_kg, formattedPrice)
  AnnouncementUnit.L -> stringResource(R.string.unit_price_per_l, formattedPrice)
  AnnouncementUnit.PIECE -> stringResource(R.string.unit_price_per_piece, formattedPrice)
  null -> formattedPrice
}
