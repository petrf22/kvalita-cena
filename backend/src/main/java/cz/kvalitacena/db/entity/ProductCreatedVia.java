package cz.kvalitacena.db.entity;

/**
 * Jak zboží vzniklo (core.product.created_via). {@link #RECEIPT} je „zboží z účtenky" —
 * druhová položka založená zveřejněním nespárovaného řádku účtenky, bez ověřených náležitostí
 * (docs/datovy-model.md, „Účtenky"). Klient ho kreslí jinak a hledání ho řadí za ostatní shody.
 */
public enum ProductCreatedVia {
  USER,
  RECEIPT,
  /**
   * Založil denní agent upozornění z úředního nálezu s EAN, který katalog neznal
   * (docs/upozorneni.md, „Nálezy z úředních zdrojů a testů") — DRAFT, bez autora, ať jde
   * rozlišit, doplnit nebo sloučit.
   */
  AGENT,
  /**
   * Založil moderátor schválením akčního letáku (docs/letaky.md) — bezkódová položka řetězce,
   * ACTIVE, protože ji potvrdil člověk. Jen přes ProductCatalogService.leafletItem.
   */
  LEAFLET
}
