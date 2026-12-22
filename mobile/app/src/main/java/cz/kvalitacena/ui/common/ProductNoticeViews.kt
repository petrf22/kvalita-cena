package cz.kvalitacena.ui.common

import androidx.annotation.DrawableRes
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cz.kvalitacena.AppContainer
import cz.kvalitacena.R
import cz.kvalitacena.network.NoticeBadge
import cz.kvalitacena.network.ProductNotice
import cz.kvalitacena.network.ProductNoticeLink
import cz.kvalitacena.network.ProductSummary
import cz.kvalitacena.ui.theme.LocalStatusColors
import cz.kvalitacena.ui.theme.Spacing
import java.util.IllformedLocaleException
import java.util.Locale

// Rozměry komponent, ne rozestupy (docs/design.md, „Škála rozestupů" — výjimka pro rozměry).
private val NOTICE_CARD_ICON_SIZE = 24.dp
private val NOTICE_INLINE_ICON_SIZE = 18.dp
private val NOTICE_LABEL_ICON_SIZE = 14.dp
private val NOTICE_LINK_THUMB_SIZE = 40.dp
private val NOTICE_BADGE_SIZE_LARGE = 22.dp
private val NOTICE_BADGE_SIZE_SMALL = 16.dp

/** Od téhle miniatury výš (výsledky hledání) dostane odznak větší variantu. */
private val NOTICE_BADGE_LARGE_FROM = 56.dp

/** Obroučka odznaku v barvě povrchu — oddělí ho od jakékoli fotky pod ním. */
private val NOTICE_BADGE_RING = 1.dp

/** Zkrácený text v seznamu a u výsledku skenu; celý po „Zobrazit vše". */
private const val COLLAPSED_BODY_LINES = 3

/** Kolik zboží z vazeb ukázat ve sbalené kartě seznamu (recall bývá na víc variant). */
private const val COLLAPSED_LINKS = 3

/**
 * Barvy jednoho tónu upozornění: [container]/[content] pro kartu a štítek, [accent]/[onAccent]
 * pro ikonu na povrchu a kulatý odznak přes fotku.
 */
@Immutable
data class NoticeColors(val container: Color, val content: Color, val accent: Color, val onAccent: Color)

/**
 * Stejné odstíny jako web (docs/design.md, „Barevné tokeny"), ve světlém i tmavém režimu:
 * - stažení z prodeje (HIGH) — `colorScheme.error`: jediný tón, který v appce znamená „stop",
 * - ostatní negativní — výstražná oranžová `LocalStatusColors.warning`,
 * - pozitivní — kladná zelená `LocalStatusColors.success`.
 *
 * Rozdíl negativní × pozitivní nese i tvar ikony (trojúhelník × medaile), nejen barva.
 */
@Composable
fun noticeColors(tone: NoticeTone): NoticeColors {
  val scheme = MaterialTheme.colorScheme
  val status = LocalStatusColors.current
  return when (tone) {
    NoticeTone.ALERT -> NoticeColors(scheme.errorContainer, scheme.onErrorContainer, scheme.error, scheme.onError)
    NoticeTone.CAUTION ->
      NoticeColors(status.warningContainer, status.onWarningContainer, status.warning, status.onWarning)
    NoticeTone.POSITIVE ->
      NoticeColors(status.successContainer, status.onSuccessContainer, status.success, status.onSuccess)
  }
}

@DrawableRes
fun noticeIconRes(tone: NoticeTone): Int =
  if (tone == NoticeTone.POSITIVE) R.drawable.ic_notice_award else R.drawable.ic_notice_warning

/** Krátký název tónu — `contentDescription` ikonky a text štítku. */
@Composable
fun noticeToneLabel(tone: NoticeTone): String = stringResource(
  when (tone) {
    NoticeTone.ALERT -> R.string.notice_badge_recall
    NoticeTone.CAUTION -> R.string.notice_badge_warning
    NoticeTone.POSITIVE -> R.string.notice_badge_award
  },
)

