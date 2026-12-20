package cz.kvalitacena.controller;

import java.util.List;

/** Stránka seznamu letáků. */
public record LeafletPageResult(List<LeafletSummaryView> items, int totalCount) {
}
