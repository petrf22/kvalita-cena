package cz.kvalitacena.db.entity;

/**
 * Stav vlákna zpětné vazby. NEW → READ (správce otevřel) → ANSWERED (správce odpověděl);
 * nová zpráva uživatele vrací vlákno do READ, ať je ve frontě vidět. RESOLVED a CLOSED nastavuje
 * jen správce; do CLOSED už nikdo nepíše a retence ho po čase smaže.
 */
public enum FeedbackThreadStatus {
  NEW,
  READ,
  ANSWERED,
  RESOLVED,
  CLOSED
}