/** Druh upozornění (`enum NoticeKind`); neznámý budoucí druh jako obecné „Upozornění". */
@Composable
fun noticeKindLabel(kind: String): String = stringResource(
  when (kind) {
    "RECALL" -> R.string.notice_kind_recall
    "AUTHORITY_FINDING" -> R.string.notice_kind_authority_finding
    "TEST_NEGATIVE" -> R.string.notice_kind_test_negative
    "TEST_POSITIVE" -> R.string.notice_kind_test_positive
    "AWARD" -> R.string.notice_kind_award
    else -> R.string.notice_kind_other
  },
)

/** Velikost odznaku podle miniatury, přes kterou leží ([ProductThumb]). */
internal fun noticeBadgeSizeFor(thumbSize: Dp): Dp =
  if (thumbSize >= NOTICE_BADGE_LARGE_FROM) NOTICE_BADGE_SIZE_LARGE else NOTICE_BADGE_SIZE_SMALL

/**
 * Kulatý odznak přes roh fotky zboží (`Product.noticeBadge`) — plná barva tónu s ikonou
 * v kontrastní barvě, ať je vidět na jakémkoli obrázku. `contentDescription` říká, o co jde.
 */
@Composable
fun NoticeBadgeIcon(badge: NoticeBadge, modifier: Modifier = Modifier, size: Dp = NOTICE_BADGE_SIZE_SMALL) {
  val tone = badge.tone
  val colors = noticeColors(tone)
  Surface(
    shape = CircleShape,
    color = colors.accent,
    contentColor = colors.onAccent,
    border = BorderStroke(NOTICE_BADGE_RING, MaterialTheme.colorScheme.surface),
    modifier = modifier.size(size),
  ) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
      Icon(
        painterResource(noticeIconRes(tone)),
        contentDescription = noticeToneLabel(tone),
        modifier = Modifier.size(size * 0.6f),
      )
    }
  }
}

/** Ikona upozornění do řádku textu (řádek účtenky, návrh zboží) v barvě tónu. */
@Composable
fun NoticeIcon(
  tone: NoticeTone,
  modifier: Modifier = Modifier,
  tint: Color = noticeColors(tone).accent,
  contentDescription: String? = noticeToneLabel(tone),
) {
  Icon(
    painterResource(noticeIconRes(tone)),
    contentDescription = contentDescription,
    tint = tint,
    modifier = modifier.size(NOTICE_INLINE_ICON_SIZE),
  )
}

/**
 * Štítek s textem („Staženo z prodeje") vedle ostatních štítků řádku — stejný tvar jako
 * [ReceiptItemBadge]. Ve výsledcích hledání jen u stažení z prodeje: ikonka u fotky je na
 * „nejíst, vrátit" málo.
 */
@Composable
fun NoticeBadgeLabel(tone: NoticeTone, modifier: Modifier = Modifier) {
  val colors = noticeColors(tone)
  Surface(color = colors.container, contentColor = colors.content, shape = MaterialTheme.shapes.small, modifier = modifier) {
    Row(
      Modifier.padding(horizontal = Spacing.sm, vertical = Spacing.xs),
      horizontalArrangement = Arrangement.spacedBy(Spacing.xs),
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Icon(painterResource(noticeIconRes(tone)), contentDescription = null, modifier = Modifier.size(NOTICE_LABEL_ICON_SIZE))
      Text(noticeToneLabel(tone), style = MaterialTheme.typography.labelSmall)
    }
  }
}

