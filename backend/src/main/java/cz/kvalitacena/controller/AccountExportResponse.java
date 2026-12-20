package cz.kvalitacena.controller;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

/**
 * GDPR export vlastních dat (docs/soukromi.md, "GDPR" — {@code GET /api/me/export}). Ruční DTO,
 * ne přímo JPA entity — {@code PriceObservation} má lazy {@code submitter}/{@code product}/
 * {@code store} (se serializací entity napřímo by appka vystavila i cizí interní pole jako
 * {@code email_hash}), a i tam, kde entita nese jen skalární pole ({@code ProductUserEdit},
 * {@code StoreUserEdit}, {@code ProductReview}), appka drží stejnou konvenci jako
 * GraphQL vrstva — vlastní {@code record} obálku, nikdy syrovou entitu ven z controlleru.
 */
public record AccountExportResponse(
    AccountInfo account,
    ProfileExport profile,
    List<ObservationExport> priceObservations,
    List<QualityRatingExport> qualityRatings,
    List<ProductEditExport> productEdits,
    List<StoreEditExport> storeEdits,
    List<ReceiptExport> receipts,
    List<FeedbackThreadExport> feedbackThreads) {

  public record AccountInfo(String publicHandle, String displayName, String loginEmail,
      OffsetDateTime createdAt, String locale, String country) {
  }

  /** {@code null} pole = uživatel je nikdy nevyplnil (docs/soukromi.md, "Profil uživatele a viditelnost"). */
  public record ProfileExport(String firstName, String lastName, String phone, String contactEmail,
      String visibility, boolean hasAvatar) {
  }

  /**
   * Jen observace stále navázané na tento účet — po 180 dnech appka vazbu sama zruší
   * (docs/soukromi.md), export tak přirozeně ukazuje stejné okno jako appka sama.
   */
  public record ObservationExport(String productName, String storeName, BigDecimal priceAmount,
      String currency, String priceKind, OffsetDateTime observedAt) {
  }

  /** {@code text}/{@code textUpdatedAt} null = jen hvězdičky, autor nikdy nenapsal text (nebo ho smazal). */
  public record QualityRatingExport(String productName, short stars, String text, OffsetDateTime textUpdatedAt) {
  }

  /** {@code null} pole = appka je při úpravě nezměnila; {@code clearedFields} = uživatel je vymazal. */
  public record ProductEditExport(String productName, String name, Long categoryId, String unitBase,
      BigDecimal netContentValue, String netContentUom, Integer piecesInPack, Boolean variableWeight,
      List<String> clearedFields, OffsetDateTime updatedAt) {
  }

  /** country tu není — updateStore ji zapisuje přímo do core.store, ne do patche (docs/lokalizace.md, "Country selector v UI"). */
  public record StoreEditExport(String storeName, String name, String street, String city,
      String postalCode, String ico, BigDecimal lat, BigDecimal lon, String url,
      List<String> clearedFields, OffsetDateTime updatedAt) {
  }

  /**
   * Naskenovaná účtenka (docs/soukromi.md, „Účtenky") — hlavička a řádky, bez obrázků (ty má
   * vlastník v appce, dokud nevyprší retence). Syrový text z účtenky, jak ho přečetl stroj.
   */
  public record ReceiptExport(OffsetDateTime createdAt, String processingStatus, String storeName,
      String storeAddress, OffsetDateTime purchasedAt, BigDecimal totalAmount, String currency,
      List<ReceiptLineExport> lines) {
  }

  public record ReceiptLineExport(String label, BigDecimal quantity, String quantityUnit,
      BigDecimal unitPrice, BigDecimal lineTotal, BigDecimal discountAmount, String status) {
  }

  /**
   * Vlastní vlákno zpětné vazby (docs/soukromi.md, „Zpětná vazba") — přesně to, co autor vidí
   * v appce: bez interních poznámek správce a bez zpráv skrytých moderací.
   */
  public record FeedbackThreadExport(String type, String subject, String status, OffsetDateTime createdAt,
      OffsetDateTime lastActivityAt, Map<String, String> techInfo, List<FeedbackMessageExport> messages) {
  }

  /** {@code authorKind} USER = uživatel sám, ADMIN = „správce" (konkrétní účet správce se neukládá). */
  public record FeedbackMessageExport(String authorKind, String body, OffsetDateTime createdAt) {
  }
}
