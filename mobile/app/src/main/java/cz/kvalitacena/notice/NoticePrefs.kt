package cz.kvalitacena.notice

import android.content.Context
import android.content.SharedPreferences
import androidx.core.content.edit
import java.time.Instant

private const val PREFS_NAME = "kvalita_a_cena_notices"
private const val KEY_OWNER_UID = "owner_uid"
private const val KEY_LAST_CHECK_AT = "last_check_at"
private const val KEY_OWN_LAST_SEEN_AT = "own_last_seen_at"
private const val KEY_KNOWN_IDS = "known_notice_ids"
private const val KEY_NOTIFICATION_ASKED = "notification_permission_asked"

/**
 * Lokální stav upozornění ke zboží uživatele (`myNoticeMatches`): kdy proběhla poslední denní
 * kontrola, kdy uživatel naposledy viděl sekci „Týká se tvého zboží" a která upozornění už zná
 * (oznámená nebo viděná) — server si nic z toho nepamatuje (docs/soukromi.md, „Upozornění na
 * vlastní zboží"). Ukládají se jen id upozornění, která jsou veřejná, nic o zboží uživatele.
 *
 * Stav patří jednomu účtu ([claimOwner]) — po přihlášení jiného účtu by cizí „už viděno"
 * schovalo nová upozornění.
 */
class NoticePrefs(context: Context) {

  private val prefs: SharedPreferences =
    context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  val lastCheckAt: Instant? get() = readInstant(KEY_LAST_CHECK_AT)

  val ownLastSeenAt: Instant? get() = readInstant(KEY_OWN_LAST_SEEN_AT)

  val knownIds: List<String>
    get() = prefs.getString(KEY_KNOWN_IDS, null)?.split(',')?.filter { it.isNotEmpty() }.orEmpty()

  /** Na oprávnění k oznámením (Android 13+) se obrazovka Upozornění zeptá jen jednou. */
  var notificationPermissionAsked: Boolean
    get() = prefs.getBoolean(KEY_NOTIFICATION_ASKED, false)
    set(value) = prefs.edit { putBoolean(KEY_NOTIFICATION_ASKED, value) }

  /**
   * Přihlášený účet [uid] (`AuthRepository.currentUserUid`). Jiný než minule → stav kontroly
   * začne znovu. Null (appka uid zatím nezná — přihlášení ze starší verze, dokud obnova tokenu
   * uid neuloží) stav nechá být: zahodit ho by znamenalo oznámit všechno znovu.
   */
  @Synchronized
  fun claimOwner(uid: String?) {
    if (uid == null || uid == prefs.getString(KEY_OWNER_UID, null)) return
    // Oprávnění k oznámením patří zařízení, ne účtu — dotaz se po přepnutí účtu neopakuje.
    val asked = notificationPermissionAsked
    prefs.edit {
      clear()
      putString(KEY_OWNER_UID, uid)
      putBoolean(KEY_NOTIFICATION_ASKED, asked)
    }
  }

  /** Denní kontrola doběhla v [at]; [notifiedIds] se k známým přidají, ať se neoznámí znovu. */
  @Synchronized
  fun markChecked(at: Instant, notifiedIds: Collection<String>) {
    prefs.edit {
      putString(KEY_LAST_CHECK_AT, at.toString())
      putString(KEY_KNOWN_IDS, rememberNoticeIds(knownIds, notifiedIds).joinToString(","))
    }
  }

  /** Uživatel viděl sekci „Týká se tvého zboží" v [at] s upozorněními [shownIds]. */
  @Synchronized
  fun markOwnSeen(at: Instant, shownIds: Collection<String>) {
    prefs.edit {
      putString(KEY_OWN_LAST_SEEN_AT, at.toString())
      putString(KEY_KNOWN_IDS, rememberNoticeIds(knownIds, shownIds).joinToString(","))
    }
  }

  private fun readInstant(key: String): Instant? =
    prefs.getString(key, null)?.let { runCatching { Instant.parse(it) }.getOrNull() }
}