/**
 * Karta jednoho upozornění (docs/upozorneni.md) — barva podle tónu ([noticeColors]), ikona,
 * druh, titulek, krátké shrnutí, platnost a odkaz na originální zdroj. Shrnutí je vlastní
 * text (moderátora, u úředního nálezu agenta), ne převzatý článek — proto nad ním věta, že jde
 * o shrnutí, vždy odkaz na zdroj a u zdroje v jiném jazyce rada, že si stránku jde přeložit
 * v prohlížeči (appka zdroj nepřekládá ani nekopíruje).
 *
 * - [productId] (detail zboží, sken): šarže a řetězec jen z vazeb na TOHLE zboží — vazby na
 *   jiné zboží tu nic neříkají.
 * - [onProductClick] (seznam upozornění): zboží z vazeb s miniaturou, klepnutím na detail;
 *   vazby jen na řetězec jako text.
 * - [ownProducts] (sekce „Týká se tvého zboží"): místo všech vazeb jen zboží uživatele, každé
 *   se šarží/řetězcem své vazby — vazby na cizí zboží by tu jen zdržovaly.
 * - [isNew]: štítek „Nové" (zveřejněno od posledního zobrazení sekce).
 * - [collapsible]: text zkrácený na pár řádků a nejvýš [COLLAPSED_LINKS] zboží, „Zobrazit vše"
 *   ukáže zbytek i poznámku, kdo upozornění zveřejnil (v seznamu ji jednou říká úvod nad ním).
 * - [actions]: tlačítka pod kartou (např. „Zobrazit detail zboží" u výsledku skenu).
 */
@Composable
fun NoticeCard(
  notice: ProductNotice,
  modifier: Modifier = Modifier,
  productId: String? = null,
  onProductClick: ((String) -> Unit)? = null,
  collapsible: Boolean = false,
  ownProducts: List<ProductSummary> = emptyList(),
  isNew: Boolean = false,
  actions: (@Composable ColumnScope.() -> Unit)? = null,
) {
  val tone = notice.tone
  val colors = noticeColors(tone)
  var expanded by rememberSaveable(notice.id) { mutableStateOf(!collapsible) }
  var bodyOverflows by remember(notice.id) { mutableStateOf(false) }
  val listsLinks = onProductClick != null && ownProducts.isEmpty()
  val productLinks = if (listsLinks) notice.links.filter { it.product != null } else emptyList()
  val chainLinks = if (listsLinks) notice.links.filter { !it.hasProduct && it.chain != null } else emptyList()
  val shownProductLinks = if (expanded) productLinks else productLinks.take(COLLAPSED_LINKS)
  val hiddenLinks = productLinks.size - shownProductLinks.size
  val appLang = LocalConfiguration.current.locales[0].language

  Card(
    colors = CardDefaults.cardColors(containerColor = colors.container, contentColor = colors.content),
    modifier = modifier.fillMaxWidth(),
  ) {
    Column(Modifier.padding(Spacing.lg), verticalArrangement = Arrangement.spacedBy(Spacing.sm)) {
      Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Spacing.sm)) {
        // Bez popisu — druh hned vedle to řekne textem.
        Icon(painterResource(noticeIconRes(tone)), contentDescription = null, modifier = Modifier.size(NOTICE_CARD_ICON_SIZE))
        Text(noticeKindLabel(notice.kind), style = MaterialTheme.typography.labelLarge, modifier = Modifier.weight(1f))
        if (isNew) NewLabel(colors)
        notice.publishedAt?.let { Text(formatRelativeDate(it), style = MaterialTheme.typography.labelSmall) }
      }
      Text(notice.title, style = MaterialTheme.typography.titleMedium)
      // HIGH znamená „nejíst/nepoužívat, vrátit" (docs/upozorneni.md) — řečeno slovy, ne jen barvou.
      if (tone == NoticeTone.ALERT) {
        Text(stringResource(R.string.notice_high_advice), style = MaterialTheme.typography.titleSmall)
      }
      // Co je text pod tím: shrnutí, ne celé hlášení. Druh (co se stalo) už říká hlavička karty,
      // tahle věta ho neopakuje — jen řekne, kde jsou podrobnosti.
      Text(
        stringResource(
          if (notice.sentiment == NOTICE_POSITIVE) R.string.notice_summary_lead_positive else R.string.notice_summary_lead_negative,
        ),
        style = MaterialTheme.typography.labelMedium,
      )
      Text(
        notice.body,
        style = MaterialTheme.typography.bodyMedium,
        maxLines = if (expanded) Int.MAX_VALUE else COLLAPSED_BODY_LINES,
        overflow = TextOverflow.Ellipsis,
        onTextLayout = { if (!expanded) bodyOverflows = it.hasVisualOverflow },
      )
      // Server vrací shrnutí v jazyce appky; chybí-li překlad, vrátí původní text — pak to říct.
      if (isOtherLanguage(notice.lang, appLang)) {
        Text(
          stringResource(R.string.notice_text_language, languageDisplayName(notice.lang.orEmpty())),
          style = MaterialTheme.typography.bodySmall,
        )
      }
      if (productId != null) OwnLinkDetails(notice, productId)
      if (ownProducts.isNotEmpty() && onProductClick != null) {
        Text(stringResource(R.string.notice_own_products), style = MaterialTheme.typography.labelMedium)
        ownProducts.forEach { product ->
          OwnProductRow(notice, product, onClick = { onProductClick(product.id) })
        }
      }
      shownProductLinks.forEach { link ->
        val product = link.product ?: return@forEach
        LinkedProductRow(link, onClick = { onProductClick?.invoke(product.id) })
      }
      if (hiddenLinks > 0) {
        Text(stringResource(R.string.notice_more_products, hiddenLinks), style = MaterialTheme.typography.bodySmall)
      }
      chainLinks.forEach { link ->
        val chain = link.chain ?: return@forEach
        Text(stringResource(R.string.notice_chain_link, chainLabel(chain, AppContainer.countryStore.country)), style = MaterialTheme.typography.bodySmall)
      }
      notice.validUntil?.let {
        Text(stringResource(R.string.notice_valid_until, formatShortDate(it)), style = MaterialTheme.typography.bodySmall)
      }
      NoticeSource(notice, colors.content, appLang)
      if (expanded) {
        // Úřední nález server zveřejní i bez moderátora (docs/upozorneni.md) — netvrdit, kdo ho zveřejnil.
        Text(
          stringResource(if (notice.official) R.string.notice_official_note else R.string.notice_moderated_note),
          style = MaterialTheme.typography.bodySmall,
        )
      }
      if (collapsible && (expanded || bodyOverflows || hiddenLinks > 0)) {
        TextButton(
          onClick = { expanded = !expanded },
          colors = ButtonDefaults.textButtonColors(contentColor = colors.content),
          contentPadding = PaddingValues(vertical = Spacing.xs),
        ) {
          Text(stringResource(if (expanded) R.string.notice_show_less else R.string.notice_show_more))
        }
      }
      actions?.invoke(this)
    }
  }
}

