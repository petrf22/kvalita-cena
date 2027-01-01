package cz.kvalitacena.controller.worker;

import java.util.List;

/**
 * Dotaz workeru před čitelnými názvy: které řádky už katalog zná? Hlavička je stejná jako
 * v {@link WorkerReceiptResult} — účtenka ji na serveru před výsledkem ještě nemá a obchod
 * určuje, čí označení platí.
 */
public record WorkerKnownLabelsRequest(
    String storeName,
    String storeAddress,
    String storeIco,
    String storeCountry,
    String currency,
    Boolean currencyPrinted,
    String storeHeadquartersPostalCode,
    List<Line> lines) {

  public record Line(String label, String internalCode) {
  }
}
