package cz.kvalitacena.service;

import cz.kvalitacena.config.NominatimProperties;
import cz.kvalitacena.controller.OsmLookupStatus;
import com.sun.net.httpserver.HttpServer;
import cz.kvalitacena.controller.GeocodeCandidate;
import cz.kvalitacena.controller.GeocodeResult;
import cz.kvalitacena.controller.ReverseGeocodeResult;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.BiConsumer;
import java.util.function.UnaryOperator;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Výpadek/timeout Nominatimu NESMÍ shodit editaci obchodu (GeocodingService javadoc,
 * docs/soukromi.md) — {@code reverseGeocode} musí i při nedostupném serveru vrátit prázdný
 * výsledek, nikdy vyhodit výjimku.
 */
class GeocodingServiceTest {

  @Test
  void reverseGeocodeFailsSoftWhenNominatimIsUnreachable() {
    NominatimProperties properties = new NominatimProperties();
    // Nic tu neposlouchá — spojení je odmítnuto okamžitě, žádné čekání na timeout.
    properties.setBaseUrl("http://127.0.0.1:1");
    properties.setUserAgent("KvalitaACenaTest/0.1 (test@example.com)");
    properties.setTimeout(Duration.ofSeconds(1));
    properties.setCacheTtl(Duration.ofDays(1));

    GeocodingService service = new GeocodingService(properties, TestMessages.instance());

    ReverseGeocodeResult result = service.reverseGeocode(50.08, 14.42);

    // Výpadek se NESMÍ tvářit jako "tady žádná adresa není" — klient by jinak klepnutím do
    // mapy smazal vyplněnou adresu prázdnem.
    assertThat(result.status()).isEqualTo(OsmLookupStatus.UNAVAILABLE);
    assertThat(result.street()).isNull();
    assertThat(result.city()).isNull();
    assertThat(result.postalCode()).isNull();
    assertThat(result.osmRef()).isNull();
    // Atribuce se ukazuje i u prázdného výsledku — UI ji musí umět zobrazit vždy stejně
    // (docs/lokalizace.md — text jde přes Messages/messages/attribution*.properties).
    assertThat(result.attribution()).isEqualTo(TestMessages.instance().get("attribution.osm"));
  }

