package cz.kvalitacena.service;

/**
 * Zboží právě vzniklo (ruční založení, sken nad Open Food Facts, zboží z účtenky, agent
 * upozornění). Po commitu ho {@link NoticeMatchingService} spáruje s uloženými nálezy —
 * uživatel, který naskenuje zboží se staženým EANem, má upozornění vidět hned
 * (docs/upozorneni.md, „Párování").
 */
public record ProductCreatedEvent(Long productId) {
}
