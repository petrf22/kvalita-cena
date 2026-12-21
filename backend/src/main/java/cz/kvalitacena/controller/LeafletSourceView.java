package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.LeafletFetchKind;
import cz.kvalitacena.db.entity.RetailChain;

import java.time.OffsetDateTime;
import java.util.List;

/** Zdroj letáků pro admina. */
public record LeafletSourceView(Long id, RetailChain chain, String name, LeafletFetchKind fetchKind, String url,
    String linkPattern, boolean enabled, int checkIntervalHours, OffsetDateTime lastCheckedAt, String lastError,
    String termsNote, List<String> allowedHosts) {
}
