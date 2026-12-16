package cz.kvalitacena.service;

import cz.kvalitacena.config.ExternalLinkProperties;
import cz.kvalitacena.config.OpenFoodFactsProperties;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Název, odkaz a atribuce databáze rodiny Open Food Facts podle {@code off.product.source_db}
 * — jediné místo, které ví, že snapshot nemusí být z Open Food Facts samotného (Open Beauty /
 * Pet Food / Products Facts). Licence je u všech ODbL, UI vždy uvede skutečný zdroj.
 */
@Component
@RequiredArgsConstructor
public class OpenFactsSources {

  public static final String OFF = "off";

  private final OpenFoodFactsProperties offProperties;
  private final ExternalLinkProperties linkProperties;
  private final Messages messages;

  public String name(String sourceDb) {
    return sister(sourceDb).map(OpenFoodFactsProperties.SisterDatabase::getName).orElse("Open Food Facts");
  }

  /** Odkaz na stránku zboží v databázi; {@code ean} bez úvodních nul. */
  public String productUrl(String sourceDb, String ean) {
    String template = sister(sourceDb).map(OpenFoodFactsProperties.SisterDatabase::getProductUrlTemplate)
        .orElse(linkProperties.getOpenFoodFacts().getProductUrlTemplate());
    return template.replace("{barcode}", ean);
  }

  /** Povinný text zdroje a licence v jazyce requestu. */
  public String attribution(String sourceDb) {
    return sister(sourceDb).isPresent() ? messages.get("attribution.openfacts", name(sourceDb))
        : messages.get("attribution.off");
  }

  private java.util.Optional<OpenFoodFactsProperties.SisterDatabase> sister(String sourceDb) {
    if (sourceDb == null || OFF.equals(sourceDb)) return java.util.Optional.empty();
    return offProperties.getSisterDatabases().stream().filter(d -> sourceDb.equals(d.getId())).findFirst();
  }
}
