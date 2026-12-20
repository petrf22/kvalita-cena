package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.FeedbackAuthorKind;

import java.time.OffsetDateTime;

/** Zpráva, jak ji vidí autor vlákna — interní poznámky a skryté zprávy sem nikdy nedojdou. */
public record FeedbackMessageView(Long id, FeedbackAuthorKind authorKind, String body, OffsetDateTime createdAt) {
}
