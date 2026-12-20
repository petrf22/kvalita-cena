package cz.kvalitacena.feedback

import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.edit
import cz.kvalitacena.network.FeedbackSettings
import cz.kvalitacena.network.GraphQlClient
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.serialization.json.Json

private const val PREFS_NAME = "kvalita_a_cena_feedback"
private const val KEY_FIRST_LAUNCH_AT = "first_launch_at"
private const val KEY_SAVED_PRICE_COUNT = "saved_price_count"
private const val KEY_PROMPT_DONE = "prompt_done"
private const val KEY_PROMPT_DISMISSALS = "prompt_dismissals"
private const val KEY_PROMPT_SNOOZED_UNTIL = "prompt_snoozed_until"
private const val KEY_SETTINGS_JSON = "settings_json"

/**
 * Lokální stav zpětné vazby: nenápadná výzva (kolik cen uživatel uložil, kdy appku poprvé
 * spustil, kolikrát výzvu odmítl, dokdy je odložená) a poslední známá `feedbackSettings` pro
 * chod bez signálu. Na server nic z toho nejde (docs/soukromi.md, „Zpětná vazba") — a protože
 * jde o zařízení, ne o účet, stav se po přepnutí účtu nemaže (na rozdíl od `NoticePrefs`).
 */
class FeedbackPrefs(context: Context) {

  private val appContext = context.applicationContext
  private val prefs: SharedPreferences = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
  private val json = Json { ignoreUnknownKeys = true }

  /**
   * Kdy appka poprvé běžela. Výchozí hodnota je čas instalace balíčku, ne první start této
   * verze — kdo appku používá déle, než výzva existuje, nemá čekat další dva týdny od aktualizace.
   */
  val firstLaunchAtMillis: Long
    @Synchronized get() {
      val stored = prefs.getLong(KEY_FIRST_LAUNCH_AT, 0L)
      if (stored > 0L) return stored
      val now = System.currentTimeMillis()
      val value = installTimeMillis()?.takeIf { it in 1..now } ?: now
      prefs.edit { putLong(KEY_FIRST_LAUNCH_AT, value) }
      return value
    }

  /** Poslední `feedbackSettings` ze serveru, jinak [DEFAULT_FEEDBACK_SETTINGS]. */
  val settings: FeedbackSettings
    get() = prefs.getString(KEY_SETTINGS_JSON, null)
      ?.let { runCatching { json.decodeFromString(FeedbackSettings.serializer(), it) }.getOrNull() }
      ?: DEFAULT_FEEDBACK_SETTINGS

  /** Byla `feedbackSettings` aspoň jednou načtená ze serveru? Jinak [settings] nezná GitHub odkaz. */
  val hasServerSettings: Boolean get() = prefs.contains(KEY_SETTINGS_JSON)

  /**
   * Kdy se `feedbackSettings` v tomhle procesu naposledy povedlo načíst — jen v paměti, ať
   * nenápadná výzva na úvodní obrazovce neposílá request při každém návratu na Hledání.
   */
  @Volatile
  var settingsFetchedAtMillis: Long = 0L
    private set

  fun saveSettings(value: FeedbackSettings) {
    prefs.edit { putString(KEY_SETTINGS_JSON, json.encodeToString(FeedbackSettings.serializer(), value)) }
    settingsFetchedAtMillis = System.currentTimeMillis()
  }

  /**
   * Cena se úspěšně uložila na server — přímo ze zápisu ceny, nebo z fronty po návratu signálu
   * (`PriceUploadWorker`). Počítá se jen kvůli prahu výzvy `promptAfterUses`.
   */
  @Synchronized
  fun recordSavedPrice() {
    val current = prefs.getInt(KEY_SAVED_PRICE_COUNT, 0)
    if (current < Int.MAX_VALUE) prefs.edit { putInt(KEY_SAVED_PRICE_COUNT, current + 1) }
  }

  fun promptState(): FeedbackPromptState = FeedbackPromptState(
    done = prefs.getBoolean(KEY_PROMPT_DONE, false),
    dismissals = prefs.getInt(KEY_PROMPT_DISMISSALS, 0),
    snoozedUntilMillis = prefs.getLong(KEY_PROMPT_SNOOZED_UNTIL, 0L),
    savedPriceCount = prefs.getInt(KEY_SAVED_PRICE_COUNT, 0),
    firstLaunchAtMillis = firstLaunchAtMillis,
  )

  /** Uživatel ohodnotil nebo šel psát připomínku — výzva se už nikdy neukáže. */
  fun markPromptDone() {
    prefs.edit { putBoolean(KEY_PROMPT_DONE, true) }
  }

  /** „Teď ne" — odklad o `promptSnoozeDays` a jedno odmítnutí navíc (po `promptMaxDismissals` konec). */
  @Synchronized
  fun snoozePrompt(untilMillis: Long) {
    prefs.edit {
      putInt(KEY_PROMPT_DISMISSALS, prefs.getInt(KEY_PROMPT_DISMISSALS, 0) + 1)
      putLong(KEY_PROMPT_SNOOZED_UNTIL, untilMillis)
    }
  }

  private fun installTimeMillis(): Long? = runCatching {
    val packageManager = appContext.packageManager
    val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      packageManager.getPackageInfo(appContext.packageName, PackageManager.PackageInfoFlags.of(0))
    } else {
      @Suppress("DEPRECATION")
      packageManager.getPackageInfo(appContext.packageName, 0)
    }
    info.firstInstallTime
  }.getOrNull()
}

/**
 * Čerstvá `feedbackSettings` ze serveru (a uložit je pro chod bez signálu); když se nedovolá,
 * poslední známá hodnota. Nikdy nehází — obrazovka zpětné vazby kvůli konfiguraci neselže.
 */
suspend fun FeedbackPrefs.refreshSettings(client: GraphQlClient): FeedbackSettings =
  try {
    client.feedbackSettings().also { saveSettings(it) }
  } catch (e: CancellationException) {
    throw e
  } catch (e: Exception) {
    settings
  }
