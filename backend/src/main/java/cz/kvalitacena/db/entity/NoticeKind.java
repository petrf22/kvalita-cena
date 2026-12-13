package cz.kvalitacena.db.entity;

/**
 * Druh upozornění ke zboží (core.product_notice.kind, docs/upozorneni.md, „Druhy a sentiment").
 * Sentiment je druhem určený — v DB je uložený jen kvůli filtru a indexu.
 */
public enum NoticeKind {
  /** Stažení z prodeje, výzva k vrácení. */
  RECALL(NoticeSentiment.NEGATIVE),
  /** Nález SZPI/SVS/ČOI (klamavé označení, nevyhovující vzorek, hygiena prodejny). */
  AUTHORITY_FINDING(NoticeSentiment.NEGATIVE),
  /** Vítěz nebo dobrý výsledek srovnávacího testu. */
  TEST_POSITIVE(NoticeSentiment.POSITIVE),
  /** Propadlo ve srovnávacím testu. */
  TEST_NEGATIVE(NoticeSentiment.NEGATIVE),
  /** Ocenění kvality (Klasa, Regionální potravina). */
  AWARD(NoticeSentiment.POSITIVE);

  private final NoticeSentiment sentiment;

  NoticeKind(NoticeSentiment sentiment) {
    this.sentiment = sentiment;
  }

  public NoticeSentiment sentiment() {
    return sentiment;
  }
}
