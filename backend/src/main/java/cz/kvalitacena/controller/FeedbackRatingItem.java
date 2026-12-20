package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.ClientKind;
import cz.kvalitacena.db.entity.FeedbackRatingValue;

import java.time.OffsetDateTime;

public record FeedbackRatingItem(Long id, FeedbackRatingValue value, String comment, ClientKind clientKind,
    String appVersion, OffsetDateTime createdAt) {
}
