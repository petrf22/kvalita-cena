package cz.kvalitacena.security;

import cz.kvalitacena.db.entity.Product;
import cz.kvalitacena.db.entity.ProductStatus;

/**
 * Kdo smí zboží vidět — jedno pravidlo pro všechna místa, kde se zboží vrací samostatně
 * ({@code ProductGraphQlController}) i vnořeně (vazby upozornění, {@code NoticeGraphQlController}).
 *
 * <p>Viditelnost pod prahem důvěry (docs/reputace.md) — ACTIVE i DRAFT vidí každý (stejné
 * pravidlo jako {@code productSuggestions}), MERGED/REJECTED nikdo. DRAFT musí být
 * dohledatelné i pro jiné přispěvatele, ne jen pro autora — {@code app.catalog.draft-
 * confirmations} vyžaduje potvrzení RŮZNÝMI lidmi (leave-one-out), a k tomu musí ten
 * produkt nejdřív najít/otevřít (skenem kódu, nebo výběrem z {@code productSuggestions} při
 * zakládání podobného zboží) — kdyby `product`/`productByCode` DRAFT cizím lidem schovávaly,
 * potvrzovací mechanismus by nikdy neměl jak nastartovat. Skryté (nahlášené, hidden_at) vidí
 * jen autor a moderátor, ostatním se tváří jako neexistující — nikdy FORBIDDEN, aby existenci
 * skrytého záznamu nešlo odvodit (CLAUDE.md, pravidlo o neviditelných recenzích platí i tady).
 */
public final class ProductVisibility {

  private ProductVisibility() {
  }

  public static boolean isVisible(Product product, ViewerContext viewer) {
    boolean visibleStatus = product.getStatus() == ProductStatus.ACTIVE || product.getStatus() == ProductStatus.DRAFT;
    if (!visibleStatus) return false;
    return product.getHiddenAt() == null || isOwnOrModerated(product, viewer);
  }

  /** Autor zboží nebo moderátor — ti vidí i skryté. */
  public static boolean isOwnOrModerated(Product product, ViewerContext viewer) {
    Long createdBy = product.getCreatedByUserId();
    return viewer.moderator() || (createdBy != null && createdBy.equals(viewer.userId()));
  }
}
