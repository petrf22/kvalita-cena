package cz.kvalitacena.ui.detail

import cz.kvalitacena.network.PriceAnnouncement
import java.time.LocalDate

// Akce z letáků na detailu zboží (`Product.announcements`, docs/letaky.md) — čistá logika bez
// Androidu, ať jde otestovat (mobile/CLAUDE.md). Vykreslení je v PriceAnnouncementSection.kt.

/** Jednotka za lomítkem u ceny („29,90 Kč/kg"). */
enum class AnnouncementUnit { KG, L, PIECE }

/**
 * Akce připravená k vykreslení — všechny částky už v [currency], ve které se ukážou.
 *
 * @property price cena z letáku; u MULTIBUY součet za [multibuyQty] kusů
 * @property multibuyQty vyplněné jen u MULTIBUY — řádek pak říká „3 za 45 Kč"
 * @property priceUnit cena na cenovce je za kg/l (váhové zboží); null = za balení
 * @property unitPrice jednotková cena, null = nic nového neřekne (viz [announcementUnitPriceUnit])
 * @property upcoming akce teprve začne — řádek ukáže „od …"
 */
data class AnnouncementDisplay(
  val currency: String,
  val price: Double,
  val multibuyQty: Int?,
  val priceUnit: AnnouncementUnit?,
  val regularPrice: Double?,
  val unitPrice: Double?,
  val unitPriceUnit: AnnouncementUnit?,
  val upcoming: Boolean,
)

/**
 * Akce, které ještě platí. Skončené server nevrací, ale detail může v paměti přečkat půlnoc
 * (ViewModel přežije dny v pozadí) — prošlá akce by pak dál tvrdila, že platí. Nečitelné datum
 * se nechá být: o platnosti rozhodl server.
 */
fun visibleAnnouncements(announcements: List<PriceAnnouncement>, today: LocalDate): List<PriceAnnouncement> =
  announcements.filter { announcement -> parseDay(announcement.validTo)?.isBefore(today) != true }

/**
 * Převod do zobrazovací měny. Server přepočítává jen [PriceAnnouncement.unitPrice]
 * (`converted`, kurz k začátku platnosti, u budoucí akce k dnešku — docs/lokalizace.md, kurz
 * k datu ceny). Ostatní částky jedné akce platí ve stejné měně ke stejnému dni, takže stačí
 * tentýž kurz: poměr přepočtené a původní jednotkové ceny. Server vrací přepočet na čtyři
 * desetinná místa, odchylka kurzu je proto pod zobrazovanými haléři.
 *
 * Bez přepočtu (měna obchodu, kurz neznámý, chybí jednotková cena) zůstane vše v měně letáku.
 */
fun announcementDisplay(
  announcement: PriceAnnouncement,
  productUnitBase: String,
  today: LocalDate,
): AnnouncementDisplay {
  val converted = announcement.converted
  val originalUnitPrice = announcement.unitPrice?.takeIf { it > 0.0 }
  val rate = if (converted != null && originalUnitPrice != null) converted.amount / originalUnitPrice else null
  fun shown(amount: Double): Double = if (rate == null) amount else amount * rate

  val multibuyQty = announcement.multibuyQty?.takeIf { announcement.priceKind == PRICE_KIND_MULTIBUY && it > 1 }
  val price = if (multibuyQty != null) {
    announcement.multibuyTotal ?: announcement.priceAmount
  } else {
    announcement.priceAmount
  }
  val unitPriceUnit = announcementUnitPriceUnit(announcement, productUnitBase, multibuy = multibuyQty != null)
  val unitPrice = when {
    unitPriceUnit == null -> null
    rate != null && converted != null -> converted.amount
    else -> announcement.unitPrice
  }
  return AnnouncementDisplay(
    currency = if (rate != null && converted != null) converted.currency else announcement.currency,
    price = shown(price),
    multibuyQty = multibuyQty,
    priceUnit = if (multibuyQty != null) null else quantityBasisUnit(announcement.quantityBasis),
    regularPrice = announcement.regularPrice?.let(::shown),
    unitPrice = unitPrice,
    unitPriceUnit = unitPriceUnit,
    upcoming = parseDay(announcement.validFrom)?.isAfter(today) == true,
  )
}

/**
 * Jednotka jednotkové ceny, nebo null, když by jen opakovala cenu z letáku:
 *
 * - váhové zboží (PER_KG/PER_L) má cenu za kg/l přímo na cenovce;
 * - zboží bez gramáže (`unitBase` COUNT) má `net_content_base` = 1, jednotková cena je cena
 *   za balení — kromě MULTIBUY, kde se gramáž násobí počtem kusů a vyjde cena za kus.
 *
 * Jednotka se bere z AKTUÁLNÍ `unitBase` zboží, zatímco jednotková cena je ze snapshotu
 * gramáže při schválení letáku. Rozejdou se jen tehdy, když někdo mezitím zboží změní
 * jednotku (gramáž na objem) — vzácné a server snapshot záměrně nepřepisuje.
 */
internal fun announcementUnitPriceUnit(
  announcement: PriceAnnouncement,
  productUnitBase: String,
  multibuy: Boolean,
): AnnouncementUnit? {
  if (announcement.unitPrice == null) return null
  if (quantityBasisUnit(announcement.quantityBasis) != null) return null
  return when (productUnitBase) {
    "MASS" -> AnnouncementUnit.KG
    "VOLUME" -> AnnouncementUnit.L
    else -> if (multibuy) AnnouncementUnit.PIECE else null
  }
}

private fun quantityBasisUnit(quantityBasis: String): AnnouncementUnit? = when (quantityBasis) {
  "PER_KG" -> AnnouncementUnit.KG
  "PER_L" -> AnnouncementUnit.L
  else -> null
}

private fun parseDay(day: String): LocalDate? = runCatching { LocalDate.parse(day) }.getOrNull()

private const val PRICE_KIND_MULTIBUY = "MULTIBUY"
