package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.FeedbackThreadType;

/** {@code techInfo} null = uživatel odškrtl „Přiložit technické údaje". */
public record CreateFeedbackThreadInput(FeedbackThreadType type, String subject, String body,
    FeedbackTechInfo techInfo) {
}
