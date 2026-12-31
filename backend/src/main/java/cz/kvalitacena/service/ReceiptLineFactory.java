package cz.kvalitacena.service;

import cz.kvalitacena.controller.worker.WorkerReceiptResult;
import cz.kvalitacena.db.entity.LabelDisplaySource;
import cz.kvalitacena.db.entity.NetContentUom;
import cz.kvalitacena.db.entity.PriceKind;
import cz.kvalitacena.db.entity.QuantityUnit;
import cz.kvalitacena.db.entity.ReceiptLine;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * Řádky účtenky z přečtených údajů — společné pro worker ({@link ReceiptWorkerService})
 * i elektronickou účtenku z klienta ({@link ElectronicReceiptService}), ať pro obojí platí
 * stejné meze a zaokrouhlení. Nesmyslná hodnota se zahodí, celý výsledek neshodí.
 */
final class ReceiptLineFactory {

  private static final int MAX_TEXT = 200;
  /** NUMERIC(12,3) u net_content_hint_value — větší číslo je chyba čtení, ne gramáž. */
  private static final BigDecimal MAX_NET_CONTENT_HINT = new BigDecimal("1000000");
  private static final BigDecimal MAX_AMOUNT = new BigDecimal("99999999.99");

  private ReceiptLineFactory() {
  }

  /** {@code sources} odpovídá {@code lines} index po indexu — řádky bez označení vypadly z obou. */
  record Built(List<ReceiptLine> lines, List<WorkerReceiptResult.Line> sources) {
  }

  /** Řádky bez {@code receiptId} a pořadí — doplní je volající. */
  static Built build(List<WorkerReceiptResult.Line> input, int maxLines) {
    List<ReceiptLine> lines = new ArrayList<>();
    List<WorkerReceiptResult.Line> sources = new ArrayList<>();
    for (WorkerReceiptResult.Line in : Optional.ofNullable(input).orElse(List.of())) {
      if (lines.size() >= maxLines) {
        break;
      }
      String label = in == null ? null : truncate(in.label(), MAX_TEXT);
      if (label == null || label.isBlank()) {
        continue;
      }
      NetContentUom hint = netContentHint(in);
      lines.add(ReceiptLine.builder()
          .labelRaw(label.trim())
          .labelDisplay(blankToNull(truncate(in.labelDisplay(), MAX_TEXT)))
          .labelDisplaySource(enumOrNull(LabelDisplaySource.class, in.labelDisplaySource()))
          .netContentHintValue(hint != null ? in.netContentValue() : null)
          .netContentHintUom(hint)
          .internalCode(truncate(in.internalCode(), 40))
          .quantity(quantity(in.quantity()))
          .quantityUnit(in.quantityUnit() != null ? in.quantityUnit() : QuantityUnit.PCS)
          .unitPrice(amount(in.unitPrice()))
          .lineTotal(amount(in.lineTotal()))
          .discountAmount(amount(in.discountAmount() == null ? null : in.discountAmount().abs()))
          .priceKindGuess(in.priceKind() != null ? in.priceKind() : PriceKind.REGULAR)
          .build());
      sources.add(in);
    }
    return new Built(lines, sources);
  }

  static String currency(String value) {
    return value != null && value.matches("[A-Z]{3}") ? value : null;
  }

  static String country(String value) {
    return value != null && value.matches("[A-Z]{2}") ? value : null;
  }

  static String truncate(String value, int max) {
    if (value == null) {
      return null;
    }
    String trimmed = value.trim();
    return trimmed.length() > max ? trimmed.substring(0, max) : trimmed;
  }

  static BigDecimal amount(BigDecimal value) {
    if (value == null || value.abs().compareTo(MAX_AMOUNT) > 0) {
      return null;
    }
    return value.setScale(2, java.math.RoundingMode.HALF_UP);
  }

  private static BigDecimal quantity(BigDecimal value) {
    if (value == null || value.signum() <= 0 || value.compareTo(new BigDecimal("9999999")) > 0) {
      return null;
    }
    // Čtyři místa: elektronický doklad váží na desetiny gramu (0,0895 kg).
    return value.setScale(4, java.math.RoundingMode.HALF_UP);
  }

  /**
   * Vodítko gramáže z označení řádku — jen kladné číslo s jednotkou hmotnosti/objemu, jinak
   * nic. Hodnota a jednotka jdou vždy spolu (jako netContentValue/netContentUom u zboží).
   */
  private static NetContentUom netContentHint(WorkerReceiptResult.Line in) {
    NetContentUom uom = enumOrNull(NetContentUom.class, in.netContentUom());
    if (uom == null || uom == NetContentUom.PCS || in.netContentValue() == null
        || in.netContentValue().signum() <= 0 || in.netContentValue().compareTo(MAX_NET_CONTENT_HINT) >= 0) {
      return null;
    }
    return uom;
  }

  static <E extends Enum<E>> E enumOrNull(Class<E> type, String value) {
    if (value == null || value.isBlank()) {
      return null;
    }
    try {
      return Enum.valueOf(type, value.trim());
    } catch (IllegalArgumentException e) {
      return null;
    }
  }

  private static String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value.trim();
  }
}
