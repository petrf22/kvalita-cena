package cz.kvalitacena.controller;

import cz.kvalitacena.config.I18nProperties;
import cz.kvalitacena.config.UserAwareLocaleResolver;
import cz.kvalitacena.db.entity.AppUser;
import cz.kvalitacena.db.repo.AppUserRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.ValidationException;
import cz.kvalitacena.service.CountryResolver;
import cz.kvalitacena.service.HandleRenderer;
import cz.kvalitacena.service.MediaService;
import cz.kvalitacena.service.TrustLevelService;
import cz.kvalitacena.service.UserProfileService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;

/** Země patří k účtu (docs/lokalizace.md) — změna samotného jazyka ji nesmí přepsat. */
@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class ViewerSetLocaleTest {

  @Mock private AppUserRepository appUserRepository;
  @Mock private TrustLevelService trustLevelService;
  @Mock private HandleRenderer handleRenderer;
  @Mock private UserAwareLocaleResolver userAwareLocaleResolver;
  @Mock private UserProfileService userProfileService;
  @Mock private MediaService mediaService;

  private final AppUser user = new AppUser();
  private final Authentication auth =
      new UsernamePasswordAuthenticationToken(UUID.randomUUID(), null, List.of());
  private ViewerGraphQlController controller;

  @BeforeEach
  void setUp() {
    I18nProperties i18n = new I18nProperties();
    i18n.setDefaultCountry("CZ");
    i18n.setSupportedLocales(List.of("cs", "sk", "en"));
    i18n.setCountryCurrency(Map.of("CZ", "CZK", "SK", "EUR"));
    i18n.setCountryLocale(Map.of("CZ", "cs", "SK", "sk"));
    when(appUserRepository.findByPublicUid(any())).thenReturn(Optional.of(user));
    when(appUserRepository.save(user)).thenReturn(user);
    controller = new ViewerGraphQlController(appUserRepository, trustLevelService, handleRenderer, i18n,
        userAwareLocaleResolver, userProfileService, mediaService,
        new CountryResolver(i18n, appUserRepository, null));
  }

  @Test
  void languageChangeKeepsAccountCountry() {
    user.setCountry("CZ");
    assertThat(controller.setLocale("sk", null, auth).country()).isEqualTo("CZ");
    assertThat(user.getLocale()).isEqualTo("sk");
  }

  @Test
  void accountWithoutCountryGetsOneFromLanguage() {
    assertThat(controller.setLocale("sk", null, auth).country()).isEqualTo("SK");
  }

  @Test
  void explicitCountryIsStoredAndUnknownRejected() {
    assertThat(controller.setLocale("cs", "SK", auth).country()).isEqualTo("SK");
    assertThatThrownBy(() -> controller.setLocale("cs", "XX", auth))
        .isInstanceOf(ValidationException.class).extracting("code").isEqualTo(ErrorCode.UNSUPPORTED_COUNTRY);
    assertThat(user.getCountry()).isEqualTo("SK");
  }
}
