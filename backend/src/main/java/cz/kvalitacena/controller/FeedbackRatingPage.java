package cz.kvalitacena.controller;

import java.util.List;

public record FeedbackRatingPage(List<FeedbackRatingItem> items, int totalCount, boolean hasMore, int upCount,
    int downCount) {
}
