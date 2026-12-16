package cz.kvalitacena.service;

import cz.kvalitacena.config.OpenFoodFactsProperties;
import cz.kvalitacena.db.entity.OffFetchStatus;
import cz.kvalitacena.db.entity.OffProduct;
import cz.kvalitacena.db.repo.OffProductRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.client.RestClientException;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class OpenFoodFactsServiceTest {

  private static final String RAW_EAN = "8594001234578";
  private static final String GTIN = "08594001234578";

  @Mock OffProductRepository repository;
  @Mock OpenFoodFactsApiClient apiClient;

  private OpenFoodFactsProperties properties() {
    OpenFoodFactsProperties result = new OpenFoodFactsProperties();
    result.setEnabled(true);
    result.setPositiveCacheTtl(Duration.ofDays(7));
    result.setNegativeCacheTtl(Duration.ofDays(1));
    result.setMaxRequestsPerMinute(15);
    return result;
  }

  @Test
  void freshSnapshotAvoidsApiCall() {
    OffProduct cached = OffProduct.builder().gtin(GTIN).fetchStatus(OffFetchStatus.FOUND)
        .productName("Máslo").fetchedAt(OffsetDateTime.now()).build();
    when(repository.findById(GTIN)).thenReturn(Optional.of(cached));

    OffLookupResult result = service(properties()).lookup(RAW_EAN);

    assertThat(result.status()).isEqualTo(OffLookupStatus.FOUND);
    assertThat(result.product()).isSameAs(cached);
    verify(apiClient, never()).fetchFrom(any(), any());
  }

  @Test
  void remoteProductIsNormalizedAndStored() {
    when(repository.findById(GTIN)).thenReturn(Optional.empty());
    when(apiClient.fetchFrom("off", RAW_EAN)).thenReturn(Optional.of(new OffRemoteProduct(
        "cs", "Máslo", Map.of("cs", "Máslo", "de", "Butter"), List.of("cs", "de"), "Mlékárna",
        new BigDecimal("250"), "G", List.of("en:butters"),
        "https://images.openfoodfacts.org/front.jpg", null, List.of(), List.of("en:e330"), 12L,
        OffsetDateTime.now())));
    when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

    OffLookupResult result = service(properties()).lookup(RAW_EAN);

    assertThat(result.status()).isEqualTo(OffLookupStatus.FOUND);
    assertThat(result.product().getGtin()).isEqualTo(GTIN);
    assertThat(result.product().getProductQuantity()).isEqualByComparingTo("250");
    assertThat(result.product().getCategoryTags()).containsExactly("en:butters");
    assertThat(result.product().getAdditivesTags()).containsExactly("en:e330");
    verify(apiClient).fetchFrom("off", RAW_EAN);
  }

  /** Sken se sesterských databází neptá — kód, který OFF nezná, je hned „nenalezeno". */
  @Test
  void scanDoesNotQuerySisterDatabases() {
    when(repository.findById(GTIN)).thenReturn(Optional.empty());
    when(apiClient.fetchFrom("off", RAW_EAN)).thenReturn(Optional.empty());
    when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

    OffLookupResult result = service(properties()).lookup(RAW_EAN);

    assertThat(result.status()).isEqualTo(OffLookupStatus.NOT_FOUND);
    verify(apiClient, never()).fetchFrom(eq("obf"), any());
  }

  @Test
  void agentLooksUpUnknownCodeInSisterDatabase() {
    when(repository.findById(GTIN)).thenReturn(Optional.empty());
    when(apiClient.fetchFrom("off", RAW_EAN)).thenReturn(Optional.empty());
    when(apiClient.sisterIds()).thenReturn(List.of("obf", "opf"));
    when(apiClient.fetchFrom("obf", RAW_EAN)).thenReturn(Optional.of(
        new OffRemoteProduct("de", "Duschgel", Map.of("de", "Duschgel"), List.of("de"), "Marke", null, null,
            List.of(), null, null, List.of(), List.of(), 3L, OffsetDateTime.now())));
    when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

    OffLookupResult result = service(properties()).lookupWithSisters(RAW_EAN);

    assertThat(result.status()).isEqualTo(OffLookupStatus.FOUND);
    assertThat(result.product().getSourceDb()).isEqualTo("obf");
    assertThat(result.product().getBrandName()).isEqualTo("Marke");
    verify(apiClient, never()).fetchFrom(eq("opf"), any());
  }

  /** Výpadek sesterské databáze nezmění „nenalezeno" z OFF na „nedostupné". */
  @Test
  void sisterOutageKeepsNotFound() {
    when(repository.findById(GTIN)).thenReturn(Optional.empty());
    when(apiClient.fetchFrom("off", RAW_EAN)).thenReturn(Optional.empty());
    when(apiClient.sisterIds()).thenReturn(List.of("obf"));
    when(apiClient.fetchFrom("obf", RAW_EAN)).thenThrow(new RestClientException("offline"));
    when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

    OffLookupResult result = service(properties()).lookupWithSisters(RAW_EAN);

    assertThat(result.status()).isEqualTo(OffLookupStatus.NOT_FOUND);
    assertThat(result.product().getFetchStatus()).isEqualTo(OffFetchStatus.NOT_FOUND);
  }

  /** Snapshot ze sesterské databáze se obnovuje z ní, jedním dotazem. */
  @Test
  void staleSisterSnapshotIsRefreshedFromItsDatabase() {
    OffProduct stale = OffProduct.builder().gtin(GTIN).fetchStatus(OffFetchStatus.FOUND).sourceDb("obf")
        .productName("Duschgel").fetchedAt(OffsetDateTime.now().minusDays(8)).build();
    when(repository.findById(GTIN)).thenReturn(Optional.of(stale));
    when(apiClient.fetchFrom("obf", RAW_EAN)).thenReturn(Optional.of(
        new OffRemoteProduct("de", "Duschgel", Map.of("de", "Duschgel"), List.of("de"), null, null, null,
            List.of(), null, null, List.of(), List.of(), 4L, OffsetDateTime.now())));
    when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

    OffLookupResult result = service(properties()).lookup(RAW_EAN);

    assertThat(result.status()).isEqualTo(OffLookupStatus.FOUND);
    assertThat(result.product().getSourceDb()).isEqualTo("obf");
    verify(apiClient, never()).fetchFrom(eq("off"), any());
  }

  @Test
  void notFoundIsPersistedAsNegativeCache() {
    when(repository.findById(GTIN)).thenReturn(Optional.empty());
    when(apiClient.fetchFrom("off", RAW_EAN)).thenReturn(Optional.empty());
    when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

    OffLookupResult result = service(properties()).lookup(RAW_EAN);

    assertThat(result.status()).isEqualTo(OffLookupStatus.NOT_FOUND);
    assertThat(result.product().getFetchStatus()).isEqualTo(OffFetchStatus.NOT_FOUND);
  }

  @Test
  void outageReturnsStaleFoundSnapshot() {
    OffProduct stale = OffProduct.builder().gtin(GTIN).fetchStatus(OffFetchStatus.FOUND)
        .productName("Máslo").fetchedAt(OffsetDateTime.now().minusDays(8)).build();
    when(repository.findById(GTIN)).thenReturn(Optional.of(stale));
    when(apiClient.fetchFrom("off", RAW_EAN)).thenThrow(new RestClientException("offline"));

    OffLookupResult result = service(properties()).lookup(RAW_EAN);

    assertThat(result.status()).isEqualTo(OffLookupStatus.FOUND);
    assertThat(result.product()).isSameAs(stale);
  }

  @Test
  void disabledIntegrationFailsSoftWithoutSnapshot() {
    OpenFoodFactsProperties properties = properties();
    properties.setEnabled(false);
    when(repository.findById(GTIN)).thenReturn(Optional.empty());

    OffLookupResult result = service(properties).lookup(RAW_EAN);

    assertThat(result.status()).isEqualTo(OffLookupStatus.UNAVAILABLE);
    verify(apiClient, never()).fetchFrom(any(), any());
  }

  private OpenFoodFactsService service(OpenFoodFactsProperties properties) {
    return new OpenFoodFactsService(repository, apiClient, properties, new OffCategoryMapper());
  }

  /**
   * Rozšíření appky o jazyk musí dorazit i ke zboží, které je v katalogu dávno — snapshot
   * stažený s menší sadou jazyků se proto považuje za nečerstvý bez ohledu na TTL
   * (docs/lokalizace.md, "Rozšíření o jazyk").
   */
  @Test
  void snapshotMissingANewlyAddedLanguageIsRefetchedEvenWithinTtl() {
    OffProduct cached = OffProduct.builder().gtin(GTIN).fetchStatus(OffFetchStatus.FOUND)
        .productName("Máslo").names(new java.util.LinkedHashMap<>(Map.of("cs", "Máslo")))
        .nameLocales(new java.util.ArrayList<>(List.of("cs", "sk")))
        .fetchedAt(OffsetDateTime.now()).build();
    when(repository.findById(GTIN)).thenReturn(Optional.of(cached));
    when(apiClient.nameLocales()).thenReturn(List.of("cs", "de", "sk"));
    when(apiClient.fetchFrom("off", RAW_EAN)).thenReturn(Optional.of(new OffRemoteProduct(
        "cs", "Máslo", Map.of("cs", "Máslo", "de", "Butter"), List.of("cs", "de", "sk"), null,
        null, null, List.of(), null, null, List.of(), List.of(), 1L, OffsetDateTime.now())));
    when(repository.save(any())).thenAnswer(inv -> inv.getArgument(0));

    OffLookupResult result = service(properties()).lookup(RAW_EAN);

    verify(apiClient).fetchFrom("off", RAW_EAN);
    assertThat(result.product().getNames()).containsEntry("de", "Butter");
    assertThat(result.product().getNameLocales()).containsExactly("cs", "de", "sk");
  }

  /** Zboží, které OFF nezná, se kvůli novému jazyku dotazovat znovu nemá — není co překládat. */
  @Test
  void notFoundSnapshotIsNotRefetchedJustBecauseOfANewLanguage() {
    OffProduct cached = OffProduct.builder().gtin(GTIN).fetchStatus(OffFetchStatus.NOT_FOUND)
        .fetchedAt(OffsetDateTime.now()).build();
    when(repository.findById(GTIN)).thenReturn(Optional.of(cached));

    OffLookupResult result = service(properties()).lookup(RAW_EAN);

    assertThat(result.status()).isEqualTo(OffLookupStatus.NOT_FOUND);
    verify(apiClient, never()).fetchFrom(any(), any());
  }
}
