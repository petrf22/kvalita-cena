package cz.kvalitacena.service;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/** Rozklad adresy z účtenky — stejně ho dělá web (receipt-store-prefill.ts) i mobil (ReceiptStorePrefill.kt). */
class ReceiptMatchingServiceAddressTest {

  @Test
  void postalCodeHasFiveDigitsOrFourInAustria() {
    assertAddress("Nádražní 1, 100 00 Vzorov", "Nádražní 1", "100 00", "Vzorov");
    assertAddress("Musterstraße 24, 12345 Musterstadt", "Musterstraße 24", "12345", "Musterstadt");
    assertAddress("Ring 1, 1010 Wien", "Ring 1", "1010", "Wien");
    assertAddress("Hlavní 5, Brno", "Hlavní 5", null, "Brno");
  }

  private static void assertAddress(String raw, String street, String postalCode, String city) {
    ReceiptMatchingService.HeaderAddress address = ReceiptMatchingService.splitAddress(raw);
    assertThat(address).isEqualTo(new ReceiptMatchingService.HeaderAddress(street, postalCode, city));
  }
}
