package cz.kvalitacena.price

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkInfo
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import cz.kvalitacena.AppContainer
import cz.kvalitacena.crash.AppLog
import cz.kvalitacena.network.GraphQlAppException
import cz.kvalitacena.network.SubmitObservationsInput
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.map

/**
 * Odesílání cen z fronty ([PendingPriceStore]) přes WorkManager — stejný důvod jako u účtenek
 * (`receipt/ReceiptWork`): práce přežije zavření appky i restart telefonu a spustí se sama, až
 * je připojení, bez GMS.
 */
object PriceWork {
  private const val UPLOAD_WORK = "price-upload"

  /**
   * Jedna společná práce pro celou frontu, ne práce na položku: ceny odcházejí postupně v pořadí
   * zápisu a dvě souběžné práce by si mohly tutéž položku poslat dvakrát. `REPLACE` zároveň
   * znamená „zkus to hned" — po ručním „Zkusit znovu" se nečeká na odstup po předchozím selhání.
   */
  fun enqueueUpload(context: Context) {
    val request = OneTimeWorkRequestBuilder<PriceUploadWorker>()
      .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
      .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
      .build()
    WorkManager.getInstance(context).enqueueUniqueWork(UPLOAD_WORK, ExistingWorkPolicy.REPLACE, request)
  }

  /** Při startu appky: zbylo-li něco čekajícího (práci mohl systém zahodit), naplánovat znovu. */
  fun enqueueIfPending(context: Context) {
    // I položky odložené kvůli přihlášení: jestli už vlastník přihlášený je, pozná až worker
    // (přihlášení se po startu teprve obnovuje) a vrátí je mezi čekající sám.
    val worthTrying = AppContainer.pendingPrices.pending.value.any {
      it.state == PendingPriceState.WAITING || it.errorCode == CODE_PRICE_REQUIRES_LOGIN
    }
    if (worthTrying) enqueueUpload(context)
  }

  /**
   * Běží právě odesílání fronty? Pro obrazovku čekajících cen („Odesílá se…" místo „čeká").
   * Jedna práce na celou frontu, takže říká jen „něco se posílá", ne kterou položku.
   */
  fun uploadRunning(context: Context): Flow<Boolean> =
    WorkManager.getInstance(context).getWorkInfosForUniqueWorkFlow(UPLOAD_WORK)
      .map { infos -> infos.any { it.state == WorkInfo.State.RUNNING } }
      .distinctUntilChanged()
}

/**
 * Pošle všechny čekající ceny. Položku, kterou nejde odeslat bez uživatele, označí
 * ([PendingPriceState.NEEDS_PRODUCT]/[PendingPriceState.FAILED]) a pokračuje další — jedna
 * vadná cena nesmí zadržet zbytek fronty.
 */
class PriceUploadWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {

  override suspend fun doWork(): Result {
    AppContainer.init(applicationContext)
    val store = AppContainer.pendingPrices
    store.refresh()

    // Worker může běžet v procesu, kde se appka ještě nespustila — stav přihlášení se zjistí
    // z uloženého refresh tokenu, nikdy z přítomnosti access tokenu (kořenový CLAUDE.md).
    val auth = AppContainer.authRepository
    if (!auth.sessionKnown.value) auth.restoreSession()

    // Vlastník se mezitím přihlásil zpět — jeho odložené ceny se vracejí do fronty.
    store.pending.value
      .filter { revivesAfterLogin(it, auth.isLoggedIn.value, auth.currentUserUid()) }
      .forEach { store.retry(it.id) }

    var retryLater = false
    for (queued in store.pending.value.filter { it.state == PendingPriceState.WAITING }) {
      // Znovu z disku: uživatel ji mezitím mohl smazat nebo upravit v seznamu čekajících.
      val price = store.get(queued.id)?.takeIf { it.state == PendingPriceState.WAITING } ?: continue
      when (ownerCheck(price.ownerUid, auth.isLoggedIn.value, auth.currentUserUid())) {
        OwnerCheck.OK -> Unit
        OwnerCheck.WAIT -> {
          retryLater = true
          continue
        }
        OwnerCheck.REQUIRES_LOGIN -> {
          store.markFailed(price.id, CODE_PRICE_REQUIRES_LOGIN, null)
          continue
        }
      }
      if (!upload(store, price)) retryLater = true
    }
    return if (retryLater) Result.retry() else Result.success()
  }

  /** Vrací `false`, když má smysl zkusit položku později (síť); jinak je vyřízená nebo označená. */
  private suspend fun upload(store: PendingPriceStore, price: PendingPrice): Boolean {
    val client = AppContainer.graphQlClient
    var current = price
    try {
      val productId = current.productId ?: run {
        val lookup = client.productLookupByCode(current.barcode.orEmpty())
        when (
          val decision = lookupDecision(
            status = lookup.status,
            productId = lookup.product?.id,
            isVariableWeight = lookup.product?.isVariableWeight == true,
            basisChosenByUser = current.basisChosenByUser,
          )
        ) {
          is LookupDecision.Submit -> {
            // Uložit hned: spadne-li odeslání, příští pokus už zboží nehledá.
            store.resolveProduct(current.id, decision.productId, lookup.product?.name)
            decision.productId
          }
          is LookupDecision.NeedsProduct -> {
            store.markNeedsProduct(current.id, decision.reason, decision.productId, lookup.product?.name)
            return true
          }
          LookupDecision.Retry -> return false
        }
      }
      // Kolize jednoho druhu ceny shodí celou dávku — vyřadí se jen ten druh a zbytek jde znovu.
      // Každé kolo dávku zmenší, takže smyčka skončí nejpozději po počtu řádků.
      while (true) {
        try {
          client.submitObservations(
            SubmitObservationsInput(
              productId = productId,
              storeId = current.storeId,
              productAlias = current.productAlias,
              quantityBasis = current.quantityBasis,
              observedAt = current.observedAt,
              prices = current.prices,
              // Id položky je id odeslání — opakování po ztracené odpovědi server pozná.
              clientSubmissionId = current.id,
            ),
          )
          store.delete(current.id)
          // Práh nenápadné výzvy ke zpětné vazbě počítá ceny uložené na serveru, i ty z fronty.
          AppContainer.feedbackPrefs.recordSavedPrice()
          return true
        } catch (e: GraphQlAppException) {
          val remaining = pricesAfterKindCollision(e, current.prices) ?: throw e
          if (remaining.isEmpty()) {
            // Všechny druhy z dávky už server pro ten den má — není co poslat.
            store.delete(current.id)
            return true
          }
          val kind = current.prices.first { it !in remaining }.priceKind
          current = store.dropPriceKind(current.id, kind) ?: return true
        }
      }
    } catch (e: Exception) {
      return when (submitFailureAction(e)) {
        SubmitFailureAction.RETRY -> false
        SubmitFailureAction.FAILED -> {
          val code = (e as? GraphQlAppException)?.code
            ?: CODE_CLIENT_UPDATE_REQUIRED.takeIf { e is cz.kvalitacena.network.ClientUpdateRequiredException }
          AppLog.e("Cenu z fronty se nepodařilo odeslat: ${code ?: e::class.simpleName}", e)
          store.markFailed(current.id, code, (e as? GraphQlAppException)?.serverMessage)
          true
        }
      }
    }
  }
}
