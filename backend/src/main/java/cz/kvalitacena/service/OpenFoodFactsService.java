package cz.kvalitacena.service;

import cz.kvalitacena.config.OpenFoodFactsProperties;
import cz.kvalitacena.db.entity.OffFetchStatus;
import cz.kvalitacena.db.entity.OffProduct;
import cz.kvalitacena.db.repo.OffProductRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientException;

import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Perzistentní OFF cache se soft-fail chováním; výpadek nikdy neblokuje ruční založení.
 *
 * <p>Sken a formuláře ({@link #lookup}) se ptají jen Open Food Facts — u snapshotu ze sesterské
 * databáze při obnově jen té jedné. Sesterské databáze (nepotravinové zboží z nálezů) prochází
 * jen agent nálezů ({@link #lookupWithSisters}): u kódu, který OFF nezná, by sken jinak čekal
 * na až tři další dotazy za sebou a výpadek kterékoli z nich by z „nenalezeno" udělal
 * „nedostupné" bez záznamu v cache.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class OpenFoodFactsService {

  private final OffProductRepository repository;
  private final OpenFoodFactsApiClient apiClient;
  private final OpenFoodFactsProperties properties;
  private final OffCategoryMapper categoryMapper;
  private final Clock clock = Clock.systemUTC();

  private final ConcurrentHashMap<String, Object> locks = new ConcurrentHashMap<>();
  private final ArrayDeque<Long> requestTimes = new ArrayDeque<>();

  public OffLookupResult lookup(String rawCode) {
    String gtin = normalize(rawCode);
    Optional<OffProduct> cached = repository.findById(gtin);
    if (cached.filter(this::isFresh).isPresent()) return fromCache(cached.orElseThrow());
    if (!properties.isEnabled()) return staleOrUnavailable(cached);

    Object lock = locks.computeIfAbsent(gtin, ignored -> new Object());
    try {
      synchronized (lock) {
        cached = repository.findById(gtin);
        if (cached.filter(this::isFresh).isPresent()) return fromCache(cached.orElseThrow());
        if (!tryAcquire()) return staleOrUnavailable(cached);
        return fetchAndStore(gtin, cached);
      }
    } finally {
      locks.remove(gtin, lock);
    }
  }

  /**
   * Jako {@link #lookup}, ale kód, který Open Food Facts nezná, se zkusí i v sesterských
   * databázích — jen pro agenta nálezů (nepotravinové zboží ze Safety Gate), ne pro sken. Každý
   * dotaz se počítá do limitu; vyčerpaný limit nebo výpadek sesterské databáze vrátí výsledek
   * z OFF („nenalezeno"), nikdy „nedostupné" — agent zboží bez snapshotu založí z údajů zdroje.
   */
  public OffLookupResult lookupWithSisters(String rawCode) {
    OffLookupResult result = lookup(rawCode);
    if (result.status() != OffLookupStatus.NOT_FOUND || !properties.isEnabled()) return result;
    String gtin = normalize(rawCode);
    String ean = gtin.replaceFirst("^0+(?!$)", "");
    Object lock = locks.computeIfAbsent(gtin, ignored -> new Object());
    try {
      synchronized (lock) {
        for (String sister : apiClient.sisterIds()) {
          if (!tryAcquire()) return result;
          try {
            Optional<OffRemoteProduct> remote = apiClient.fetchFrom(sister, ean);
            if (remote.isPresent()) {
              OffProduct snapshot = found(gtin, remote.get());
              snapshot.setSourceDb(sister);
              return fromCache(repository.save(snapshot));
            }
          } catch (RestClientException e) {
            log.info("Dotaz do {} pro GTIN {} selhal: {}", sister, gtin, e.getMessage());
          }
        }
        return result;
      }
    } finally {
      locks.remove(gtin, lock);
    }
  }

  private OffLookupResult fetchAndStore(String gtin, Optional<OffProduct> stale) {
    String ean = gtin.replaceFirst("^0+(?!$)", "");
    // Snapshot ze sesterské databáze se obnovuje z ní (jeden dotaz), jinak z Open Food Facts.
    String sourceDb = stale.filter(p -> p.getFetchStatus() == OffFetchStatus.FOUND).map(OffProduct::getSourceDb)
        .orElse(OpenFactsSources.OFF);
    try {
      OffProduct snapshot = apiClient.fetchFrom(sourceDb, ean).map(remote -> {
        OffProduct p = found(gtin, remote);
        p.setSourceDb(sourceDb);
        return p;
      }).orElseGet(() -> notFound(gtin));
      snapshot = repository.save(snapshot);
      return fromCache(snapshot);
    } catch (RestClientException e) {
      log.warn("Dotaz do Open Food Facts ({}) pro GTIN {} selhal: {}", sourceDb, gtin, e.getMessage());
      return staleOrUnavailable(stale);
    }
  }

  private OffProduct found(String gtin, OffRemoteProduct p) {
    return OffProduct.builder()
        .gtin(gtin).fetchStatus(OffFetchStatus.FOUND).lang(p.lang()).productName(p.productName())
        .names(new LinkedHashMap<>(p.names())).nameLocales(new ArrayList<>(p.nameLocales()))
        .brandName(p.brandName()).productQuantity(p.productQuantity())
        .productQuantityUnit(p.productQuantityUnit()).categoryTags(p.categoryTags())
        .mappedCategorySlug(categoryMapper.categorySlugFor(p.categoryTags()))
        .imageFrontUrl(p.imageFrontUrl()).imageFrontSmallUrl(p.imageFrontSmallUrl())
        .images(new ArrayList<>(p.images()))
        .additivesTags(p.additivesTags())
        .sourceRevision(p.revision()).sourceUpdatedAt(p.updatedAt()).fetchedAt(now()).build();
  }

  private OffProduct notFound(String gtin) {
    return OffProduct.builder().gtin(gtin).fetchStatus(OffFetchStatus.NOT_FOUND)
        .fetchedAt(now()).build();
  }

  /**
   * Vedle TTL rozhoduje i JAZYKOVÁ ÚPLNOST snapshotu: záznam stažený v době, kdy appka uměla
   * o jazyk míň, nemá název v tom novém a nedozvěděl by se ho, dokud mu nevyprší TTL (týdny).
   * Rozšíření {@code app.i18n.supported-locales} tak samo vynutí dotažení při prvním čtení —
   * zboží, na které nikdo nesáhne, dožene {@link OffSnapshotRefreshService}.
   *
   * <p>Týká se jen nalezených produktů; u NOT_FOUND není co překládat a opakovat dotaz jen
   * kvůli novému jazyku by bylo mrhání limitem.
   */
  private boolean isFresh(OffProduct product) {
    var ttl = product.getFetchStatus() == OffFetchStatus.FOUND
        ? properties.getPositiveCacheTtl() : properties.getNegativeCacheTtl();
    if (product.getFetchedAt().plus(ttl).isBefore(now())) return false;
    return product.getFetchStatus() != OffFetchStatus.FOUND || hasAllNameLocales(product);
  }

  /** Pokrývá snapshot všechny jazyky, o které dnes umíme požádat? */
  public boolean hasAllNameLocales(OffProduct product) {
    return product.getNameLocales().containsAll(apiClient.nameLocales());
  }

  private OffLookupResult fromCache(OffProduct product) {
    return product.getFetchStatus() == OffFetchStatus.FOUND
        ? OffLookupResult.found(product) : OffLookupResult.notFound(product);
  }

  private OffLookupResult staleOrUnavailable(Optional<OffProduct> stale) {
    return stale.filter(p -> p.getFetchStatus() == OffFetchStatus.FOUND)
        .map(OffLookupResult::found).orElseGet(OffLookupResult::unavailable);
  }

  private synchronized boolean tryAcquire() {
    long now = clock.millis();
    long windowStart = now - 60_000;
    while (!requestTimes.isEmpty() && requestTimes.peekFirst() <= windowStart) requestTimes.removeFirst();
    if (requestTimes.size() >= properties.getMaxRequestsPerMinute()) return false;
    requestTimes.addLast(now);
    return true;
  }

  private String normalize(String rawCode) {
    if (!GtinNormalization.isValidCode(rawCode)) {
      throw new IllegalArgumentException("Barcode must contain 8 to 14 digits");
    }
    return GtinNormalization.toGtin14(rawCode);
  }

  private OffsetDateTime now() {
    return OffsetDateTime.now(clock).withOffsetSameInstant(ZoneOffset.UTC);
  }
}
