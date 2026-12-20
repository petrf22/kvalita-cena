package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.Product;

/** Kandidát ze zboží katalogu k položce letáku — jen návrh serveru. */
public record LeafletCandidateView(Product product, double score) {
}