  @Test
  void addressLookupTellsOutageFromEmptyResult() {
    NominatimProperties properties = new NominatimProperties();
    properties.setBaseUrl("http://127.0.0.1:1");
    properties.setUserAgent("KvalitaACenaTest/0.1 (test@example.com)");
    properties.setTimeout(Duration.ofSeconds(1));
    properties.setCacheTtl(Duration.ofDays(1));
    GeocodingService service = new GeocodingService(properties, TestMessages.instance());

    // Výpadek je prázdný Optional (UNAVAILABLE pro osmStoresAtAddress), ne „adresa neexistuje",
    // a necachuje se jako prázdný výsledek.
    assertThat(service.lookup("Hlavní 1", "Praha", null, "CZ", List.of())).isEmpty();
    // Během pauzy po výpadku se Nominatim nevolá vůbec — odpověď je okamžitá, ne další čekání
    // na throttle a timeout.
    long start = System.nanoTime();
    assertThat(service.lookup("Jiná 2", "Brno", null, "CZ", List.of())).isEmpty();
    assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofMillis(200));
    // geocodeAddress se chová jako dřív: výpadek je prázdný seznam, nikdy výjimka.
    assertThat(service.geocode("Hlavní 1", "Praha", null, "CZ", List.of()).status())
        .isEqualTo(OsmLookupStatus.UNAVAILABLE);
    assertThat(service.geocode("Hlavní 1", "Praha", null, "CZ", List.of()).candidates()).isEmpty();
  }

  private static final String BRATISLAVA = """
      [{"lat":"48.14","lon":"17.10","display_name":"Obchodná 5","osm_type":"way","osm_id":1,
        "address":{"country_code":"sk"}}]""";

  /** Nominatim, který odpoví podle dotazu ({@code null} = HTTP 500); dotazy si zapisuje. */
  private void withNominatim(UnaryOperator<String> answer, BiConsumer<GeocodingService, List<String>> test)
      throws IOException {
    List<String> queries = new CopyOnWriteArrayList<>();
    HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
    server.createContext("/search", exchange -> {
      String query = exchange.getRequestURI().getQuery();
      queries.add(query);
      String json = answer.apply(query);
      byte[] body = (json == null ? "" : json).getBytes(StandardCharsets.UTF_8);
      exchange.getResponseHeaders().add("Content-Type", "application/json");
      exchange.sendResponseHeaders(json == null ? 500 : 200, body.length == 0 ? -1 : body.length);
      exchange.getResponseBody().write(body);
      exchange.close();
    });
    server.start();
    try {
      NominatimProperties properties = new NominatimProperties();
      properties.setBaseUrl("http://127.0.0.1:" + server.getAddress().getPort());
      properties.setUserAgent("KvalitaACenaTest/0.1 (test@example.com)");
      properties.setTimeout(Duration.ofSeconds(2));
      properties.setCacheTtl(Duration.ofDays(1));
      test.accept(new GeocodingService(properties, TestMessages.instance()), queries);
    } finally {
      server.stop(0);
    }
  }

  @Test
  void guessedCountryIsRetriedInAllSupportedCountries() throws IOException {
    withNominatim(query -> query.contains("countrycodes=cz,sk") ? BRATISLAVA : "[]", (service, queries) -> {
      GeocodeResult result = service.geocode("Obchodná 5", "Bratislava", null, "CZ", List.of("CZ", "SK"));

      assertThat(result.status()).isEqualTo(OsmLookupStatus.OK);
      assertThat(result.candidates()).singleElement().extracting(GeocodeCandidate::country).isEqualTo("SK");
      assertThat(queries).hasSize(2);
      assertThat(queries.getFirst()).contains("country=CZ").doesNotContain("countrycodes");
      assertThat(queries.getLast()).doesNotContain("country=");
      // Podruhé z cache.
      service.geocode("Obchodná 5", "Bratislava", null, "CZ", List.of("CZ", "SK"));
      assertThat(queries).hasSize(2);
    });
  }

  @Test
  void knownCountryIsNeverLeft() throws IOException {
    withNominatim(query -> "[]", (service, queries) -> {
      GeocodeResult result = service.geocode("Obchodná 5", "Bratislava", null, "CZ", List.of());

      assertThat(result.status()).isEqualTo(OsmLookupStatus.OK);
      assertThat(result.candidates()).isEmpty();
      assertThat(result.areas()).isEmpty();
      // Druhý dotaz hledá obec, taky jen v doložené zemi.
      assertThat(queries).hasSize(2);
      assertThat(queries).allMatch(query -> query.contains("country=CZ") && !query.contains("countrycodes"));
    });
  }

  private static final String SMOLNIK_CZ = """
      {"lat":"50.38","lon":"15.65","display_name":"Smolník, Hořice","osm_type":"node","osm_id":2,
       "address":{"country_code":"cz","postcode":"507 71"}}""";
  private static final String SMOLNIK_SK = """
      {"lat":"48.73","lon":"20.74","display_name":"Smolník, okres Gelnica","osm_type":"relation","osm_id":3,
       "address":{"country_code":"sk","postcode":"055 66"}}""";

  /** Dům nezná, obec ano: v Česku jen českou, ve víc zemích obě. */
  private static String smolnik(String query) {
    if (query.contains("street=")) return "[]";
    return query.contains("countrycodes") ? "[" + SMOLNIK_CZ + "," + SMOLNIK_SK + "]" : "[" + SMOLNIK_CZ + "]";
  }

  @Test
  void unknownHouseFallsBackToTheMunicipalityWithMatchingPostalCode() throws IOException {
    withNominatim(GeocodingServiceTest::smolnik, (service, queries) -> {
      GeocodeResult result = service.geocode("Smolník 210", "Smolník", "05566", "CZ", List.of("CZ", "SK"));

      assertThat(result.status()).isEqualTo(OsmLookupStatus.OK);
      assertThat(result.candidates()).isEmpty();
      assertThat(result.areas()).singleElement().extracting(GeocodeCandidate::country).isEqualTo("SK");
      assertThat(queries).hasSize(3);
      // Podruhé z cache.
      service.geocode("Smolník 210", "Smolník", "05566", "CZ", List.of("CZ", "SK"));
      assertThat(queries).hasSize(3);
    });
  }

  @Test
  void foreignMatchWithDifferentPostalRegionIsIgnored() throws IOException {
    // Skutečná odpověď Nominatimu na Smolník 210, 05566 při hledání ve všech zemích.
    String slovenia = """
        [{"lat":"46.0","lon":"14.2","display_name":"Smolnik, Božna","osm_type":"way","osm_id":4,
          "address":{"country_code":"si","postcode":"1355"}}]""";
    withNominatim(query -> query.contains("street=") && query.contains("countrycodes") ? slovenia : smolnik(query),
        (service, queries) -> {
          GeocodeResult result = service.geocode("Smolník 210", "Smolník", "05566", "CZ", List.of("CZ", "SK", "SI"));
          assertThat(result.candidates()).isEmpty();
          assertThat(result.areas()).singleElement().extracting(GeocodeCandidate::country).isEqualTo("SK");
        });
  }

  @Test
  void foreignMunicipalityWithDifferentPostalRegionIsNotOffered() throws IOException {
    String slovenia = """
        [{"lat":"46.0","lon":"14.2","display_name":"Smolnik","osm_type":"node","osm_id":5,
          "address":{"country_code":"si","postcode":"1355"}}]""";
    withNominatim(query -> query.contains("street=") ? "[]" : slovenia, (service, queries) -> {
      GeocodeResult result = service.geocode("Smolník 210", "Smolník", "05566", "CZ", List.of("CZ", "SK", "SI"));
      assertThat(result.status()).isEqualTo(OsmLookupStatus.OK);
      assertThat(result.areas()).isEmpty();
    });
  }

  @Test
  void cachedMunicipalityIsNotReturnedForStreetNamedArea() throws IOException {
    withNominatim(GeocodingServiceTest::smolnik, (service, queries) -> {
      assertThat(service.geocode("Smolník 210", "Smolník", "05566", "SK", List.of()).areas()).isNotEmpty();
      assertThat(service.lookup("Area", "Smolník", "05566", "SK", List.of())).hasValue(List.of());
    });
  }

  @Test
  void foreignMatchInTheSamePostalRegionIsKept() throws IOException {
    String nearby = """
        [{"lat":"48.14","lon":"17.10","display_name":"Obchodná 5","osm_type":"way","osm_id":1,
          "address":{"country_code":"sk","postcode":"811 06"}}]""";
    withNominatim(query -> query.contains("countrycodes") ? nearby : "[]", (service, queries) ->
        assertThat(service.geocode("Obchodná 5", "Bratislava", "81101", "CZ", List.of("CZ", "SK")).candidates())
            .hasSize(1));
  }

  @Test
  void withoutPostalCodeAllMunicipalitiesAreOffered() throws IOException {
    withNominatim(GeocodingServiceTest::smolnik, (service, queries) ->
        assertThat(service.geocode("Smolník 210", "Smolník", null, "CZ", List.of("CZ", "SK")).areas()).hasSize(2));
  }

  @Test
  void municipalityIsNotSearchedWhenAddressIsFoundOrHasNoStreet() throws IOException {
    withNominatim(query -> query.contains("street=") ? BRATISLAVA : "[]", (service, queries) -> {
      assertThat(service.geocode("Obchodná 5", "Bratislava", null, "SK", List.of()).areas()).isEmpty();
      assertThat(service.geocode(null, "Neexistuje", null, "SK", List.of()).areas()).isEmpty();
      assertThat(queries).hasSize(2);
    });
  }

  @Test
  void outageDuringMunicipalityLookupIsReportedAndNotCached() throws IOException {
    withNominatim(query -> query.contains("street=") ? "[]" : null, (service, queries) -> {
      GeocodeResult result = service.geocode("Smolník 210", "Smolník", "05566", "SK", List.of());

      assertThat(result.status()).isEqualTo(OsmLookupStatus.UNAVAILABLE);
      assertThat(result.areas()).isEmpty();
      assertThat(service.geocode("Smolník 210", "Smolník", "05566", "SK", List.of()).status())
          .isEqualTo(OsmLookupStatus.UNAVAILABLE);
    });
  }

  @Test
  void lookupNeverReturnsTheMunicipality() throws IOException {
    withNominatim(GeocodingServiceTest::smolnik, (service, queries) ->
        assertThat(service.lookup("Smolník 210", "Smolník", "05566", "SK", List.of())).hasValue(List.of()));
  }

  @Test
  void streetWordIsDroppedOnlyInTheRetryAndCountryStays() throws IOException {
    withNominatim(query -> query.contains("street=Obchodná 5") ? BRATISLAVA : "[]", (service, queries) -> {
      assertThat(service.geocode("Obchodná ulica 5", "Bratislava", null, "SK", List.of()).candidates()).hasSize(1);
      assertThat(queries).hasSize(2);
      assertThat(queries).allMatch(query -> query.contains("country=SK"));
    });
  }

  @Test
  void outageDuringRetryIsNotCachedAsUnknownAddress() throws IOException {
    withNominatim(query -> query.contains("countrycodes") ? null : "[]", (service, queries) ->
        assertThat(service.geocode("Obchodná 5", "Bratislava", null, "CZ", List.of("SK")).status())
            .isEqualTo(OsmLookupStatus.UNAVAILABLE));
  }

  @Test
  void streetWordIsRecognizedOnlyAsASeparateWord() {
    assertThat(GeocodingService.withoutStreetWord("Obchodná ul. 5")).isEqualTo("Obchodná 5");
    assertThat(GeocodingService.withoutStreetWord("Ulice 5. května 3")).isEqualTo("5. května 3");
    assertThat(GeocodingService.withoutStreetWord("Uličná 5")).isEqualTo("Uličná 5");
    assertThat(GeocodingService.withoutStreetWord("Ulica 5")).isEqualTo("Ulica 5");
    assertThat(GeocodingService.withoutStreetWord(null)).isNull();
  }
}
