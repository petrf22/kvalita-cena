package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.LeafletStatus;
import cz.kvalitacena.db.entity.RetailChain;

import java.time.LocalDate;
import java.time.OffsetDateTime;

/** Řádek seznamu letáků v moderaci. */
public record LeafletSummaryView(Long id, RetailChain chain, String title, LocalDate validFrom, LocalDate validTo,
    LeafletStatus status, int pageCount, int itemCount, int pendingCount, int approvedCount, String sourceName,
    String originalName, OffsetDateTime createdAt, String lastError) {
}
