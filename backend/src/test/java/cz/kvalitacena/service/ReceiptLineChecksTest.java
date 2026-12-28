package cz.kvalitacena.service;

import cz.kvalitacena.config.ReceiptProperties;
import cz.kvalitacena.db.entity.ReceiptLine;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import static org.assertj.core.api.Assertions.assertThat;

/** Výchozí {@code app.receipt.non-product-pattern} — zálohy se nesmí zveřejnit jako zboží. */
class ReceiptLineChecksTest {

  private final ReceiptLineChecks checks = new ReceiptLineChecks(new ReceiptProperties());

  @ParameterizedTest
  @CsvSource({
      "zaloha lahev, true", "vratny obal, true", "pfand 0 25 em, true", "pfand 0 25 euro, true",
      "einwegpfand, true", "pfandruckgabe, true", "leergut, true",
      "cola pfandfrei, false", "pfanne 28 cm, false", "mineralwasser still, false", "rohlik, false"})
  void depositIsNotProduct(String labelNorm, boolean nonProduct) {
    assertThat(checks.isNonProduct(ReceiptLine.builder().labelNorm(labelNorm).build())).isEqualTo(nonProduct);
  }
}
