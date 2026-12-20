package cz.kvalitacena.ui.feedback

/**
 * Čistá validace zpětné vazby — mimo Compose, ať jde otestovat JUnitem bez instrumentace
 * (stejný vzor jako `ui/price/PriceRowValidation.kt`). Zrcadlí `FeedbackThreadService`
 * na backendu (`validateSubject`/`validateBody`, komentář k hodnocení v `rate`): server je
 * autoritativní, klient jen brání odeslání, které by stejně skončilo chybou. Limity se
 * předávají zvenčí (`feedbackSettings`), ne jako konstanty — žijí v konfiguraci serveru.
 *
 * Délky se počítají v UTF-16 jednotkách (`String.length`) stejně jako v Javě na serveru.
 */

private val WHITESPACE_RUN = Regex("\\s+")

/** Předmět tak, jak ho uloží server: bez okrajových mezer, vnitřní běhy bílých znaků jako jedna mezera. */
fun normalizeFeedbackSubject(raw: String): String = raw.trim().replace(WHITESPACE_RUN, " ")

fun isFeedbackSubjectValid(raw: String, minLength: Int, maxLength: Int): Boolean =
  normalizeFeedbackSubject(raw).length in minLength..maxLength

/** Text zprávy: nesmí být prázdný a po oříznutí okrajových mezer se musí vejít do limitu. */
fun isFeedbackBodyValid(raw: String, maxLength: Int): Boolean =
  raw.isNotBlank() && raw.trim().length <= maxLength

/** Komentář k 👍/👎 je nepovinný — prázdný je platný, vyplněný jen do limitu. */
fun isFeedbackRatingCommentValid(raw: String, maxLength: Int): Boolean = raw.trim().length <= maxLength

/**
 * Text první zprávy se záznamem o posledním pádu appky (`crash/CrashReporter.kt`), který
 * uživatel VÝSLOVNĚ zaškrtl — samostatné pole pro diagnostiku server nemá. Záznam jde na konec
 * pod nadpis [header] a ořízne se tak, aby celek nepřesáhl [maxLength]; text uživatele se
 * nezkracuje nikdy. Nevejde-li se ani nadpis, vrátí se jen text uživatele.
 */
fun feedbackBodyWithCrashReport(body: String, crashReport: String, header: String, maxLength: Int): String {
  val text = body.trim()
  val report = crashReport.trim()
  if (!crashReportFits(body, crashReport, header, maxLength)) return text
  val prefix = "$text\n\n$header\n"
  return prefix + report.take(maxLength - prefix.length).trimEnd()
}

/**
 * Vejde se do zprávy aspoň část záznamu o pádu? `false` = text je tak dlouhý, že by se přiložil
 * jen nadpis, nebo ani ten — záznam pak neodejde a appka ho nesmí smazat jako odeslaný.
 */
fun crashReportFits(body: String, crashReport: String, header: String, maxLength: Int): Boolean {
  if (crashReport.isBlank()) return false
  return maxLength - "${body.trim()}\n\n$header\n".length > 0
}
