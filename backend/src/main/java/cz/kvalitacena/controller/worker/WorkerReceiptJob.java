package cz.kvalitacena.controller.worker;

import java.time.OffsetDateTime;
import java.util.List;

/**
 * Úloha předaná workeru — jen to, co ke čtení účtenky potřebuje: obrázky v pořadí a nápověda
 * k datu (kdy uživatel fotil). Žádná identita vlastníka.
 *
 * <p>{@code rawText} je vyplněný jen u nového rozpoznání účtenky, jejíž obrázky už smazala
 * retence: {@code imagePaths} je pak prázdné a worker znovu rozebere uložený text (bez OCR,
 * docs/ai.md, „Nové rozpoznání"). Uložený text nemá patičku, ve které bývá DIČ, takže s ním jde
 * i to, co z ní zjistilo první rozpoznání: {@code storeCountry}, {@code printedCurrency} (jen
 * měna doložená tiskem) a {@code language}. Bez nich by worker četl německou účtenku českým
 * profilem a správné ceny nahradil chybnými. U obrázků jsou {@code null}, tam rozhoduje tisk.
 */
public record WorkerReceiptJob(Long receiptId, OffsetDateTime capturedAt, OffsetDateTime leaseUntil,
    List<String> imagePaths, String rawText, String storeCountry, String printedCurrency, String language) {
}
