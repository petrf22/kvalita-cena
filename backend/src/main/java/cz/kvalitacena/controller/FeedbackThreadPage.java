package cz.kvalitacena.controller;

import java.util.List;

/**
 * Moje vlákna. {@code canWrite} false = funkce zpětné vazby je uživateli zablokovaná — klient
 * ukáže neutrální hlášku, důvod ani délku blokace neprozrazuje.
 */
public record FeedbackThreadPage(List<FeedbackThreadSummary> items, int totalCount, boolean hasMore,
    int unreadCount, boolean canWrite) {
}
