package cz.kvalitacena.controller;

import java.time.OffsetDateTime;

/** Platná blokace autora vlákna; {@code until} null = bez konce. */
public record FeedbackBlockInfo(String reason, OffsetDateTime until, OffsetDateTime createdAt) {
}
