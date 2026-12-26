package cz.kvalitacena.controller;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Kurz pro zobrazení částek účtenky v jiné měně (docs/lokalizace.md, „Účtenka: původní měna a přepočet"). */
public record ReceiptConversion(String currency, BigDecimal rate, LocalDate rateDate) {
}
