package cz.kvalitacena.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/**
 * Akční letáky (docs/letaky.md) — hodnoty jen v application.yml, zdůvodnění jen v
 * docs/letaky.md, „Prahy a konfigurace".
 */
@Component
@ConfigurationProperties(prefix = "app.leaflet")
@Data
public class LeafletProperties {
  /** Největší nahraný soubor (PDF i obrázek) v MB. */
  private int maxFileMb = 30;
  /** Nejvíc stránek na jeden leták. */
  private int maxPages = 60;
  /** Jak dlouho drží agent vyzvednutý leták. */
  private int leaseMinutes = 30;
  /** Nejvíc letáků na jeden lease. */
  private int maxLeaseBatch = 3;
  /** Pokusy před FAILED. */
  private int maxAttempts = 3;
  /** Nejvíc položek na jeden leták — víc je chyba výsledku, ne leták. */
  private int maxItems = 600;
  /** Odkazy z jedné stránky INDEX_PAGE (agent je čte z /sources/due). */
  private int maxLinksPerSource = 5;
  /** Kandidáti ze zboží katalogu u položky. */
  private int candidatesPerItem = 5;
  /** Dolní práh podobnosti názvu (pg_trgm) pro kandidáta. */
  private double candidateMinSimilarity = 0.35;
  /** Hromadné schválení položek na webu (klient ho čte z leafletSettings). */
  private double bulkApproveMinConfidence = 0.85;
  /** Smazání souborů a stránek po valid_to (zamítnutý/selhaný leták: po vytvoření). */
  private int fileRetentionDays = 30;
}
