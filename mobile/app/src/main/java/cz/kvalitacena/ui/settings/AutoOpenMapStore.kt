package cz.kvalitacena.ui.settings

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

private const val PREFS_NAME = "kvalita_a_cena_settings"
private const val KEY_AUTO_OPEN_MAP = "auto_open_map"

/**
 * Smí se mapa ve formuláři obchodu otevřít sama, když se poloha dohledá bez klepnutí? Výchozí je
 * NE: otevření mapy stahuje dlaždice přímo z telefonu a poskytovatel při tom vidí IP uživatele
 * (docs/soukromi.md, „Mapové dlaždice"), zapnout to proto musí uživatel sám v Nastavení. Volba
 * zůstává v zařízení. Webový protějšek: frontend services/auto-open-map-service.ts.
 */
class AutoOpenMapStore(context: Context) {

  private val prefs: SharedPreferences =
    context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  var enabled: Boolean by mutableStateOf(prefs.getBoolean(KEY_AUTO_OPEN_MAP, false))
    private set

  fun select(value: Boolean) {
    enabled = value
    prefs.edit().putBoolean(KEY_AUTO_OPEN_MAP, value).apply()
  }
}
