package cz.kvalitacena.service;

import cz.kvalitacena.config.ReceiptProperties;
import cz.kvalitacena.controller.ElectronicReceiptInput;
import cz.kvalitacena.controller.worker.WorkerReceiptResult;
import cz.kvalitacena.db.entity.AppUser;
import cz.kvalitacena.db.entity.LabelDisplaySource;
import cz.kvalitacena.db.entity.PriceKind;
import cz.kvalitacena.db.entity.Receipt;
import cz.kvalitacena.db.entity.ReceiptLine;
import cz.kvalitacena.db.entity.ReceiptOrigin;
import cz.kvalitacena.db.entity.ReceiptProcessingStatus;
import cz.kvalitacena.db.entity.ReceiptSumStatus;
import cz.kvalitacena.db.entity.Store;
import cz.kvalitacena.db.repo.ReceiptLineRepository;
import cz.kvalitacena.db.repo.ReceiptRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.ValidationException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Elektronická účtenka přečtená v zařízení (docs/soukromi.md, „Elektronická účtenka"). Soubor na
 * server nedorazí, účtenka proto vzniká rovnou zpracovaná: bez obrázků, bez úlohy pro worker
 * a bez souhlasu se zpracováním obrázků. Dál je to běžná účtenka — obchod potvrzuje a ceny
 * zveřejňuje vlastník ({@link ReceiptReviewService}).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ElectronicReceiptService {

  private static final BigDecimal SUM_TOLERANCE = new BigDecimal("0.01");

  private final ReceiptService receiptService;
  private final ReceiptRepository receiptRepository;
  private final ReceiptLineRepository lineRepository;
  private final ReceiptMatchingService matchingService;
  private final ReceiptProperties receiptProperties;

  @Transactional
  public Receipt submit(UUID ownerPublicUid, ElectronicReceiptInput input) {
    AppUser owner = receiptService.requireUser(ownerPublicUid);
    // Tentýž soubor načtený znovu (klíč je otisk souboru) otevře původní účtenku.
    // Zámek před kontrolou: opakování během párování prvního požadavku na něj počká.
    receiptRepository.lockForUpload("receipt-upload:" + owner.getId() + ":" + input.clientUploadId());
    Optional<Receipt> existing = receiptRepository.findByOwnerUserIdAndClientUploadId(owner.getId(),
        input.clientUploadId());
    if (existing.isPresent()) {
      return existing.get();
    }
    // Bez měny by potvrzení nemělo co porovnat s obchodem a eura by se zapsala jako koruny.
    String currency = ReceiptLineFactory.currency(input.currency());
    if (currency == null) {
      throw new ValidationException(ErrorCode.RECEIPT_RESULT_INVALID);
    }
    OffsetDateTime now = OffsetDateTime.now();
    if (input.purchasedAt() != null && input.purchasedAt().isAfter(now.plusHours(1))) {
      throw new ValidationException(ErrorCode.RECEIPT_PURCHASE_TIME_IN_FUTURE);
    }
    List<ReceiptLine> lines = ReceiptLineFactory.build(
        input.lines().stream().map(ElectronicReceiptService::toLine).toList(), receiptProperties.getMaxLines()).lines();
    // Oříznutá účtenka by tiše přišla o položky — na rozdíl od OCR tady jde klientovi říct hned.
    if (lines.isEmpty() || lines.size() != input.lines().size()) {
      throw new ValidationException(ErrorCode.RECEIPT_RESULT_INVALID);
    }
    receiptService.requireDailyLimit(owner);

    BigDecimal total = ReceiptLineFactory.amount(input.totalAmount());
    BigDecimal computed = computedTotal(lines, input.otherCharges());
    Receipt receipt = receiptRepository.save(Receipt.builder()
        .ownerUserId(owner.getId())
        .origin(ReceiptOrigin.ELECTRONIC)
        .clientUploadId(input.clientUploadId())
        .processingStatus(ReceiptProcessingStatus.PROCESSED)
        .processedAt(now)
        .storeNameRaw(ReceiptLineFactory.truncate(input.storeName(), 200))
        .storeIcoRaw(ReceiptLineFactory.truncate(input.storeIco(), 20))
        .storeCountryRaw(ReceiptLineFactory.country(input.storeCountry()))
        .currency(currency)
        .printedCurrency(currency)
        .purchasedAt(input.purchasedAt())
        .totalAmount(total)
        .computedTotal(computed)
        .sumStatus(total == null || computed == null ? ReceiptSumStatus.UNKNOWN
            : total.subtract(computed).abs().compareTo(SUM_TOLERANCE) <= 0
                ? ReceiptSumStatus.MATCH : ReceiptSumStatus.MISMATCH)
        .build());

    Store store = matchingService.suggestStore(receipt).orElse(null);
    receipt.setSuggestedStoreId(store == null ? null : store.getId());
    matchingService.matchLines(lines, store, owner.getId());
    List<ReceiptLine> numbered = new ArrayList<>();
    for (ReceiptLine line : lines) {
      line.setReceiptId(receipt.getId());
      line.setLineNo((short) numbered.size());
      numbered.add(line);
    }
    lineRepository.saveAll(numbered);
    lineRepository.flush();
    // Účtenku právě odeslal sám, není to novinka. Až po řádcích: návrh s pozdějším updated_at by
    // ji označil za nepřečtenou (ReceiptRepository.countUnseen).
    receipt.setSeenAt(OffsetDateTime.now());
    log.info("Elektronická účtenka {} založena ({} řádků)", receipt.getId(), numbered.size());
    return receipt;
  }

  /** Součet položek a poplatků; {@code null}, když některé položce chybí částka. */
  private static BigDecimal computedTotal(List<ReceiptLine> lines, BigDecimal otherCharges) {
    if (lines.stream().anyMatch(l -> l.getLineTotal() == null)) {
      return null;
    }
    BigDecimal goods = lines.stream().map(ReceiptLine::getLineTotal).reduce(BigDecimal.ZERO, BigDecimal::add);
    return ReceiptLineFactory.amount(otherCharges == null ? goods : goods.add(otherCharges));
  }

  private static WorkerReceiptResult.Line toLine(ElectronicReceiptInput.Line in) {
    return new WorkerReceiptResult.Line(in.label(), null, in.quantity(), in.quantityUnit(), in.unitPrice(),
        in.lineTotal(), null, PriceKind.REGULAR, in.labelDisplay(),
        in.labelDisplay() == null ? null : LabelDisplaySource.RULES.name(), in.netContentValue(),
        in.netContentUom() == null ? null : in.netContentUom().name());
  }
}
