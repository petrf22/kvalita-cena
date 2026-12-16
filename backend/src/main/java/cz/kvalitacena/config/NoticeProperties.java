package cz.kvalitacena.config;

import cz.kvalitacena.db.entity.NoticeKind;
import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.EnumMap;
import java.util.HashSet;
import java.util.Set;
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
   * Id zdrojů agenta (tools/upozorneni/sources.json), které jsou ÚŘEDNÍ — jen jejich nález se
   * smí zveřejnit a propojit se zbožím automaticky (docs/ai.md, „Upozornění ke zboží").
   * Rozhoduje server, ne agent: tvrzení agenta „úřední" se nevěří.
   */
  private Set<String> officialSources = new HashSet<>();
  /** Strop zboží, které agent založí za den — chyba ve zdroji nesmí zaplavit katalog. */
  private int maxAgentProductsPerDay;
  /** Prvotní načtení historie zdrojů od tohoto data (agent ho čte z /config). */
  private LocalDate backfillSince;
  /** Párování nálezu bez EAN se zbožím. */
  private Match match = new Match();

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
