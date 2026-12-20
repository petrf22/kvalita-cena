package cz.kvalitacena.controller;

import java.time.LocalDate;

/** Hlavička letáku od moderátora. */
public record LeafletHeaderInput(Long chainId, String title, LocalDate validFrom, LocalDate validTo) {
}
