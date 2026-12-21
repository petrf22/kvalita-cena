package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.LeafletFetchKind;

import java.util.List;

/** Zdroj letáků od admina. */
public record LeafletSourceInput(Long chainId, String name, LeafletFetchKind fetchKind, String url, String linkPattern,
    boolean enabled, int checkIntervalHours, String termsNote, List<String> allowedHosts) {
}
