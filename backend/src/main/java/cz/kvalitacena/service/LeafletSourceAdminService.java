package cz.kvalitacena.service;

import cz.kvalitacena.controller.LeafletSourceInput;
import cz.kvalitacena.controller.LeafletSourceView;
import cz.kvalitacena.db.entity.LeafletFetchKind;
import cz.kvalitacena.db.entity.LeafletSource;
import cz.kvalitacena.db.entity.RetailChain;
import cz.kvalitacena.db.repo.LeafletSourceRepository;
import cz.kvalitacena.db.repo.RetailChainRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.NotFoundException;
import cz.kvalitacena.exception.ValidationException;
import lombok.RequiredArgsConstructor;
import org.hibernate.Hibernate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.net.URI;
import java.util.List;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.regex.PatternSyntaxException;

/** Zdroje akčních letáků — jen admin (docs/letaky.md, „Zdroje letáků"). */
@Service
@RequiredArgsConstructor
public class LeafletSourceAdminService {

  static final int MAX_ALLOWED_HOSTS = 10;
  private static final Pattern HOST =
      Pattern.compile("^(?=.*[a-z])([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,63}$");


  private final LeafletSourceRepository repository;
  private final RetailChainRepository chainRepository;

  @Transactional(readOnly = true)
  public List<LeafletSourceView> list() {
    return repository.findAllOrdered().stream().map(LeafletSourceAdminService::toView).toList();
  }

  @Transactional
  public LeafletSourceView create(LeafletSourceInput input) {
    LeafletSource source = new LeafletSource();
    apply(source, input);
    return toView(repository.save(source));
  }

  @Transactional
  public LeafletSourceView update(Long id, LeafletSourceInput input) {
    LeafletSource source = repository.findById(id)
        .orElseThrow(() -> new NotFoundException(ErrorCode.LEAFLET_SOURCE_NOT_FOUND));
    apply(source, input);
    return toView(source);
  }

  @Transactional
  public boolean delete(Long id) {
    LeafletSource source = repository.findById(id)
        .orElseThrow(() -> new NotFoundException(ErrorCode.LEAFLET_SOURCE_NOT_FOUND));
    repository.delete(source);
    return true;
  }

  /** Agent zdroj zkontroluje při nejbližším běhu (vynuluje čas poslední kontroly). */
  @Transactional
  public LeafletSourceView checkNow(Long id) {
    LeafletSource source = repository.findById(id)
        .orElseThrow(() -> new NotFoundException(ErrorCode.LEAFLET_SOURCE_NOT_FOUND));
    source.setLastCheckedAt(null);
    return toView(source);
  }

  private void apply(LeafletSource source, LeafletSourceInput in) {
    String name = LeafletModerationService.trimTo(in.name(), 120);
    String url = LeafletModerationService.trimTo(in.url(), 1000);
    String pattern = LeafletModerationService.trimTo(in.linkPattern(), 500);
    if (name == null || in.chainId() == null || in.fetchKind() == null || !isHttps(url)
        || in.checkIntervalHours() < 1 || in.checkIntervalHours() > 720) {
      throw new ValidationException(ErrorCode.LEAFLET_SOURCE_INVALID);
    }
    if (in.fetchKind() == LeafletFetchKind.INDEX_PAGE) {
      if (pattern == null) throw new ValidationException(ErrorCode.LEAFLET_SOURCE_INVALID);
      try {
        Pattern.compile(pattern);
      } catch (PatternSyntaxException e) {
        throw new ValidationException(ErrorCode.LEAFLET_SOURCE_INVALID, e);
      }
    }
    RetailChain chain = chainRepository.findById(in.chainId())
        .orElseThrow(() -> new NotFoundException(ErrorCode.CHAIN_NOT_FOUND));
    source.setChain(chain);
    source.setName(name);
    source.setFetchKind(in.fetchKind());
    source.setUrl(url);
    source.setLinkPattern(in.fetchKind() == LeafletFetchKind.INDEX_PAGE ? pattern : null);
    source.setEnabled(in.enabled());
    source.setCheckIntervalHours(in.checkIntervalHours());
    source.setTermsNote(LeafletModerationService.trimTo(in.termsNote(), 1000));
    source.setAllowedHosts(allowedHosts(in.allowedHosts()));
  }

  /**
   * Hostitelé mimo doménu zdroje — jen holé doménové jméno (bez schématu, cesty a portu), nejvýš
   * {@value #MAX_ALLOWED_HOSTS}. Agent je pustí i se subdoménami, proto žádná IP ani jednoslovný
   * název (localhost).
   */
  static String allowedHosts(List<String> hosts) {
    if (hosts == null) return null;
    Set<String> clean = new LinkedHashSet<>();
    for (String host : hosts) {
      String value = host == null ? "" : host.trim().toLowerCase(Locale.ROOT);
      if (value.endsWith(".")) value = value.substring(0, value.length() - 1);
      if (value.isEmpty()) continue;
      if (value.length() > 253 || !HOST.matcher(value).matches()) {
        throw new ValidationException(ErrorCode.LEAFLET_SOURCE_INVALID);
      }
      clean.add(value);
    }
    if (clean.size() > MAX_ALLOWED_HOSTS) throw new ValidationException(ErrorCode.LEAFLET_SOURCE_INVALID);
    return clean.isEmpty() ? null : String.join(",", clean);
  }

  static List<String> allowedHostList(String stored) {
    return stored == null || stored.isBlank() ? List.of() : List.of(stored.split(","));
  }

  private static boolean isHttps(String url) {
    if (url == null) return false;
    try {
      URI uri = URI.create(url);
      return "https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null && uri.getUserInfo() == null;
    } catch (IllegalArgumentException e) {
      return false;
    }
  }

  private static LeafletSourceView toView(LeafletSource s) {
    Hibernate.initialize(s.getChain());
    return new LeafletSourceView(s.getId(), s.getChain(), s.getName(), s.getFetchKind(), s.getUrl(), s.getLinkPattern(),
        s.isEnabled(), s.getCheckIntervalHours(), s.getLastCheckedAt(), s.getLastError(), s.getTermsNote(),
        allowedHostList(s.getAllowedHosts()));
  }
}
