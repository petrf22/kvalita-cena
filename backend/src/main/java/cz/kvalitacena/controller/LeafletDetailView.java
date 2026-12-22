package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.LeafletStatus;
import cz.kvalitacena.db.entity.RetailChain;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;

/** Detail letáku pro moderátora. */
public record LeafletDetailView(Long id, RetailChain chain, String country, String title, LocalDate validFrom, LocalDate validTo,
    LeafletStatus status, String currency, List<LeafletPageView> pages, List<LeafletItemView> items,
    String sourceName, String originalName, String originalUrl, OffsetDateTime createdAt,
    OffsetDateTime processedAt, String rejectReason, String lastError, int attempts) {
}