/**
 * Šarže a řetězec z vazeb na tohle zboží. U negativního upozornění bez šarže i řetězce to řekne
 * výslovně — „platí na celé zboží" je informace, kvůli které člověk nemusí hledat šarži na obalu.
 * Bez vazby na tohle zboží (nemělo by nastat) neříká nic, ať netvrdí něco, co neví.
 */
@Composable
private fun OwnLinkDetails(notice: ProductNotice, productId: String) {
  val own = notice.linksFor(productId)
  if (own.isEmpty()) return
  // Vazba bez šarže i řetězce platí všude — má přednost před omezenými vazbami téhož zboží,
  // jinak by karta ukázala jen „Jen v prodejnách …", ač upozornění platí na celé zboží
  // (stejně web, noticeScopesForProduct).
  val unscoped = own.any { it.lotText.isNullOrBlank() && it.chain == null }
  val details = if (unscoped) emptyList() else own.mapNotNull { noticeLinkDetail(it) }.distinct()
  if (details.isEmpty()) {
    if (notice.sentiment != NOTICE_POSITIVE) {
      Text(stringResource(R.string.notice_whole_product), style = MaterialTheme.typography.bodySmall)
    }
    return
  }
  details.forEach { Text(it, style = MaterialTheme.typography.titleSmall) }
}

/** „Šarže / datum trvanlivosti: … · Jen v prodejnách …" — null, když vazba platí na celé zboží. */
@Composable
private fun noticeLinkDetail(link: ProductNoticeLink): String? {
  val lot = link.lotText?.trim()?.takeIf { it.isNotEmpty() }
  val parts = listOfNotNull(
    lot?.let { stringResource(R.string.notice_lot, it) },
    link.chain?.let { stringResource(R.string.notice_chain_only, chainLabel(it, AppContainer.countryStore.country)) },
  )
  return parts.takeIf { it.isNotEmpty() }?.joinToString(" · ")
}

