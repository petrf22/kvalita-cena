package cz.kvalitacena.notice

import android.content.Context
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import cz.kvalitacena.AppContainer
import cz.kvalitacena.crash.AppLog
import java.time.Instant
import java.util.concurrent.TimeUnit
import kotlin.coroutines.cancellation.CancellationException

/**
 * Plánování denní kontroly upozornění ke zboží uživatele přes WorkManager — bez GMS a bez
 * push služby (docs/soukromi.md, „Upozornění na vlastní zboží"). Běží jen pro přihlášeného:
 * plánuje a ruší ji `KvalitaACenaApplication` podle `AuthRepository.isLoggedIn`.
 */
object NoticeWork {
  private const val CHECK_WORK = "notice-check"

  /** Jak často se telefon ptá — nálezy agent stahuje jednou denně, častěji by nebylo co nového. */
  private const val CHECK_INTERVAL_HOURS = 24L

  private val constraints = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

  /** KEEP: opakované volání (každý start appky) interval neresetuje. */
  fun schedule(context: Context) {
    val request = PeriodicWorkRequestBuilder<NoticeCheckWorker>(CHECK_INTERVAL_HOURS, TimeUnit.HOURS)
      .setConstraints(constraints)
      .build()
    WorkManager.getInstance(context).enqueueUniquePeriodicWork(CHECK_WORK, ExistingPeriodicWorkPolicy.KEEP, request)
  }

  /** Po odhlášení — anonym žádné vlastní zboží nemá a telefon se nemá budit zbytečně. */
  fun cancel(context: Context) {
    WorkManager.getInstance(context).cancelUniqueWork(CHECK_WORK)
  }

  /**
   * Jednorázová kontrola hned, jakmile je síť — periodickou práci WorkManager před termínem
   * nespustí, takže oznámení by se jinak nedalo ověřit dřív než za den. Volá ji ladicí
   * tlačítko na obrazovce Upozornění (jen debug build), stejně jako u účtenek.
   */
  fun checkNow(context: Context) {
    val request = OneTimeWorkRequestBuilder<NoticeCheckWorker>().setConstraints(constraints).build()
    WorkManager.getInstance(context).enqueueUniqueWork("$CHECK_WORK-now", ExistingWorkPolicy.REPLACE, request)
  }
}

/**
 * Denní dotaz `myNoticeMatches(since = poslední kontrola)` — pro upozornění, o kterých uživatel
 * ještě neví, ukáže jedno lokální oznámení ([NoticeNotifications]). Filtr kategorií je ten
 * z obrazovky Upozornění, země se záměrně nefiltruje (nález z jiné země se týká stejného EAN).
 */
class NoticeCheckWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {

  override suspend fun doWork(): Result {
    AppContainer.init(applicationContext)
    // Worker může běžet v procesu, kde se appka ještě nespustila — stav přihlášení z uloženého
    // refresh tokenu, nikdy z přítomnosti access tokenu (kořenový CLAUDE.md).
    val auth = AppContainer.authRepository
    if (!auth.sessionKnown.value) auth.restoreSession()
    if (!auth.isLoggedIn.value) return Result.success()

    val prefs = AppContainer.noticePrefs
    val owner = auth.currentUserUid()
    prefs.claimOwner(owner)
    val now = Instant.now()

    // Kdo oznámení vypnul, tomu se server nevolá. Kontrola se ale posune, ať po zapnutí
    // nepřijde naráz všechno, co se mezitím nastřádalo.
    if (!NoticeNotifications.canPost(applicationContext)) {
      prefs.markChecked(now, emptyList())
      return Result.success()
    }

    // Prošlý access token server tiše odbaví jako anonyma a `myNoticeMatches` vrátí [] — to by
    // vypadalo jako „nic nového" a posunulo by kontrolu přes skutečné nálezy. Bez platného
    // tokenu (obnova neprošla, typicky výpadek sítě) se proto nic neposouvá a zkusí se příště.
    if (auth.validAccessToken() == null) return Result.success()

    return try {
      val since = checkSince(prefs.lastCheckAt, prefs.ownLastSeenAt, now)
      val categories = AppContainer.noticeFilterStore.categories.sorted()
      val matches = AppContainer.graphQlClient.myNoticeMatches(since.toString(), categories)
      val fresh = noticesToNotify(matches, prefs.knownIds)
      // Během dotazu se mohl uživatel odhlásit nebo přihlásit jiný účet — výsledek patří
      // účtu, pro který se ptalo, a cizímu se neoznámí ani nezapíše.
      if (!auth.isLoggedIn.value || auth.currentUserUid() != owner) return Result.success()
      noticeNotificationContent(fresh)?.let { NoticeNotifications.show(applicationContext, it) }
      prefs.markChecked(now, fresh.map { it.id })
      Result.success()
    } catch (e: CancellationException) {
      throw e
    } catch (e: Exception) {
      // Periodická práce se stejně zopakuje zítra; retry by jen přidal pokusy navíc.
      AppLog.e("Notice check failed: ${e::class.simpleName}", e)
      Result.success()
    }
  }
}
