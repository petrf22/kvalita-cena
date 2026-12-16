package cz.kvalitacena.notice

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import cz.kvalitacena.MainActivity
import cz.kvalitacena.R
import cz.kvalitacena.receipt.ReceiptNotifications
import cz.kvalitacena.ui.navigation.ROUTE_NOTICES

/**
 * Lokální oznámení „nové upozornění k tvému zboží" — bez push služby Google (appka běží i bez
 * GMS) a bez e-mailu: kontrolu dělá telefon sám jednou denně ([NoticeCheckWorker]) a server
 * se o výsledku nic nedozví (docs/soukromi.md, „Upozornění na vlastní zboží"). Vlastní kanál,
 * ať jde v systému vypnout zvlášť od oznámení o účtenkách.
 *
 * Text neříká, o jaké zboží jde — na zamčené obrazovce by prozradil, co uživatel kupuje.
 * Titulek upozornění (u jediného) je jen v soukromé verzi; zamčená obrazovka ukáže veřejnou
 * verzi bez něj ([NotificationCompat.VISIBILITY_PRIVATE]).
 */
object NoticeNotifications {
  private const val CHANNEL_ID = "product_notices"
  private const val NOTIFICATION_ID = 4202

  /**
   * Jiný než u oznámení o účtence (0): `PendingIntent` se stejným intentem bez ohledu na extra
   * by s `FLAG_UPDATE_CURRENT` přepsal trasu i v už zobrazeném oznámení o účtence.
   */
  private const val REQUEST_CODE = 1

  fun ensureChannel(context: Context) {
    val channel = NotificationChannel(
      CHANNEL_ID,
      context.getString(R.string.notice_notification_channel),
      NotificationManager.IMPORTANCE_DEFAULT,
    ).apply { description = context.getString(R.string.notice_notification_channel_description) }
    context.getSystemService(NotificationManager::class.java).createNotificationChannel(channel)
  }

  /**
   * Smí appka oznámení ukázat: oprávnění (Android 13+, stejná kontrola jako u účtenek), oznámení
   * appky zapnutá a kanál nevypnutý. Kdo je vypnul, tomu worker zbytečně nevolá server.
   */
  fun canPost(context: Context): Boolean {
    if (!ReceiptNotifications.canPost(context)) return false
    val manager = NotificationManagerCompat.from(context)
    if (!manager.areNotificationsEnabled()) return false
    val channel = manager.getNotificationChannel(CHANNEL_ID)
    return channel == null || channel.importance != NotificationManager.IMPORTANCE_NONE
  }

  /**
   * Android 13+ a oprávnění k oznámením chybí — obrazovka Upozornění nabídne zapnutí (jen
   * jednou, `NoticePrefs.notificationPermissionAsked`), nikdy se neptá sama při startu.
   */
  fun needsPermission(context: Context): Boolean =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !ReceiptNotifications.canPost(context)

  fun show(context: Context, content: NoticeNotificationContent) {
    if (!canPost(context)) return
    ensureChannel(context)
    // Stejný extra jako oznámení o účtence — MainActivity ho čte na jednom místě a pustí jen
    // povolené trasy (MainActivity.NotificationRouteIntent).
    val intent = Intent(context, MainActivity::class.java)
      .putExtra(ReceiptNotifications.EXTRA_ROUTE, ROUTE_NOTICES)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    val pendingIntent = PendingIntent.getActivity(
      context,
      REQUEST_CODE,
      intent,
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
    val title = context.getString(
      if (content.alert) R.string.notice_notification_title_alert else R.string.notice_notification_title,
    )
    val generic = context.resources.getQuantityString(R.plurals.notice_notification_text, content.count, content.count)
    val publicVersion = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_notice_warning)
      .setContentTitle(title)
      .setContentText(generic)
      .setContentIntent(pendingIntent)
      .setAutoCancel(true)
      .build()
    val notification = NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_notice_warning)
      .setContentTitle(title)
      .setContentText(content.singleTitle ?: generic)
      .setStyle(NotificationCompat.BigTextStyle().bigText(content.singleTitle ?: generic))
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setPublicVersion(publicVersion)
      .setContentIntent(pendingIntent)
      .setAutoCancel(true)
      .build()
    try {
      NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, notification)
    } catch (e: SecurityException) {
      // Oprávnění mohl uživatel odebrat mezi kontrolou a zobrazením — oznámení je jen bonus.
    }
  }

  /**
   * Uživatel otevřel sekci „Týká se tvého zboží" — oznámení o tom samém už nemá co říct. Volá
   * se i po odhlášení, ať titulek výrobku nezůstane v liště dalšímu uživateli zařízení.
   */
  fun cancel(context: Context) {
    NotificationManagerCompat.from(context).cancel(NOTIFICATION_ID)
  }
}
