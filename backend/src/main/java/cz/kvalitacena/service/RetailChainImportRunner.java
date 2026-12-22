package cz.kvalitacena.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

import java.io.InputStream;

/**
 * Import řetězců po každém startu — stejně lokálně, v testech i v produkci. Beze změny souboru
 * nic nezapíše; chyba se jen zaloguje, server kvůli číselníku stát nesmí.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class RetailChainImportRunner {

  static final String FILE = "data/retail_chains.json";

  private final RetailChainImportService importService;

  @EventListener(ApplicationReadyEvent.class)
  public void importOnStartup() {
    try (InputStream json = new ClassPathResource(FILE).getInputStream()) {
      RetailChainImportService.ImportResult result = importService.importFrom(json);
      log.info("Import řetězců {}: {} nových, {} změněných, {} beze změny",
          result.version(), result.created(), result.updated(), result.unchanged());
    } catch (Exception e) {
      log.error("Import řetězců ze souboru {} selhal, číselník zůstává beze změny", FILE, e);
    }
  }
}
