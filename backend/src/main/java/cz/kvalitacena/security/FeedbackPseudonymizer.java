package cz.kvalitacena.security;

import jakarta.annotation.PostConstruct;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.Base64;
import java.util.HexFormat;

/**
 * Pseudonym autora vlákna zpětné vazby pro správce („Uživatel #a3f9c2") — stabilní pro jeden
 * účet, ale záměrně NENÍ veřejný handle ani publicUid: vlákno pak nejde spojit s recenzemi
 * a cenami téhož člověka (docs/soukromi.md, „Zpětná vazba").
 *
 * <p>HMAC-SHA256(user_id) s klíčem odvozeným z {@code app.jwt.secret} — bez klíče nejde pseudonym
 * spočítat zpětně z id. Rotace JWT tajemství pseudonymy změní; pro správce je to jen jiný štítek,
 * vazby v DB vedou přes {@code user_id}.
 */
@Component
public class FeedbackPseudonymizer {

  /** 6 hex znaků = 16,7 mil. hodnot — u malé komunity prakticky bez kolizí. */
  static final int LENGTH = 6;
  private static final String HMAC_ALGO = "HmacSHA256";
  private static final String KEY_DERIVATION_INFO = "kvalitacena-feedback-pseudonym-v1";

  @Value("${app.jwt.secret}")
  private String jwtSecretBase64;

  private SecretKeySpec key;

  public FeedbackPseudonymizer() {
  }

  /** Pro testy bez Spring kontextu. */
  public FeedbackPseudonymizer(String jwtSecretBase64) {
    this.jwtSecretBase64 = jwtSecretBase64;
    init();
  }

  @PostConstruct
  void init() {
    byte[] secret = Base64.getDecoder().decode(jwtSecretBase64);
    key = new SecretKeySpec(hmac(new SecretKeySpec(secret, HMAC_ALGO),
        KEY_DERIVATION_INFO.getBytes(StandardCharsets.UTF_8)), HMAC_ALGO);
  }

  public String pseudonymOf(long userId) {
    byte[] digest = hmac(key, Long.toString(userId).getBytes(StandardCharsets.UTF_8));
    return HexFormat.of().formatHex(digest).substring(0, LENGTH);
  }

  private static byte[] hmac(SecretKeySpec keySpec, byte[] data) {
    try {
      Mac mac = Mac.getInstance(HMAC_ALGO);
      mac.init(keySpec);
      return mac.doFinal(data);
    } catch (GeneralSecurityException e) {
      throw new IllegalStateException(e);
    }
  }
}
