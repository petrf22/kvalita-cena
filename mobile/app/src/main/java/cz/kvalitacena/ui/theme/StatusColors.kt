package cz.kvalitacena.ui.theme

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

/**
 * Výstražná oranžová a kladná zelená — role, které Material schéma nemá. Hodnoty jen
 * z docs/design.md („Barevné tokeny"), paleta Ant Design stejně jako na webu; dvojice
 * `x`/`onX` a `xContainer`/`onXContainer` mají stejný význam jako u `colorScheme.error`.
 */
@Immutable
data class StatusColors(
  val warning: Color,
  val onWarning: Color,
  val warningContainer: Color,
  val onWarningContainer: Color,
  val success: Color,
  val onSuccess: Color,
  val successContainer: Color,
  val onSuccessContainer: Color,
)

internal val LightStatusColors = StatusColors(
  warning = Color(0xFFAD4E00),
  onWarning = Color.White,
  warningContainer = Color(0xFFFFF7E6),
  onWarningContainer = Color(0xFF873800),
  success = Color(0xFF237804),
  onSuccess = Color.White,
  successContainer = Color(0xFFF6FFED),
  onSuccessContainer = Color(0xFF135200),
)

internal val DarkStatusColors = StatusColors(
  warning = Color(0xFFE89A3C),
  onWarning = Color.Black,
  warningContainer = Color(0xFF442A11),
  onWarningContainer = Color(0xFFF8CF8D),
  success = Color(0xFF6ABE39),
  onSuccess = Color.Black,
  successContainer = Color(0xFF1D3712),
  onSuccessContainer = Color(0xFFB2E58B),
)

/** Podává [KvalitaACenaTheme] podle režimu; obrazovka čte `LocalStatusColors.current`. */
val LocalStatusColors = staticCompositionLocalOf { LightStatusColors }
