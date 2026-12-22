package cz.kvalitacena.service;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.PropertyNamingStrategies;
import com.fasterxml.jackson.databind.json.JsonMapper;
import cz.kvalitacena.db.entity.ChainCategory;
import cz.kvalitacena.db.entity.ChainFormat;
import cz.kvalitacena.db.entity.ChainStatus;
import cz.kvalitacena.db.entity.RetailChain;
import cz.kvalitacena.db.entity.StoreCountQualifier;
import cz.kvalitacena.db.repo.RetailChainRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Opakovatelný import číselníku řetězců (docs/retezce.md). Páruje podle {@code external_id}, pak
 * podle země a slugu u řádku, který {@code external_id} ještě nemá — nikdy jen podle názvu
 * (Žabka a Żabka jsou různé firmy). Pole upravená správcem přeskočí, na {@code hidden} a
 * {@code slug} nesahá a řetězce, které v souboru chybí, nemaže. Vadný soubor nezapíše nic.
 */
@Service
@RequiredArgsConstructor
public class RetailChainImportService {

  private static final int MAX_ALIAS = 120;

  private static final ObjectMapper MAPPER = JsonMapper.builder()
      .propertyNamingStrategy(PropertyNamingStrategies.SNAKE_CASE)
      .disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
      .build();

  public record ChainFile(String version, int count, List<ChainRow> chains) {
  }

  public record ChainRow(String id, String name, String brandKey, String country, String category, String format,
      String owner, String status, Integer storeCount, String storeCountQualifier, String storeCountAsOf,
      List<String> aliases, String note, boolean verified, String sourceUrl) {
  }

  public record ImportResult(String version, int created, int updated, int unchanged) {
  }

  private final RetailChainRepository repository;
  private final CountryResolver countryResolver;

  @Transactional
  public ImportResult importFrom(InputStream json) throws IOException {
    ChainFile file = MAPPER.readValue(json, ChainFile.class);
    validate(file);
    repository.lockForWrite();

    Map<String, RetailChain> byExternalId = new HashMap<>();
    Map<String, RetailChain> unlinkedBySlug = new HashMap<>();
    for (RetailChain chain : repository.findAll()) {
      if (chain.getExternalId() != null) byExternalId.put(chain.getExternalId(), chain);
      else unlinkedBySlug.put(chain.getCountry() + "/" + chain.getSlug(), chain);
    }

    int created = 0;
    int updated = 0;
    for (ChainRow row : file.chains()) {
      RetailChain source = toChain(row);
      RetailChain target = byExternalId.get(row.id());
      if (target == null) target = unlinkedBySlug.get(source.getCountry() + "/" + source.getSlug());
      if (target == null) {
        repository.save(source);
        created++;
      } else if (update(source, target)) {
        updated++;
      }
    }
    repository.flush();

    Set<String> ids = new HashSet<>();
    file.chains().forEach(row -> ids.add(row.id()));
    long stored = repository.countByExternalIdIn(ids);
    if (stored != file.count()) {
      throw new IllegalStateException("Retail chain import: expected " + file.count() + " rows, stored " + stored);
    }
    return new ImportResult(file.version(), created, updated, file.count() - created - updated);
  }

  private static boolean update(RetailChain source, RetailChain target) {
    boolean changed = false;
    if (target.getExternalId() == null) {
      target.setExternalId(source.getExternalId());
      changed = true;
    }
    if (!source.getBrandKey().equals(target.getBrandKey())) {
      target.setBrandKey(source.getBrandKey());
      changed = true;
    }
    for (RetailChainFields.Field<?> field : RetailChainFields.ALL) {
      if (!target.getLockedFields().contains(field.name())) changed |= field.copy(source, target);
    }
    return changed;
  }

  private void validate(ChainFile file) {
    if (file.chains() == null || file.chains().size() != file.count()) {
      throw new IllegalArgumentException("Retail chain import: count does not match the number of chains");
    }
    Set<String> ids = new HashSet<>();
    for (ChainRow row : file.chains()) {
      if (blank(row.id()) || blank(row.name()) || blank(row.brandKey()) || blank(row.country())
          || blank(row.category()) || blank(row.status())) {
        throw new IllegalArgumentException("Retail chain import: incomplete row " + row.id());
      }
      if (row.aliases() != null && row.aliases().stream().anyMatch(a -> blank(a) || a.length() > MAX_ALIAS)) {
        throw new IllegalArgumentException("Retail chain import: invalid alias of " + row.id());
      }
      if (!ids.add(row.id())) {
        throw new IllegalArgumentException("Retail chain import: duplicate id " + row.id());
      }
      if (!countryResolver.isSupported(row.country())
          || !row.id().startsWith(row.country().toLowerCase(Locale.ROOT) + "-")) {
        throw new IllegalArgumentException("Retail chain import: invalid country of " + row.id());
      }
    }
  }

  /** Neznámá hodnota výčtu skončí výjimkou z {@code valueOf} — import pak nezapíše nic. */
  private static RetailChain toChain(ChainRow row) {
    RetailChain chain = RetailChain.builder()
        .externalId(row.id())
        .slug(row.id().substring(row.country().length() + 1))
        .name(row.name().trim())
        .brandKey(row.brandKey())
        .country(row.country())
        .category(parse(ChainCategory.class, row.category()))
        .owner(row.owner())
        .status(parse(ChainStatus.class, row.status()))
        .storeCount(row.storeCount())
        .storeCountQualifier(parse(StoreCountQualifier.class, row.storeCountQualifier()))
        .storeCountAsOf(row.storeCountAsOf())
        .aliases(row.aliases() == null ? List.of() : row.aliases())
        .note(row.note())
        .verified(row.verified())
        .sourceUrl(row.sourceUrl())
        .build();
    RetailChainFields.setFormat(chain, parse(ChainFormat.class, row.format()));
    return chain;
  }

  private static <E extends Enum<E>> E parse(Class<E> type, String value) {
    return value == null ? null : Enum.valueOf(type, value.toUpperCase(Locale.ROOT));
  }

  private static boolean blank(String value) {
    return value == null || value.isBlank();
  }
}
