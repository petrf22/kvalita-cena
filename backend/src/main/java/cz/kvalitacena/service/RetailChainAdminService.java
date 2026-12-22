package cz.kvalitacena.service;

import cz.kvalitacena.controller.RetailChainInput;
import cz.kvalitacena.controller.RetailChainPage;
import cz.kvalitacena.db.entity.ChainStatus;
import cz.kvalitacena.db.entity.RetailChain;
import cz.kvalitacena.db.repo.RetailChainRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.NotFoundException;
import cz.kvalitacena.exception.ValidationException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.text.Normalizer;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Správa řetězců — jen admin (docs/retezce.md). Upravená pole se zamknou, aby je další import
 * nepřepsal. Mazání záměrně chybí: na řetězec se váží obchody, ceny i letáky, stačí ho skrýt.
 */
@Service
@RequiredArgsConstructor
public class RetailChainAdminService {

  private static final int MAX_FIRST = 100;

  private final RetailChainRepository repository;
  private final CountryResolver countryResolver;

  @Transactional(readOnly = true)
  public RetailChainPage list(String query, String country, ChainStatus status, Boolean hidden, Integer first,
      Integer offset) {
    String text = trim(query);
    String statusName = status == null ? null : status.name();
    int limit = Math.clamp(first == null ? 20 : first, 1, MAX_FIRST);
    int from = Math.max(0, offset == null ? 0 : offset);
    return new RetailChainPage(repository.adminSearch(text, trim(country), statusName, hidden, limit, from),
        Math.toIntExact(repository.adminCount(text, trim(country), statusName, hidden)));
  }

  @Transactional
  public RetailChain create(String country, RetailChainInput input) {
    if (!countryResolver.isSupported(country)) throw new ValidationException(ErrorCode.UNSUPPORTED_COUNTRY);
    RetailChain chain = toChain(input);
    repository.lockForWrite();
    requireFreeName(country, chain.getName(), -1);
    chain.setCountry(country);
    chain.setSlug(uniqueSlug(country, chain.getName()));
    // Kdyby stejný řetězec později přibyl do souboru importu, ruční zápis má přednost.
    chain.setLockedFields(RetailChainFields.ALL.stream().map(RetailChainFields.Field::name).toList());
    return repository.save(chain);
  }

  /**
   * {@code version} je z načteného formuláře. Posílá se celý řetězec, takže bez kontroly by druhý
   * správce vrátil změny prvního a ještě je zamkl před importem.
   */
  @Transactional
  public RetailChain update(Long id, int version, RetailChainInput input) {
    RetailChain source = toChain(input);
    repository.lockForWrite();
    RetailChain chain = require(id);
    if (chain.getVersion() != version) throw new ValidationException(ErrorCode.CHAIN_CHANGED);
    if (!source.getName().equals(chain.getName())) requireFreeName(chain.getCountry(), source.getName(), id);
    Set<String> locked = new LinkedHashSet<>(chain.getLockedFields());
    for (RetailChainFields.Field<?> field : RetailChainFields.ALL) {
      if (field.copy(source, chain)) locked.add(field.name());
    }
    chain.setLockedFields(List.copyOf(locked));
    return repository.saveAndFlush(chain);
  }

  @Transactional
  public RetailChain setHidden(Long id, boolean hidden) {
    repository.lockForWrite();
    RetailChain chain = require(id);
    chain.setHidden(hidden);
    return repository.saveAndFlush(chain);
  }

  private RetailChain require(Long id) {
    return repository.findById(id).orElseThrow(() -> new NotFoundException(ErrorCode.CHAIN_NOT_FOUND));
  }

  private void requireFreeName(String country, String name, long exceptId) {
    if (repository.nameTaken(country, name, exceptId)) throw new ValidationException(ErrorCode.CHAIN_DUPLICATE);
  }

  private static RetailChain toChain(RetailChainInput in) {
    RetailChain chain = RetailChain.builder()
        .name(in.name())
        .category(in.category())
        .owner(in.owner())
        .status(in.status())
        .storeCount(in.storeCount())
        .storeCountQualifier(in.storeCountQualifier())
        .storeCountAsOf(in.storeCountAsOf())
        // Prázdný řádek ve formuláři není chyba.
        .aliases(in.aliases() == null ? List.of() : in.aliases().stream().filter(a -> trim(a) != null).toList())
        .note(in.note())
        .verified(Boolean.TRUE.equals(in.verified()))
        .sourceUrl(in.sourceUrl())
        .build();
    RetailChainFields.setFormat(chain, in.format());
    RetailChainFields.normalize(chain);
    if (!RetailChainFields.isValid(chain)) throw new ValidationException(ErrorCode.CHAIN_INVALID);
    return chain;
  }

  private String uniqueSlug(String country, String name) {
    String ascii = Normalizer.normalize(name.toLowerCase(Locale.ROOT).replace('ł', 'l'), Normalizer.Form.NFD)
        .replaceAll("\\p{M}", "").replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
    String base = ascii.isEmpty() ? "retezec" : ascii;
    String slug = base;
    for (int i = 2; repository.existsByCountryAndSlug(country, slug); i++) slug = base + "-" + i;
    return slug;
  }

  private static String trim(String value) {
    return value == null || value.isBlank() ? null : value.trim();
  }
}
