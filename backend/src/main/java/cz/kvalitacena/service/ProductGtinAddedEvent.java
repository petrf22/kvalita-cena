package cz.kvalitacena.service;

/**
 * Existující zboží dostalo první EAN (učení kódu z účtenky — {@code ReceiptReviewService
 * .learnCode}, {@code ReceiptItemRematchService.learnCodes}). Po commitu ho
 * {@link NoticeMatchingService} spáruje s uloženými nálezy stejně jako nově vzniklé zboží
 * ({@link ProductCreatedEvent}) — jinak by zveřejněný nález s tímto EAN zůstal bez vazby
 * a další sken by varování neukázal.
 */
public record ProductGtinAddedEvent(Long productId) {
}
