package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.NetContentUom;
import cz.kvalitacena.db.entity.QuantityUnit;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

/**
 * Elektronická účtenka přečtená v zařízení (submitElectronicReceipt). Záměrně nemá pole pro
 * odběratele, číslo dokladu ani syrový text — co klient nemá kam poslat, neunikne.
 */
public record ElectronicReceiptInput(
    UUID clientUploadId,
    String storeName,
    String storeIco,
    String storeCountry,
    String currency,
    OffsetDateTime purchasedAt,
    BigDecimal totalAmount,
    BigDecimal otherCharges,
    List<Line> lines) {

  public record Line(
      String label,
      String labelDisplay,
      BigDecimal quantity,
      QuantityUnit quantityUnit,
      BigDecimal unitPrice,
      BigDecimal lineTotal,
      BigDecimal netContentValue,
      NetContentUom netContentUom) {
  }
}
