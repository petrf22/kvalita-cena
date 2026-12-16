package cz.kvalitacena.db.entity;

/**
 * Jak vznikla vazba nálezu na zboží (core.product_notice_link.match_method). Automaticky
 * potvrzená smí být jen {@link #EAN_EXACT} — přesná shoda EAN, který výslovně uvádí úřední
 * zdroj. Ostatní jsou jen návrh do fronty moderátora (docs/upozorneni.md).
 */
public enum NoticeMatchMethod {
  EAN_EXACT,
  BRAND_MODEL,
  FUZZY,
  MANUAL
}
