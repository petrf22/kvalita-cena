package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.FeedbackAuthorKind;

import java.time.OffsetDateTime;

/** Zpráva, jak ji vidí správce — včetně interních poznámek a skrytých zpráv. */
public record AdminFeedbackMessage(Long id, FeedbackAuthorKind authorKind, String body, OffsetDateTime createdAt,
    boolean internal, boolean hidden) {
}