/**
 * Štítek „Nové" v hlavičce karty — plná barva tónu s kontrastním textem jako odznak u fotky
 * ([NoticeBadgeIcon]), ať je na barevné kartě vidět v obou režimech.
 */
@Composable
private fun NewLabel(colors: NoticeColors) {
  Surface(color = colors.accent, contentColor = colors.onAccent, shape = MaterialTheme.shapes.small) {
    Text(
      stringResource(R.string.notice_new),
      style = MaterialTheme.typography.labelSmall,
      modifier = Modifier.padding(horizontal = Spacing.sm, vertical = Spacing.xs),
    )
  }
}

/**
 * Zboží uživatele v sekci „Týká se tvého zboží" — jeho název (i s osobní vrstvou katalogu ze
 * `myNoticeMatches`) a šarže/řetězec vazby na to zboží, klepnutím na detail.
 */
@Composable
private fun OwnProductRow(notice: ProductNotice, product: ProductSummary, onClick: () -> Unit) {
  val details = notice.linksFor(product.id).mapNotNull { noticeLinkDetail(it) }.distinct()
  ProductRow(product, details, onClick)
}

/** Zboží z vazby v seznamu upozornění — miniatura a název, klepnutím na detail zboží. */
@Composable
private fun LinkedProductRow(link: ProductNoticeLink, onClick: () -> Unit) {
  val product = link.product ?: return
  ProductRow(product, listOfNotNull(noticeLinkDetail(link)), onClick)
}

@Composable
private fun ProductRow(product: ProductSummary, details: List<String>, onClick: () -> Unit) {
  Row(
    Modifier.fillMaxWidth().clip(MaterialTheme.shapes.small).clickable(onClick = onClick).padding(vertical = Spacing.xs),
    horizontalArrangement = Arrangement.spacedBy(Spacing.md),
    verticalAlignment = Alignment.CenterVertically,
  ) {
    ProductThumb(
      name = product.name,
      photos = product.photos,
      externalImage = product.externalImage,
      size = NOTICE_LINK_THUMB_SIZE,
      placeholderIcon = if (product.isReceiptItem) R.drawable.ic_receipt else R.drawable.ic_picture,
    )
    Column(Modifier.weight(1f)) {
      Text(
        listOfNotNull(product.brand?.name, product.name).joinToString(" · "),
        style = MaterialTheme.typography.bodyMedium,
        textDecoration = TextDecoration.Underline,
        maxLines = 2,
        overflow = TextOverflow.Ellipsis,
      )
      details.forEach { Text(it, style = MaterialTheme.typography.bodySmall) }
      // Miniatura z Open Food Facts / sesterské databáze potřebuje vlastní atribuci zdroje
      // a licence (ODbL, docs/datovy-model.md) — odkaz na úřední nález atribucí obrázku není.
      if (usesExternalImage(product.photos, product.externalImage)) {
        Text(product.externalImage!!.attribution, style = MaterialTheme.typography.labelSmall)
      }
    }
  }
}

/**
 * Zdroj upozornění — vždy vidět (docs/upozorneni.md, „Jen fakta ze zdroje… vždy s odkazem"),
 * i se zemí zdroje. Klepnutí otevře originální stránku v prohlížeči; adresa jiná než http(s) se
 * jen vypíše ([isOpenableSourceUrl]). Je-li stránka v jiném jazyce než appka, řekne to i s radou,
 * že ji jde přeložit v prohlížeči — appka ani server zdroj nepřekládají.
 */
