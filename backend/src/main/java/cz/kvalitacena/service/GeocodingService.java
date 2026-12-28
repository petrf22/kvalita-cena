package cz.kvalitacena.service;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import cz.kvalitacena.config.NominatimProperties;
import cz.kvalitacena.controller.GeocodeCandidate;
import cz.kvalitacena.controller.GeocodeResult;
import cz.kvalitacena.controller.OsmLookupStatus;
import cz.kvalitacena.controller.ReverseGeocodeResult;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Supplier;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Geokódování adresy přes OpenStreetMap Nominatim — VÝHRADNĚ tady na serveru (docs/soukromi.md:
 * dotaz z mobilu/prohlížeče by prozradil Nominatimu přímo IP uživatele). Žádný import POI, jen
 * "adresa → souřadnice". Výsledek se necachuje do core.* ani osm.* — do
 * core.store se dostane jen lat/lon a osm_ref VYBRANÉHO kandidáta, teprve když ho uživatel
 * potvrdí ve StoreService.create().
 *
 * <p>Usage policy Nominatimu (https://operations.osmfoundation.org/policies/nominatim/)
 * vyžaduje identifikovatelný User-Agent a nejvýš 1 dotaz/s — {@link #throttle()} to vynucuje
 * v celé appce najednou (jednoduchý sdílený čítač, ne fronta — pro objem MVP dost).
 *
 * <p>Výpadek/timeout NESMÍ shodit založení obchodu — každá chyba vede na prázdný seznam
 * kandidátů, nikdy na vyhozenou výjimku.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class GeocodingService {

  /** Samostatné slovo „ulica"/„ulice"/„ul." — OSM ho v názvu ulice nemá a Nominatim pak nic nenajde. */
  private static final Pattern STREET_WORD = Pattern.compile(
      "(?<![\\p{L}\\d])(?:ulica|ulice|ul)(?![\\p{L}\\d])\\.?", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

  private final NominatimProperties nominatimProperties;
  private final Messages messages;

  // Líné vytvoření napřímo v konstruktoru by narazilo na pořadí Spring bean lifecycle —
  // @ConfigurationProperties se na @Component beanu binduje ve stejné fázi jako @PostConstruct
  // a pořadí mezi nimi není zaručené, takže by getTimeout()/getBaseUrl() v @PostConstruct mohly
  // vidět ještě nenabindované (null) hodnoty. Řešení: postavit RestClient/cache až při PRVNÍM
  // skutečném použití, kdy je bean prokazatelně plně inicializovaný.
  private volatile RestClient restClient;
  private volatile Cache<String, List<GeocodeCandidate>> cache;
  private volatile Cache<String, ReverseGeocodeResult> reverseCache;

  private final AtomicLong lastRequestAtMs = new AtomicLong(0);

  /**
   * Jak dlouho se po výpadku Nominatim vůbec nevolá. Výpadek se necachuje (jinak by přežil celé
   * TTL jako „adresa neexistuje"), takže bez téhle pauzy by každý dotaz během výpadku čekal ve
   * frontě sdíleného throttlu a pak ještě na timeout — u osmStoresAtAddress navíc před Overpassem.
   */
  static final long OUTAGE_BACKOFF_MS = 30_000;
  private final AtomicLong unavailableUntilMs = new AtomicLong(0);

  private synchronized RestClient restClient() {
    if (restClient == null) {
      HttpClient httpClient = HttpClient.newBuilder()
          .connectTimeout(nominatimProperties.getTimeout())
          .build();
      var requestFactory = new org.springframework.http.client.JdkClientHttpRequestFactory(httpClient);
      requestFactory.setReadTimeout(nominatimProperties.getTimeout());
      restClient = RestClient.builder()
          .baseUrl(nominatimProperties.getBaseUrl())
          .requestFactory(requestFactory)
          .defaultHeader("User-Agent", nominatimProperties.getUserAgent())
          .build();
    }
    return restClient;
  }

  private synchronized Cache<String, List<GeocodeCandidate>> cache() {
    if (cache == null) {
      cache = Caffeine.newBuilder()
          .expireAfterWrite(nominatimProperties.getCacheTtl())
          .maximumSize(1000)
          .build();
    }
    return cache;
  }

  private synchronized Cache<String, ReverseGeocodeResult> reverseCache() {
    if (reverseCache == null) {
      reverseCache = Caffeine.newBuilder()
          .expireAfterWrite(nominatimProperties.getCacheTtl())
          .maximumSize(1000)
          .build();
    }
    return reverseCache;
  }

  /**
   * Dům, který OSM nezná (běžné v obcích bez ulic), dá prázdné {@code candidates} — pak se dohledá
   * aspoň obec do {@code areas}, ať se má mapa kde otevřít. Středem obce se poloha obchodu nikdy
   * nenahrazuje, proto stojí mimo {@code candidates} i mimo {@link #lookup}.
   */
  public GeocodeResult geocode(String street, String city, String postalCode, String country,
      List<String> otherCountries) {
    Optional<List<GeocodeCandidate>> found = lookup(street, city, postalCode, country, otherCountries);
    boolean unknownHouse = found.isPresent() && found.get().isEmpty() && street != null && !street.isBlank();
    Optional<List<GeocodeCandidate>> areas = unknownHouse
        ? lookupAreas(city, postalCode, country, otherCountries)
        : Optional.of(List.of());
    // Výpadek až při hledání obce je taky UNAVAILABLE — klient pak nabídne zopakování.
    boolean available = found.isPresent() && areas.isPresent();
    return new GeocodeResult(available ? OsmLookupStatus.OK : OsmLookupStatus.UNAVAILABLE,
        found.orElse(List.of()), areas.orElse(List.of()), attribution());
  }

  /**
   * Obec bez ulice. Předpokládaná země ({@code otherCountries} není prázdné) se nezkouší zvlášť:
   * stejnojmenná obec v ní bývá a Nominatim neshodu PSČ tiše přejde, takže by ta pravá v sousední
   * zemi nikdy nevyhrála. Ze stejného důvodu se zahodí cizí obce z jiného regionu PSČ (žádná
   * obec je lepší než mapa ve špatném státě) a přednost mají ty, kterým PSČ sedí celé.
   */
  private Optional<List<GeocodeCandidate>> lookupAreas(String city, String postalCode, String country,
      List<String> otherCountries) {
    String key = String.join("|", "area", n(city), n(postalCode), n(country), String.join(",", otherCountries));
    return cached(key, () -> {
      List<NominatimResult> results = fetchFromNominatim(null, city, postalCode, country, otherCountries).stream()
          .filter(result -> otherCountries.isEmpty() || !contradictsPostalCode(result, postalCode, country))
          .toList();
      List<NominatimResult> samePostalCode = results.stream()
          .filter(result -> hasPostalCode(result, postalCode))
          .toList();
      return toCandidates(samePostalCode.isEmpty() ? results : samePostalCode);
    });
  }

  private static boolean hasPostalCode(NominatimResult result, String postalCode) {
    return postalCode != null && !postalCode.isBlank()
        && result.address() != null && result.address().postcode() != null
        && withoutSpaces(result.address().postcode()).equals(withoutSpaces(postalCode));
  }

  private static String withoutSpaces(String value) {
    return value.replaceAll("\\s", "");
  }

  /**
   * Jako {@link #geocode}, ale výpadek se odliší od prázdného výsledku: prázdný {@code Optional}
   * znamená „Nominatim nevíme", prázdný seznam „adresa neexistuje". Selhání se NEcachuje
   * (výjimka z mapovací funkce Caffeine nic neuloží), jinak by krátký výpadek přežil celé TTL —
   * stejně jako u reverseGeocode a OverpassPoiService.
   *
   * <p>Nominatim v jiné zemi nehledá a slovo „ulica" v názvu ulice nesnese — obojí dá prázdný
   * seznam. Nenajde-li se adresa tak, jak je zapsaná, zkusí se proto JEDNOU znovu bez toho slova
   * a v {@code otherCountries}. Ty smí volající předat, jen když je {@code country} pouhý
   * předpoklad; doloženou zemi by stejnojmenná adresa jinde přebila. Prázdný seznam = nehledat.
   */
  public Optional<List<GeocodeCandidate>> lookup(String street, String city, String postalCode, String country,
      List<String> otherCountries) {
    // Druh dotazu na začátku klíče: bez něj by ulice „Area" dostala z cache střed obce.
    String key = String.join("|", "address",
        n(street), n(city), n(postalCode), n(country), String.join(",", otherCountries));
    return cached(key, () -> fetchWithRetry(street, city, postalCode, country, otherCountries));
  }

  private Optional<List<GeocodeCandidate>> cached(String key, Supplier<List<GeocodeCandidate>> fetch) {
    List<GeocodeCandidate> cached = cache().getIfPresent(key);
    if (cached != null) {
      return Optional.of(cached);
    }
    if (System.currentTimeMillis() < unavailableUntilMs.get()) {
      return Optional.empty();
    }
    try {
      return Optional.of(cache().get(key, k -> fetch.get()));
    } catch (NominatimUnavailableException e) {
      unavailableUntilMs.set(System.currentTimeMillis() + OUTAGE_BACKOFF_MS);
      return Optional.empty();
    }
  }

  /** Text zdroje/licence OSM (ODbL) — UI ho musí zobrazit u každého výsledku z OSM. */
  public String attribution() {
    return messages.get("attribution.osm");
  }

  /**
   * Souřadnice → adresa (docs/soukromi.md: dotaz jde VÝHRADNĚ ze serveru, souřadnice se nikam
   * nezapisují). Slouží k předvyplnění adresy při editaci obchodu tlačítkem "Použít mou
   * polohu" — klienti posílají syrovou hodnotu z geolokace (tu samou používají i jako
   * ukládanou souřadnici PROVOZOVNY, tam se zaokrouhlovat nesmí), zaokrouhlení pro Nominatim
   * proto dělá TADY server, na 4 desetinná místa (~11 m) — hluboko pod přesností mobilního
   * fixu, takže se nic reálného neztrácí, jen zmizí falešná sub-metrová přesnost posílaná třetí
   * straně. Výpadek/timeout vrací {@code UNAVAILABLE}, nikdy výjimku — editace obchodu nesmí
   * spadnout kvůli nedostupnému Nominatimu. Na rozdíl od úspěšné (i prázdné) odpovědi se
   * selhání NEcachuje, jinak by krátký výpadek přežil celé TTL (stejně jako OverpassPoiService).
   */
  public ReverseGeocodeResult reverseGeocode(double lat, double lon) {
    double roundedLat = Coordinates.round(lat, 4);
    double roundedLon = Coordinates.round(lon, 4);
    // Zaokrouhlení na 4 desetinná místa je teď i cache klíč — dotaz na Nominatim a cache hit
    // sedí na stejnou hodnotu, dřív se cachovalo na 4 dp, ale ven šla syrová souřadnice.
    String key = String.format(Locale.ROOT, "%.4f|%.4f", roundedLat, roundedLon);
    // Cachovaná hodnota NENESE atribuci (viz fetchReverseFromNominatim níž) — text je
    // lokalizovaný (docs/lokalizace.md) a cache klíč locale nezná, takže by se jinak zamrzl
    // na jazyku prvního requestu pro dané souřadnice až do vypršení TTL.
    ReverseGeocodeResult cached = reverseCache().getIfPresent(key);
    if (cached == null) {
      cached = fetchReverseFromNominatim(roundedLat, roundedLon);
      if (cached.status() == OsmLookupStatus.OK) {
        reverseCache().put(key, cached);
      }
    }
    return withAttribution(cached);
  }

  private ReverseGeocodeResult withAttribution(ReverseGeocodeResult result) {
    return new ReverseGeocodeResult(result.status(), result.street(), result.city(), result.postalCode(),
        result.country(), result.osmRef(), attribution());
  }

  private ReverseGeocodeResult fetchReverseFromNominatim(double lat, double lon) {
    try {
      throttle();
      NominatimReverseResult result = restClient().get()
          .uri(uriBuilder -> uriBuilder.path("/reverse")
              .queryParam("format", "json")
              .queryParam("addressdetails", 1)
              .queryParam("zoom", 18)
              .queryParam("lat", lat)
              .queryParam("lon", lon)
              .build())
          .retrieve()
          .body(NominatimReverseResult.class);
      return toReverseResult(result);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      return unavailableReverseResult();
    } catch (RuntimeException e) {
      log.warn("Reverzní geokódování přes Nominatim selhalo: {}", e.getMessage());
      return unavailableReverseResult();
    }
  }

  private ReverseGeocodeResult toReverseResult(NominatimReverseResult result) {
    if (result == null || result.address() == null) {
      return emptyReverseResult();
    }
    NominatimAddress address = result.address();
    String street = address.road();
    if (street != null && address.houseNumber() != null && !address.houseNumber().isBlank()) {
      street = street + " " + address.houseNumber();
    }
    String city = firstNonBlank(address.city(), address.town(), address.village(), address.municipality());
    String osmRef = result.osmType() != null && result.osmId() != null
        ? result.osmType() + "/" + result.osmId()
        : null;
    String country = address.countryCode() != null ? address.countryCode().toUpperCase(Locale.ROOT) : null;
    // attribution=null schválně — viz reverseGeocode(), doplní se AŽ po vytažení z cache.
    return new ReverseGeocodeResult(OsmLookupStatus.OK, street, city, address.postcode(), country, osmRef, null);
  }

  /** Nominatim odpověděl, ale na tomhle místě adresu nezná — platná odpověď, cachuje se. */
  private ReverseGeocodeResult emptyReverseResult() {
    return new ReverseGeocodeResult(OsmLookupStatus.OK, null, null, null, null, null, null);
  }

  private ReverseGeocodeResult unavailableReverseResult() {
    return new ReverseGeocodeResult(OsmLookupStatus.UNAVAILABLE, null, null, null, null, null, null);
  }

  private String firstNonBlank(String... values) {
    for (String value : values) {
      if (value != null && !value.isBlank()) {
        return value;
      }
    }
    return null;
  }

  private List<GeocodeCandidate> fetchWithRetry(String street, String city, String postalCode, String country,
      List<String> otherCountries) {
    List<GeocodeCandidate> found = toCandidates(fetchFromNominatim(street, city, postalCode, country, List.of()));
    String plainStreet = withoutStreetWord(street);
    if (!found.isEmpty() || (otherCountries.isEmpty() && Objects.equals(plainStreet, street))) {
      return found;
    }
    return toCandidates(fetchFromNominatim(plainStreet, city, postalCode, country, otherCountries).stream()
        .filter(result -> otherCountries.isEmpty() || !contradictsPostalCode(result, postalCode, country))
        .toList());
  }

  /**
   * Nález v jiné než předpokládané zemi, kterému nesedí region PSČ. Nominatim neshodu PSČ tiše
   * přejde: ke slovenskému „Smolník 210, 05566" vrátil slovinskou ulici Smolnik (1355) a formulář
   * by podle ní změnil i zemi. Porovnává se délka a první dvě číslice, ne celé PSČ — to se mezi
   * účtenkou a OSM v jednom městě běžně liší.
   */
  private static boolean contradictsPostalCode(NominatimResult result, String postalCode, String country) {
    NominatimAddress address = result.address();
    if (address == null || address.postcode() == null || postalCode == null
        || (address.countryCode() != null && address.countryCode().equalsIgnoreCase(country))) {
      return false;
    }
    String expected = postalCode.replaceAll("\\D", "");
    String found = address.postcode().replaceAll("\\D", "");
    if (expected.length() < 2 || found.length() < 2) {
      return false;
    }
    return expected.length() != found.length() || !expected.substring(0, 2).equals(found.substring(0, 2));
  }

  /** Beze změny, když by z ulice nezbyl žádný název. */
  static String withoutStreetWord(String street) {
    if (street == null) {
      return null;
    }
    Matcher matcher = STREET_WORD.matcher(street);
    if (!matcher.find()) {
      return street;
    }
    String plain = matcher.replaceAll(" ").replaceAll("\\s+", " ").trim();
    return plain.chars().anyMatch(Character::isLetter) ? plain : street;
  }

  /** Neprázdné {@code countries} nahradí {@code country}. */
  private List<NominatimResult> fetchFromNominatim(String street, String city, String postalCode, String country,
      List<String> countries) {
    try {
      throttle();
      NominatimResult[] results = restClient().get()
          .uri(uriBuilder -> {
            var builder = uriBuilder.path("/search")
                .queryParam("format", "json")
                .queryParam("addressdetails", 1)
                .queryParam("limit", 5)
                .queryParam("city", city);
            if (street != null && !street.isBlank()) builder.queryParam("street", street);
            if (postalCode != null && !postalCode.isBlank()) builder.queryParam("postalcode", postalCode);
            if (!countries.isEmpty()) {
              builder.queryParam("countrycodes", String.join(",", countries).toLowerCase(Locale.ROOT));
            } else if (country != null && !country.isBlank()) {
              builder.queryParam("country", country);
            }
            return builder.build();
          })
          .retrieve()
          .body(NominatimResult[].class);

      return results == null ? List.of() : List.of(results);
    } catch (InterruptedException e) {
      Thread.currentThread().interrupt();
      throw new NominatimUnavailableException();
    } catch (RuntimeException e) {
      log.warn("Geokódování adresy přes Nominatim selhalo, obchod se založí bez souřadnic: {}", e.getMessage());
      throw new NominatimUnavailableException();
    }
  }

  /** Výpadek Nominatimu uvnitř cache — ven se nikdy nedostane, {@link #lookup} ho převede. */
  private static final class NominatimUnavailableException extends RuntimeException {
    NominatimUnavailableException() {
      super(null, null, false, false);
    }
  }

  /** Nejvýš 1 dotaz/s na Nominatim (usage policy) — sdílené napříč celou appkou. */
  private void throttle() throws InterruptedException {
    long minGapMs = 1000;
    long now = System.currentTimeMillis();
    long previous = lastRequestAtMs.getAndUpdate(prev -> Math.max(now, prev + minGapMs));
    long waitMs = previous + minGapMs - now;
    if (waitMs > 0) {
      Thread.sleep(waitMs);
    }
  }

  private List<GeocodeCandidate> toCandidates(List<NominatimResult> results) {
    return results.stream().map(this::toCandidate).filter(Objects::nonNull).toList();
  }

  private GeocodeCandidate toCandidate(NominatimResult result) {
    try {
      double lat = Double.parseDouble(result.lat());
      double lon = Double.parseDouble(result.lon());
      String osmRef = result.osmType() != null && result.osmId() != null
          ? result.osmType() + "/" + result.osmId()
          : null;
      String country = result.address() != null && result.address().countryCode() != null
          ? result.address().countryCode().toUpperCase(Locale.ROOT)
          : null;
      return new GeocodeCandidate(lat, lon, result.displayName(), osmRef, country);
    } catch (NumberFormatException | NullPointerException e) {
      return null;
    }
  }

  private String n(String value) {
    return value == null ? "" : value.toLowerCase(Locale.ROOT).trim();
  }

  /** Tvar odpovědi Nominatim /search — viz https://nominatim.org/release-docs/latest/api/Search/. */
  private record NominatimResult(
      @JsonProperty("lat") String lat,
      @JsonProperty("lon") String lon,
      @JsonProperty("display_name") String displayName,
      @JsonProperty("osm_type") String osmType,
      @JsonProperty("osm_id") Long osmId,
      @JsonProperty("address") NominatimAddress address) {
  }

  /** Tvar odpovědi Nominatim /reverse — viz https://nominatim.org/release-docs/latest/api/Reverse/. */
  private record NominatimReverseResult(
      @JsonProperty("osm_type") String osmType,
      @JsonProperty("osm_id") Long osmId,
      @JsonProperty("address") NominatimAddress address) {
  }

  private record NominatimAddress(
      @JsonProperty("road") String road,
      @JsonProperty("house_number") String houseNumber,
      @JsonProperty("city") String city,
      @JsonProperty("town") String town,
      @JsonProperty("village") String village,
      @JsonProperty("municipality") String municipality,
      @JsonProperty("postcode") String postcode,
      @JsonProperty("country_code") String countryCode) {
  }
}
