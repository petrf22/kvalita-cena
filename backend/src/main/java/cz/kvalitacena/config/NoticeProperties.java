package cz.kvalitacena.config;

import cz.kvalitacena.db.entity.NoticeKind;
import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.time.LocalDate;
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Upozornění ke zboží (docs/upozorneni.md) — hodnoty jen v application.yml, zdůvodnění jen
 * v docs/upozorneni.md, „Druhy a sentiment" a „Vazby".
 */
@Component
@ConfigurationProperties(prefix = "app.notice")
@Data
public class NoticeProperties {
  /** Výchozí platnost podle druhu — jen předvyplnění, moderátor ji mění. */
  private Map<NoticeKind, Integer> defaultValidityDays = new EnumMap<>(NoticeKind.class);
  /** O kolik dní před valid_from smí být nákup na účtence, aby se upozornění ukázalo. */
  private int receiptLookbackDays;
  /** Strop návrhů od agenta za den — chyba v agentovi nesmí zaplavit frontu moderátora. */
  private int maxAgentDraftsPerDay;
  /** Nejdelší okno GET /api/agent/notices/recent. */
  private int recentMaxDays;
  /**
   * Kolikrát smí zpracování jedné položky ze zdroje selhat, než ji POST /items/seen přestane
   * vracet — chybná položka nesmí agenta zatěžovat donekonečna.
   */
  private int maxItemFailures;
  /**
   * Jak dlouho od prvního zápisu vrací GET /items/pending nezpracovanou položku — odložená
   * položka se zpracuje i po vypadnutí z RSS, ale ne donekonečna.
   */
  private int pendingMaxDays;
  /**
   * Id zdrojů agenta (tools/upozorneni/sources.json), které jsou ÚŘEDNÍ → domény, na kterých
   * smí ležet URL jejich nálezu. Jen takový nález se smí zveřejnit a propojit se zbožím
   * automaticky (docs/ai.md, „Upozornění ke zboží"). Rozhoduje server, ne agent: tvrzení agenta
   * „úřední" se nevěří a id zdroje, které agent pošle, samo nestačí ({@link #isOfficial}).
   */
  private Map<String, List<String>> officialSources = new LinkedHashMap<>();
  /** Strop zboží, které agent založí za den — chyba ve zdroji nesmí zaplavit katalog. */
  private int maxAgentProductsPerDay;
  /** Prvotní načtení historie zdrojů od tohoto data (agent ho čte z /config). */
  private LocalDate backfillSince;
  /** Párování nálezu bez EAN se zbožím. */
  private Match match = new Match();

  /**
   * Nález je úřední, jen když je zdroj mezi úředními A jeho URL leží na některé z domén zdroje
   * (https, host = doména nebo její subdoména). Token agenta tak nemůže zveřejnit libovolný
   * text jen tím, že pošle id úředního zdroje.
   */
  public boolean isOfficial(String source, String sourceUrl) {
    List<String> domains = source == null ? null : officialSources.get(source);
    if (domains == null || domains.isEmpty() || sourceUrl == null) {
      return false;
    }
    String host;
    try {
      URI uri = URI.create(sourceUrl.trim());
      if (!"https".equalsIgnoreCase(uri.getScheme()) || uri.getHost() == null || uri.getUserInfo() != null) {
        return false;
      }
      host = uri.getHost().toLowerCase(Locale.ROOT);
    } catch (IllegalArgumentException e) {
      return false;
    }
    return domains.stream().map(d -> d.trim().toLowerCase(Locale.ROOT))
        .anyMatch(d -> !d.isEmpty() && (host.equals(d) || host.endsWith("." + d)));
  }

  @Data
  public static class Match {
    /** Práh pg_trgm similarity() pro návrh vazby podle názvu — jen návrh do fronty. */
    private double fuzzyThreshold;
    /** Kolik návrhů vazby nejvýš na jedno zboží ze zdroje. */
    private int maxSuggestions;
    /** Jak staré nálezy se párují s nově vzniklým zbožím bez EAN. */
    private int fuzzyLookbackDays;
  }
}
