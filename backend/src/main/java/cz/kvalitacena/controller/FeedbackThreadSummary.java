package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.FeedbackThreadStatus;
import cz.kvalitacena.db.entity.FeedbackThreadType;

import java.time.OffsetDateTime;

/** Řádek seznamu „Moje vlákna"; {@code unreadCount} = nepřečtené odpovědi správce. */
public record FeedbackThreadSummary(Long id, FeedbackThreadType type, String subject, FeedbackThreadStatus status,
    OffsetDateTime createdAt, OffsetDateTime lastActivityAt, int unreadCount) {
}
