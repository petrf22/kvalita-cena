package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.NetContentUom;
import cz.kvalitacena.db.entity.PriceKind;
import cz.kvalitacena.db.entity.QuantityBasis;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Úprava nebo nová položka letáku od moderátora — klient posílá všechna editovatelná pole. */
public record LeafletItemInput(String name, String brand, BigDecimal netContentValue, NetContentUom netContentUom,
    Boolean variableWeight, BigDecimal priceAmount, BigDecimal regularPrice, PriceKind priceKind, Integer multibuyQty,
    BigDecimal multibuyTotal, LocalDate validFrom, LocalDate validTo, Long productId, Boolean createProduct,
    Long categoryId, Integer pageNo, LeafletBbox bbox, QuantityBasis quantityBasis) {
}
