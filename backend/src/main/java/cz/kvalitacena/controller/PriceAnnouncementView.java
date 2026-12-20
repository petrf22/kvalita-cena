package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.AnnouncementOrigin;
import cz.kvalitacena.db.entity.PriceKind;
import cz.kvalitacena.db.entity.QuantityBasis;
import cz.kvalitacena.db.entity.RetailChain;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Akce z letáku u zboží (Product.announcements, docs/letaky.md) — bez autora, jako cenový zápis. */
public record PriceAnnouncementView(Long id, RetailChain chain, BigDecimal priceAmount, String currency,
    PriceKind priceKind, QuantityBasis quantityBasis, Integer multibuyQty, BigDecimal multibuyTotal,
    BigDecimal regularPrice, BigDecimal unitPrice, LocalDate validFrom, LocalDate validTo,
    AnnouncementOrigin origin) {
}
