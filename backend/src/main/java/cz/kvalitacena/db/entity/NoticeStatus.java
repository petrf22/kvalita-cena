package cz.kvalitacena.db.entity;

/** Stav upozornění ke zboží — veřejné je jen {@code PUBLISHED} v době platnosti. */
public enum NoticeStatus {
  /** Návrh od agenta nebo rozpracované moderátorem — nikdy veřejné. */
  DRAFT,
  PUBLISHED,
  /** Zamítnutý návrh — zůstává kvůli deduplikaci návrhů agenta. */
  REJECTED,
  /** Moderátor zveřejněné stáhl (oprava chyby, nesmí čekat na konec platnosti). */
  WITHDRAWN
}
