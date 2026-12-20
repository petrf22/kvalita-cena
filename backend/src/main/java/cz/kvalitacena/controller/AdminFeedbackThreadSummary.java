package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.FeedbackThreadStatus;
import cz.kvalitacena.db.entity.FeedbackThreadType;

import java.time.OffsetDateTime;

/** Řádek fronty správce — autor jen pseudonymem, nikdy e-mail, handle ani id. */
public record AdminFeedbackThreadSummary(Long id, FeedbackThreadType type, String subject,
    FeedbackThreadStatus status, String authorPseudonym, OffsetDateTime createdAt, OffsetDateTime lastActivityAt,
    int unreadCount) {
}
