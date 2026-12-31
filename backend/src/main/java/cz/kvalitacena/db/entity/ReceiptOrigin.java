package cz.kvalitacena.db.entity;

/** Kdo účtenku přečetl (docs/soukromi.md, „Účtenky"). */
public enum ReceiptOrigin {
  /** Fotky čte worker provozovatele. */
  PHOTO,
  /** Elektronický doklad přečetl klient — server má jen odeslané údaje, žádný obrázek ani úlohu. */
  ELECTRONIC
}
