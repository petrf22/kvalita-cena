package cz.kvalitacena.service;

import cz.kvalitacena.db.entity.Product;
import cz.kvalitacena.db.entity.ProductScope;
import cz.kvalitacena.db.entity.RetailChain;
import cz.kvalitacena.db.entity.Store;
import org.springframework.stereotype.Service;

/** Jediný zdroj pravidel, ve které provozovně lze použít lokální bezkódový produkt. */
@Service
public class ProductScopeService {

  public void assignLocalScope(Product product, Store store) {
    if (store.getChain() != null) {
      product.setCatalogScope(ProductScope.CHAIN);
      product.setScopeChain(store.getChain());
      product.setScopeStore(null);
    } else {
      product.setCatalogScope(ProductScope.STORE);
      product.setScopeChain(null);
      product.setScopeStore(store);
    }
  }

  /**
   * Smí mít zboží akci řetězce z letáku (docs/letaky.md, „Moderace") — globální zboží ano,
   * zboží řetězce jen téhož řetězce, zboží jedné samostatné provozovny nikdy (leták mluví za
   * všechny provozovny řetězce).
   */
  public boolean isAvailableInChain(Product product, RetailChain chain) {
    return switch (product.getCatalogScope()) {
      case GLOBAL, LEGACY_GLOBAL -> true;
      case CHAIN -> product.getScopeChain() != null && chain != null
          && product.getScopeChain().getId().equals(chain.getId());
      case STORE -> false;
    };
  }

  public boolean isAvailableAt(Product product, Store store) {
    return switch (product.getCatalogScope()) {
      case GLOBAL, LEGACY_GLOBAL -> true;
      case CHAIN -> product.getScopeChain() != null && store.getChain() != null
          && product.getScopeChain().getId().equals(store.getChain().getId());
      case STORE -> product.getScopeStore() != null
          && product.getScopeStore().getId().equals(store.getId());
    };
  }
}
