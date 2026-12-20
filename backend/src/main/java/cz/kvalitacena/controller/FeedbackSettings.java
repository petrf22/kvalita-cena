package cz.kvalitacena.controller;

/** Veřejná konfigurace zpětné vazby — klient z ní bere limity, odkaz na GitHub a prahy výzvy. */
public record FeedbackSettings(String githubIssuesUrl, int minSubjectLength, int maxSubjectLength,
    int maxBodyLength, int maxRatingCommentLength, int promptAfterUses, int promptAfterDays,
    int promptSnoozeDays, int promptMaxDismissals) {
}
