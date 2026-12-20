package cz.kvalitacena.controller;

import java.util.List;

/** {@code unreadTotal} = nepřečtené zprávy uživatelů napříč všemi vlákny (bez ohledu na filtr). */
public record AdminFeedbackThreadPage(List<AdminFeedbackThreadSummary> items, int totalCount, boolean hasMore,
    int unreadTotal) {
}
