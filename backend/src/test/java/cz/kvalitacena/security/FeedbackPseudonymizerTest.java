package cz.kvalitacena.security;

import org.junit.jupiter.api.Test;

import java.util.Base64;

import static org.assertj.core.api.Assertions.assertThat;

/** Pseudonym autora pro správce: stabilní, krátký, závislý na tajemství, ne odvoditelný z id. */
class FeedbackPseudonymizerTest {

  private static final String SECRET = Base64.getEncoder().encodeToString("tajemstvi-pro-test-32-bajtu-dlouhe".getBytes());
  private static final String OTHER_SECRET = Base64.getEncoder().encodeToString("jine-tajemstvi-pro-test-32-bajtu!".getBytes());

  @Test
  void isStableAndHexOfFixedLength() {
    FeedbackPseudonymizer pseudonymizer = new FeedbackPseudonymizer(SECRET);
    String first = pseudonymizer.pseudonymOf(42L);
    assertThat(first).hasSize(FeedbackPseudonymizer.LENGTH).matches("[0-9a-f]+");
    assertThat(new FeedbackPseudonymizer(SECRET).pseudonymOf(42L)).isEqualTo(first);
  }

  @Test
  void differsBetweenUsersAndSecrets() {
    FeedbackPseudonymizer pseudonymizer = new FeedbackPseudonymizer(SECRET);
    assertThat(pseudonymizer.pseudonymOf(42L)).isNotEqualTo(pseudonymizer.pseudonymOf(43L));
    assertThat(new FeedbackPseudonymizer(OTHER_SECRET).pseudonymOf(42L)).isNotEqualTo(pseudonymizer.pseudonymOf(42L));
  }
}
