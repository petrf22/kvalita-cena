package cz.kvalitacena.service;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.time.OffsetDateTime;

import static org.assertj.core.api.Assertions.assertThat;

class ReceiptTimezoneTest {

  @Test
  void purchaseDayIsTheOnePrintedOnReceipt() {
    // Rumunsko, úterý 00:30 — v Praze je ještě pondělí.
    OffsetDateTime purchasedAt = OffsetDateTime.parse("2026-12-14T22:30:00Z");
    assertThat(day(purchasedAt, "RO")).isEqualTo(LocalDate.of(2026, 12, 15));
    assertThat(day(purchasedAt, "SK")).isEqualTo(LocalDate.of(2026, 12, 14));
    assertThat(day(purchasedAt, null)).isEqualTo(LocalDate.of(2026, 12, 14));
    // Portugalsko 23:30 — v Praze už je další den.
    assertThat(day(OffsetDateTime.parse("2026-12-14T23:30:00Z"), "PT")).isEqualTo(LocalDate.of(2026, 12, 14));
  }

  private static LocalDate day(OffsetDateTime at, String country) {
    return at.atZoneSameInstant(ReceiptTimezone.forCountry(country)).toLocalDate();
  }
}