@Composable
private fun NoticeSource(notice: ProductNotice, contentColor: Color, appLang: String) {
  val context = LocalContext.current
  val name = noticeSourceLabel(notice)
  val label = if (notice.country.isNotBlank()) {
    stringResource(R.string.notice_source_with_country, name, noticeCountryName(notice.country))
  } else {
    name
  }
  val published = notice.sourcePublishedAt
  val text = if (published != null) {
    stringResource(R.string.notice_source_dated, label, formatShortDate(published))
  } else {
    stringResource(R.string.notice_source, label)
  }
  val url = notice.sourceUrl.trim()
  if (isOpenableSourceUrl(url)) {
    TextButton(
      onClick = { openUrl(context, url) },
      colors = ButtonDefaults.textButtonColors(contentColor = contentColor),
      contentPadding = PaddingValues(vertical = Spacing.xs),
    ) {
      Text(text, style = MaterialTheme.typography.bodySmall, textDecoration = TextDecoration.Underline)
    }
  } else {
    Text(text, style = MaterialTheme.typography.bodySmall)
  }
  if (isOtherLanguage(notice.sourceLang, appLang)) {
    Text(
      stringResource(R.string.notice_source_language, languageDisplayName(notice.sourceLang.orEmpty())),
      style = MaterialTheme.typography.bodySmall,
    )
  }
}

/**
 * Název země zdroje v jazyce appky. Země, které appka zná (`KNOWN_COUNTRIES`), stejným textem
 * jako v Nastavení; ostatní přes `Locale.getDisplayCountry`, `EU` vlastním textem (není to
 * země). Neznámý kód zůstane kódem.
 */
@Composable
fun noticeCountryName(code: String): String {
  val upper = code.trim().uppercase(Locale.ROOT)
  if (upper == NOTICE_COUNTRY_EU) return stringResource(R.string.notice_country_eu)
  if (upper in KNOWN_COUNTRIES) return stringResource(countryNameRes(upper))
  return displayCountry(upper, LocalConfiguration.current.locales[0])
}

private fun displayCountry(code: String, locale: Locale): String = try {
  Locale.Builder().setRegion(code).build().getDisplayCountry(locale).takeIf { it.isNotBlank() } ?: code
} catch (e: IllformedLocaleException) {
  code
}

/** Název jazyka (`de` → „němčina") v jazyce appky; neznámý tag zůstane tagem. */
@Composable
fun languageDisplayName(tag: String): String {
  val locale = LocalConfiguration.current.locales[0]
  return Locale.forLanguageTag(tag.trim()).getDisplayLanguage(locale).takeIf { it.isNotBlank() } ?: tag
}

/**
 * Upozornění na jeden řádek — ikona, druh a titulek (panel řádku účtenky, výsledek skenu,
 * souhrn účtenky). [onContainer]: uvnitř barevné karty bere barvu jejího obsahu, ne barvu tónu
 * (plná barva tónu na jeho kontejneru by v tmavém režimu neměla kontrast).
 */
@Composable
fun NoticeSummaryRow(notice: ProductNotice, modifier: Modifier = Modifier, onContainer: Boolean = false) {
  val tone = notice.tone
  val accent = if (onContainer) LocalContentColor.current else noticeColors(tone).accent
  Row(
    modifier.fillMaxWidth(),
    horizontalArrangement = Arrangement.spacedBy(Spacing.sm),
    verticalAlignment = Alignment.Top,
  ) {
    NoticeIcon(tone, tint = accent, contentDescription = null)
    Column(Modifier.weight(1f)) {
      Text(
        noticeKindLabel(notice.kind),
        style = MaterialTheme.typography.labelMedium,
        color = when {
          onContainer -> LocalContentColor.current
          tone == NoticeTone.ALERT -> MaterialTheme.colorScheme.error
          else -> MaterialTheme.colorScheme.onSurfaceVariant
        },
      )
      Text(notice.title, style = MaterialTheme.typography.bodyMedium)
    }
  }
}

/** Tlačítko pod kartou upozornění v plné barvě tónu — na barevné kartě by výchozí modré zaniklo. */
@Composable
fun NoticeActionButton(text: String, tone: NoticeTone, onClick: () -> Unit, modifier: Modifier = Modifier) {
  val colors = noticeColors(tone)
  Button(
    onClick = onClick,
    colors = ButtonDefaults.buttonColors(containerColor = colors.accent, contentColor = colors.onAccent),
    modifier = modifier.fillMaxWidth(),
  ) {
    Text(text)
  }
}
