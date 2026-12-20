package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.FeedbackThreadStatus;
import cz.kvalitacena.db.entity.FeedbackThreadType;

import java.time.OffsetDateTime;
import java.util.List;

/** Detail vlákna pro správce; {@code authorBlock} null = autor není zablokovaný. */
public record AdminFeedbackThread(Long id, FeedbackThreadType type, String subject, FeedbackThreadStatus status,
    String authorPseudonym, OffsetDateTime createdAt, OffsetDateTime lastActivityAt, OffsetDateTime closedAt,
    FeedbackTechInfo techInfo, List<AdminFeedbackMessage> messages, FeedbackBlockInfo authorBlock) {
}
