package cz.kvalitacena.ui.common

/**
 * Co uživatel napsal (nebo naskenoval) do hledání zboží. Zrcadlo webu
 * (`frontend/src/app/shared/code-query.ts`).
 */
sealed interface CodeQuery {
  /**
   * Globální čárový kód ([isGlobalGtin]) — hledá se podle kódu v katalogu a Open Food Facts
   * (`productLookupByCode`) a při založení zboží se kód propíše do formuláře.
   */
  data class Ean(val code: String) : CodeQuery

  /**
   * Platný GTIN s omezeným oběhem — etiketa z váhy v obchodě (2…): platí jen v řetězci, který
   * ji vytiskl, a nese cenu nebo hmotnost balení, takže podle ní hledat nejde
   * (`docs/rozvoj.md`, „Hledání podle kódu z váhy").
   */
  data object ScaleCode : CodeQuery

  /** Všechno ostatní — hledá se podle názvu. */
  data object Text : CodeQuery
}

fun classifyCodeQuery(query: String): CodeQuery {
  val trimmed = query.trim()
  return when {
    isGlobalGtin(trimmed) -> CodeQuery.Ean(trimmed)
    isValidGtin(trimmed) -> CodeQuery.ScaleCode
    else -> CodeQuery.Text
  }
}
