package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.Category;
import cz.kvalitacena.db.entity.LeafletItemStatus;
import cz.kvalitacena.db.entity.NetContentUom;
import cz.kvalitacena.db.entity.PriceKind;
import cz.kvalitacena.db.entity.Product;
import cz.kvalitacena.db.entity.QuantityBasis;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/** Položka letáku pro moderátora (návrh modelu + úpravy moderátora). */
public record LeafletItemView(Long id, int pageNo, int seq, LeafletBbox bbox, String rawText, String name, String brand,
    BigDecimal netContentValue, NetContentUom netContentUom, boolean variableWeight, BigDecimal priceAmount,
    BigDecimal regularPrice, PriceKind priceKind, Integer multibuyQty, BigDecimal multibuyTotal, LocalDate validFrom,
    LocalDate validTo, Double confidence, List<LeafletCandidateView> candidates, Product product,
    boolean createProduct, Category category, LeafletItemStatus status, Long announcementId,
    QuantityBasis quantityBasis) {
}
