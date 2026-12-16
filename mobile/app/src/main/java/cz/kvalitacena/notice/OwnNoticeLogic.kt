package cz.kvalitacena.notice

import cz.kvalitacena.network.OwnNoticeMatch
import cz.kvalitacena.network.ProductNotice
import cz.kvalitacena.network.ProductSummary
import cz.kvalitacena.ui.common.NoticeTone
import cz.kvalitacena.ui.common.tone
import java.time.Duration
import java.time.Instant
import java.time.OffsetDateTime

/**
 * Upozornění ke zboží přihlášeného uživatele (`myNoticeMatches`, docs/soukromi.md, „Upozornění
 * na vlastní zboží") — logika bez Androidu, kterou sdílí sekce „Týká se tvého zboží" na
 * obrazovce Upozornění a denní kontrola [NoticeCheckWorker]. Testy v `OwnNoticeLogicTest`.
 */

/**
 * Jak daleko do minulosti se dívá úplně první kontrola (nová instalace, nové přihlášení).
 * Starší nálezy jsou vidět na obrazovce Upozornění; oznámení o všech aktivních nálezech
 * najednou by bylo spíš spam. Týden pokryje stažení z prodeje, které uživatel mohl přehlédnout.
 */
internal val FIRST_CHECK_LOOKBACK: Duration = Duration.ofDays(7)

/**
 * Překryv mezi koncem minulé a začátkem další kontroly. `since` počítá telefon podle svých hodin,
 * server porovnává se svým okamžikem shody (`matchedAt`) — telefon, který jde napřed, by bez překryvu nález
 * zveřejněný těsně po minulé kontrole minul. Co se překryvem vrátí podruhé, odfiltruje
 * [noticesToNotify] podle už známých id.
 */
internal val CHECK_OVERLAP: Duration = Duration.ofHours(1)

/** Kolik id upozornění si zařízení pamatuje (oznámená nebo viděná) — server jich vrací nejvýš 50. */
const val MAX_KNOWN_NOTICE_IDS = 200

/**
 * Jedno upozornění a všechno zboží uživatele, kterého se týká (server posílá dvojice).
 * [matchedAt] je nejnovější shoda ze skupiny — karta je nová, když je nová kterákoli její vazba.
 */
data class OwnNoticeGroup(
  val notice: ProductNotice,
  val products: List<ProductSummary>,
  val matchedAt: Instant? = null,
)

/**
 * Seskupí dvojice upozornění–zboží podle upozornění: stažení, které se týká dvou variant, které
 * uživatel kupuje, je jedna karta, ne dvě. Nejzávažnější napřed (stažení z prodeje před
 * ostatním, stejně jako na detailu zboží), uvnitř stejné závažnosti pořadí ze serveru
 * (nejnovější první).
 */
fun groupOwnMatches(matches: List<OwnNoticeMatch>): List<OwnNoticeGroup> =
  matches.groupBy { it.notice.id }.values
    .map { group ->
      OwnNoticeGroup(
        group.first().notice,
        group.mapNotNull { it.product }.distinctBy { it.id },
        group.mapNotNull { matchedInstant(it) }.maxOrNull(),
      )
    }
    .sortedBy { it.notice.tone.severityRank }

private val NoticeTone.severityRank: Int
  get() = when (this) {
    NoticeTone.ALERT -> 0
    NoticeTone.CAUTION -> 1
    NoticeTone.POSITIVE -> 2
  }

/** `publishedAt` jako okamžik; nečitelné nebo chybějící = null (nikdy nespadnout na formátu). */
internal fun publishedInstant(notice: ProductNotice): Instant? =
  notice.publishedAt?.let { runCatching { OffsetDateTime.parse(it).toInstant() }.getOrNull() }

/**
 * Okamžik shody (`matchedAt`), u staršího serveru bez něj zveřejnění upozornění. Nečitelné
 * nebo chybějící = null.
 */
internal fun matchedInstant(match: OwnNoticeMatch): Instant? =
  match.matchedAt?.let { runCatching { OffsetDateTime.parse(it).toInstant() }.getOrNull() }
    ?: publishedInstant(match.notice)

/**
 * Upozornění, jejichž shoda se zbožím uživatele je novější než poslední zobrazení sekce —
 * dostanou štítek „Nové". Rozhoduje [OwnNoticeGroup.matchedAt], ne zveřejnění: vazba potvrzená
 * až po zveřejnění je pro uživatele nová. Při prvním zobrazení ([lastSeenAt] null) žádné:
 * označit všechno jako nové by neřeklo nic.
 */
fun newOwnNoticeIds(groups: List<OwnNoticeGroup>, lastSeenAt: Instant?): Set<String> {
  if (lastSeenAt == null) return emptySet()
  return groups.filter { group -> group.matchedAt?.isAfter(lastSeenAt) == true }.map { it.notice.id }.toSet()
}

/**
 * Od kdy se má denní kontrola ptát: od pozdější z minulé kontroly a posledního zobrazení sekce
 * (co uživatel viděl na obrazovce, mu oznámení nepřipomene), minus [CHECK_OVERLAP]. Úplně
 * první kontrola se dívá [FIRST_CHECK_LOOKBACK] zpátky.
 *
 * Záměrně `since`, ne „všechno aktivní a porovnat": nález starší než nákup se uživatel dozví
 * už při skenu, zápisu ceny i na účtence (docs/upozorneni.md, „Zobrazení") — oznámení je jen
 * pro to, co vyšlo potom.
 */
fun checkSince(lastCheckAt: Instant?, lastSeenAt: Instant?, now: Instant): Instant {
  val last = listOfNotNull(lastCheckAt, lastSeenAt).maxOrNull() ?: return now.minus(FIRST_CHECK_LOOKBACK)
  return last.minus(CHECK_OVERLAP)
}

/** Upozornění z odpovědi, o kterých uživatel ještě neví — každé jen jednou, i když se týká víc zboží. */
fun noticesToNotify(matches: List<OwnNoticeMatch>, knownIds: Collection<String>): List<ProductNotice> {
  val known = knownIds.toSet()
  return matches.map { it.notice }.distinctBy { it.id }.filter { it.id !in known }
}

/** Připojí nově známá id na konec a nejstarší zahodí nad [max] — seznam nesmí růst donekonečna. */
fun rememberNoticeIds(known: List<String>, added: Collection<String>, max: Int = MAX_KNOWN_NOTICE_IDS): List<String> {
  val addedSet = added.toSet()
  return (known.filter { it !in addedSet } + added.distinct()).takeLast(max)
}

/**
 * Co říct v oznámení: kolik nových upozornění, jestli je mezi nimi stažení z prodeje (to má
 * vlastní, naléhavější titulek) a u jediného jeho titulek. Názvy zboží se do oznámení nedávají —
 * na zamčené obrazovce by prozradily, co uživatel kupuje (stejně jako oznámení o účtence neříká
 * nic o obsahu nákupu, docs/soukromi.md, „Účtenky").
 */
data class NoticeNotificationContent(val count: Int, val alert: Boolean, val singleTitle: String?)

fun noticeNotificationContent(fresh: List<ProductNotice>): NoticeNotificationContent? {
  if (fresh.isEmpty()) return null
  return NoticeNotificationContent(
    count = fresh.size,
    alert = fresh.any { it.tone == NoticeTone.ALERT },
    singleTitle = fresh.singleOrNull()?.title,
  )
}
