package cz.kvalitacena.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.time.Duration;

/** Konfigurace čtecí integrace Open Food Facts API a lokálního snapshotu v {@code off.*}. */
@Component
@ConfigurationProperties(prefix = "app.external.open-food-facts")
@Data
public class OpenFoodFactsProperties {
  private boolean enabled = true;
  private String baseUrl;
  private String productUrlTemplate;
  private String userAgent;
  private Duration timeout;
  private Duration positiveCacheTtl;
  private Duration negativeCacheTtl;
  private int maxRequestsPerMinute = 15;

  /** Dotažení chybějících jazyků do starších snapshotů — {@code OffSnapshotRefreshService}. */
  private String backfillCron = "-";
  private int backfillBatchSize = 200;

  /**
   * Sesterské databáze se stejným API v3 a licencí ODbL — zkouší se v tomto pořadí, když EAN
   * nezná Open Food Facts (nepotravinové zboží z nálezů, docs/upozorneni.md).
   */
  private java.util.List<SisterDatabase> sisterDatabases = new java.util.ArrayList<>();

  @Data
  public static class SisterDatabase {
    /** obf / opff / opf — hodnota off.product.source_db. */
    private String id;
    private String name;
    private String baseUrl;
    private String productUrlTemplate;
  }
}
