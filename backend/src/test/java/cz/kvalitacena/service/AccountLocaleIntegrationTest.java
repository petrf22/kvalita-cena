package cz.kvalitacena.service;

import cz.kvalitacena.db.entity.AppUser;
import cz.kvalitacena.db.entity.AppUserStatus;
import cz.kvalitacena.db.repo.AppUserRepository;
import cz.kvalitacena.exception.ErrorCode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Země patří k účtu (docs/lokalizace.md) — souběžný zápis z jiného zařízení se nesmí ztratit. */
@Testcontainers
@SpringBootTest
class AccountLocaleIntegrationTest {

  @Container
  static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:17");

  @DynamicPropertySource
  static void registerProperties(DynamicPropertyRegistry registry) {
    registry.add("spring.datasource.url", postgres::getJdbcUrl);
    registry.add("spring.datasource.username", postgres::getUsername);
    registry.add("spring.datasource.password", postgres::getPassword);
    registry.add("spring.docker.compose.enabled", () -> false);
  }

  @Autowired private AccountLocaleService service;
  @Autowired private AppUserRepository users;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private PlatformTransactionManager transactionManager;

  private UUID uid;

  @BeforeEach
  void createUser() {
    uid = UUID.randomUUID();
    users.saveAndFlush(AppUser.builder().publicUid(uid).emailHash(uid.toString().getBytes())
        .emailEnc(new byte[] {1}).publicHandle("test-" + uid.toString().substring(0, 20))
        .handleAdjective("blue").handleNoun("stork").handleNumber((short) 1).status(AppUserStatus.ACTIVE).build());
  }

  @Test
  void languageChangeNeverTouchesCountry() {
    assertThat(service.update(uid, "en", null, null).getCountry()).isNull();
    service.update(uid, "cs", "CZ", null);
    AppUser user = service.update(uid, "sk", null, null);
    assertThat(user.getCountry()).isEqualTo("CZ");
    assertThat(user.getLocale()).isEqualTo("sk");
  }

  @Test
  void initialCountryFillsOnlyEmptyAccount() {
    assertThat(service.update(uid, "cs", null, "CZ").getCountry()).isEqualTo("CZ");
    service.update(uid, "cs", "SK", null);
    assertThat(service.update(uid, "cs", null, "CZ").getCountry()).isEqualTo("SK");
  }

  @Test
  void countryChosenElsewhereSurvivesRequestThatLoadedTheAccountBefore() {
    service.update(uid, "cs", "CZ", null);
    TransactionTemplate other = new TransactionTemplate(transactionManager);
    other.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    new TransactionTemplate(transactionManager).executeWithoutResult(tx -> {
      AppUser stale = users.findByPublicUid(uid).orElseThrow();
      other.executeWithoutResult(t -> service.update(uid, "cs", "SK", null));
      // Úprava profilu nad entitou, která ještě drží CZ.
      stale.setDisplayName("Nové jméno");
      users.save(stale);
      users.flush();
      service.update(uid, "en", null, null);
    });
    assertThat(jdbc.queryForMap("SELECT country, locale, display_name FROM auth.app_user WHERE public_uid = ?", uid))
        .containsEntry("country", "SK").containsEntry("locale", "en").containsEntry("display_name", "Nové jméno");
  }

  @Test
  void unknownValuesAreRejected() {
    assertThatThrownBy(() -> service.update(uid, "cs", "XX", null)).extracting("code")
        .isEqualTo(ErrorCode.UNSUPPORTED_COUNTRY);
    assertThatThrownBy(() -> service.update(uid, "cs", null, "XX")).extracting("code")
        .isEqualTo(ErrorCode.UNSUPPORTED_COUNTRY);
    assertThatThrownBy(() -> service.update(uid, "xx", null, null)).extracting("code")
        .isEqualTo(ErrorCode.LOCALE_UNSUPPORTED);
    assertThatThrownBy(() -> service.update(UUID.randomUUID(), "cs", null, null)).extracting("code")
        .isEqualTo(ErrorCode.ACCOUNT_GONE);
  }
}
