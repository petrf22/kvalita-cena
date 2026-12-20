package cz.kvalitacena.controller;

import java.time.OffsetDateTime;

/**
 * Platná blokace zpětné vazby v přehledu správce. {@code id} je vlastní id blokace, ne účtu —
 * autor je vidět jen pseudonymem, stejně jako ve frontě vláken.
 */
public record AdminFeedbackBlock(Long id, String authorPseudonym, String reason, OffsetDateTime until,
    OffsetDateTime createdAt) {
}
