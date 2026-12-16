package cz.kvalitacena

import android.app.Application
import cz.kvalitacena.crash.CrashReporter
import cz.kvalitacena.notice.NoticeNotifications
import cz.kvalitacena.notice.NoticeWork
import cz.kvalitacena.price.PriceWork
import cz.kvalitacena.receipt.ReceiptNotifications
import cz.kvalitacena.receipt.ReceiptWork
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.filterNotNull
import kotlinx.coroutines.launch
import org.osmdroid.config.Configuration

class KvalitaACenaApplication : Application() {
  /** Žije s procesem — jen pro sledování přihlášení kvůli plánování práce na pozadí. */
  private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

  override fun onCreate() {
    super.onCreate()
    AppContainer.init(this)
    // Bez třetí strany (docs/soukromi.md) — viz CrashReporter. Musí naběhnout co nejdřív, ať
    // zachytí i pády, ke kterým dojde ještě během inicializace zbytku appky.
    CrashReporter.install(this, BuildConfig.VERSION_NAME)

    // Kontrola zpracovaných účtenek jen u toho, kdo je používá (ReceiptWork) — KEEP interval
    // neresetuje, takže opakovaný start appky nic neposouvá.
    if (AppContainer.receiptPrefs.receiptsUsed) {
      ReceiptNotifications.ensureChannel(this)
      ReceiptWork.schedulePeriodicStatus(this)
    }

    // Denní kontrola upozornění k vlastnímu zboží (notice/NoticeWork) jen pro přihlášeného —
    // anonym žádné vlastní zboží nemá. Stav přihlášení se dozví až obnova session (MainActivity,
    // nebo worker v procesu bez UI), proto se sleduje, ne čte jednou; sleduje se i přihlášení
    // a odhlášení za běhu. Dokud appka neví (sessionKnown), neplánuje ani neruší nic.
    appScope.launch {
      val auth = AppContainer.authRepository
      combine(auth.sessionKnown, auth.isLoggedIn) { known, loggedIn -> if (known) loggedIn else null }
        .filterNotNull()
        .distinctUntilChanged()
        .collect { loggedIn ->
          if (loggedIn) {
            NoticeNotifications.ensureChannel(this@KvalitaACenaApplication)
            NoticeWork.schedule(this@KvalitaACenaApplication)
          } else {
            NoticeWork.cancel(this@KvalitaACenaApplication)
            // Už zobrazené oznámení u jediné shody nese titulek konkrétního výrobku — po
            // odhlášení ho nesmí vidět další uživatel zařízení.
            NoticeNotifications.cancel(this@KvalitaACenaApplication)
          }
        }
    }

    // Ceny zapsané bez signálu (price/PendingPriceStore): odeslání plánuje už zápis, tohle je
    // pojistka pro případ, že systém naplánovanou práci zahodil (vynucené zastavení appky).
    PriceWork.enqueueIfPending(this)

    // Cache dlaždic do appce vlastního (scoped) adresáře — bez tohle by osmdroid defaultně
    // sáhl na veřejné externí úložiště a vyžadoval WRITE_EXTERNAL_STORAGE, které appka nemá
    // (a nepotřebuje, viz AndroidManifest.xml). userAgentValue je nutný, jinak OSM tile server
    // dotazy odmítá (stejné pravidlo jako User-Agent na Nominatimu, docs/soukromi.md v backendu).
    Configuration.getInstance().apply {
      osmdroidBasePath = getExternalFilesDir("osmdroid")
      osmdroidTileCache = getExternalFilesDir("osmdroid/tiles")
      userAgentValue = packageName
    }
  }
}
