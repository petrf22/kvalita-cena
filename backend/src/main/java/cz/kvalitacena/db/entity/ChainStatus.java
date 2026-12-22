package cz.kvalitacena.db.entity;

/** Stav řetězce na trhu. Výběr nabízí jen {@link #SELECTABLE}. */
public enum ChainStatus {
  ACTIVE, OWNERSHIP_CHANGE, CLOSING, PLANNED, DEFUNCT;

  /** Hodnoty nabízené při výběru řetězce — stejné vyjmenovává {@code RetailChainRepository.searchByText}. */
  public static final java.util.Set<ChainStatus> SELECTABLE = java.util.Set.of(ACTIVE, OWNERSHIP_CHANGE, CLOSING);
}
