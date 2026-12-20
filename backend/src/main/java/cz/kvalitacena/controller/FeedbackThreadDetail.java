package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.FeedbackThreadStatus;
import cz.kvalitacena.db.entity.FeedbackThreadType;

import java.time.OffsetDateTime;
import java.util.List;

/** Detail vlastního vlákna. {@code canReply} false u uzavřeného vlákna nebo zablokované funkce. */
public record FeedbackThreadDetail(Long id, FeedbackThreadType type, String subject, FeedbackThreadStatus status,
    OffsetDateTime createdAt, OffsetDateTime lastActivityAt, FeedbackTechInfo techInfo,
    List<FeedbackMessageView> messages, boolean canReply) {
}
