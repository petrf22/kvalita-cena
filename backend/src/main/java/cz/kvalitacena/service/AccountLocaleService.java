package cz.kvalitacena.service;

import cz.kvalitacena.config.I18nProperties;
import cz.kvalitacena.db.entity.AppUser;
import cz.kvalitacena.db.repo.AppUserRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.UnauthorizedException;
import cz.kvalitacena.exception.ValidationException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.UUID;

/** Jazyk a země účtu (docs/lokalizace.md). Každý údaj se zapisuje zvlášť a atomicky. */
@Service
@RequiredArgsConstructor
public class AccountLocaleService {

  private final AppUserRepository appUserRepository;
  private final I18nProperties i18nProperties;
  private final CountryResolver countryResolver;

  /**
   * @param country        výslovná volba uživatele, přepíše uloženou zemi; {@code null} = beze změny
   * @param initialCountry výchozí země zařízení, uloží se jen účtu, který žádnou nemá
   */
  @Transactional
  public AppUser update(UUID publicUid, String locale, String country, String initialCountry) {
    if (!i18nProperties.getSupportedLocales().contains(locale)) {
      throw new ValidationException(ErrorCode.LOCALE_UNSUPPORTED, locale);
    }
    requireSupported(country);
    requireSupported(initialCountry);
    if (appUserRepository.updateLocale(publicUid, locale) == 0) {
      throw new UnauthorizedException(ErrorCode.ACCOUNT_GONE);
    }
    if (country != null) {
      appUserRepository.updateCountry(publicUid, country);
    } else if (initialCountry != null) {
      appUserRepository.initializeCountry(publicUid, initialCountry);
    }
    return appUserRepository.findByPublicUid(publicUid)
        .orElseThrow(() -> new UnauthorizedException(ErrorCode.ACCOUNT_GONE));
  }

  private void requireSupported(String country) {
    if (country != null && !countryResolver.isSupported(country)) {
      throw new ValidationException(ErrorCode.UNSUPPORTED_COUNTRY);
    }
  }
}
