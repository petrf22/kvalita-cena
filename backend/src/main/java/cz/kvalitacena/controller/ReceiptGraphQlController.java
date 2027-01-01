package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.ObservationSource;
import cz.kvalitacena.db.entity.PriceKind;
import cz.kvalitacena.db.entity.Product;
import cz.kvalitacena.db.entity.ProductAliasStatus;
import cz.kvalitacena.db.entity.ProductStoreLabel;
import cz.kvalitacena.db.entity.Receipt;
import cz.kvalitacena.db.entity.ReceiptListFilter;
import cz.kvalitacena.db.entity.ReceiptLine;
import cz.kvalitacena.db.entity.ReceiptMatchSource;
import cz.kvalitacena.db.entity.ReceiptLineStatus;
import cz.kvalitacena.db.entity.RetailChain;
import cz.kvalitacena.db.entity.Store;
import cz.kvalitacena.db.repo.ProductRepository;
import cz.kvalitacena.db.repo.ProductStoreLabelRepository;
import cz.kvalitacena.db.repo.ReceiptLineRepository;
import cz.kvalitacena.db.repo.ReceiptRepository;
import cz.kvalitacena.db.repo.RetailChainRepository;
import cz.kvalitacena.db.repo.StoreRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.NotFoundException;
import cz.kvalitacena.security.ViewerContext;
import cz.kvalitacena.security.ViewerContextResolver;
import cz.kvalitacena.service.CountryResolver;
import cz.kvalitacena.service.CurrencyResolver;
import cz.kvalitacena.service.ElectronicReceiptService;
import cz.kvalitacena.service.ProductOverlayService;
import cz.kvalitacena.service.NewProductDefaultsService;
import cz.kvalitacena.service.ReceiptItemRematchService;
import cz.kvalitacena.service.ReceiptLineChecks;
import cz.kvalitacena.service.ReceiptMatchingService;
import cz.kvalitacena.service.ReceiptReviewService;
import cz.kvalitacena.service.ReceiptService;
import cz.kvalitacena.service.ReceiptTimezone;
import cz.kvalitacena.service.StoreOverlayService;
import cz.kvalitacena.service.fx.FxRateService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.graphql.data.method.annotation.Argument;
import org.springframework.graphql.data.method.annotation.BatchMapping;
import org.springframework.graphql.data.method.annotation.ContextValue;
import org.springframework.graphql.data.method.annotation.MutationMapping;
import org.springframework.graphql.data.method.annotation.QueryMapping;
import org.springframework.graphql.data.method.annotation.SchemaMapping;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;

import java.time.LocalDate;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Účtenky v GraphQL (docs/datovy-model.md, „Účtenky"). Všechno kromě {@code Product.storeLabels}
 * vidí jen vlastník — cizí účtenka je {@code null}/NOT_FOUND, nikdy FORBIDDEN.
 */
@Controller
@RequiredArgsConstructor
public class ReceiptGraphQlController {

  private static final int MAX_SUGGESTIONS = 20;

  private final ReceiptService receiptService;
  private final ElectronicReceiptService electronicReceiptService;
  private final ReceiptReviewService reviewService;
  private final ReceiptMatchingService matchingService;
  private final ReceiptRepository receiptRepository;
  private final ReceiptLineRepository lineRepository;
  private final ProductStoreLabelRepository labelRepository;
  private final ProductRepository productRepository;
  private final StoreRepository storeRepository;
  private final RetailChainRepository chainRepository;
  private final ProductOverlayService productOverlayService;
  private final StoreOverlayService storeOverlayService;
  private final ViewerContextResolver viewerContextResolver;
  private final ExternalProductCandidateFactory candidateFactory;
  private final NewProductDefaultsService productDefaultsService;
  private final ReceiptItemRematchService rematchService;
  private final ReceiptLineChecks lineChecks;
  private final HttpServletRequest servletRequest;
  private final CurrencyResolver currencyResolver;
  private final CountryResolver countryResolver;
  private final FxRateService fxRateService;

  // --- dotazy

  @QueryMapping
  public ReceiptService.ReceiptPage myReceipts(@Argument Integer first, @Argument Integer offset,
      @Argument ReceiptListFilter filter, Authentication authentication) {
    return receiptService.myReceipts(viewer(authentication).publicUid(), first, offset, filter);
  }

  @QueryMapping
  public Receipt receipt(@Argument Long id, Authentication authentication) {
    ViewerContext viewer = viewer(authentication);
    if (viewer.publicUid() == null) {
      return null;
    }
    try {
      return receiptService.get(viewer.publicUid(), id);
    } catch (NotFoundException e) {
      return null;
    }
  }

  @QueryMapping
  public ReceiptService.ReceiptSummary receiptSummary(Authentication authentication) {
    return receiptService.summary(viewer(authentication).publicUid());
  }

  @QueryMapping
  public List<Product> receiptLineSuggestions(@Argument Long lineId, @Argument String query, @Argument Integer first,
      Authentication authentication) {
    ViewerContext viewer = viewer(authentication);
    ReceiptLine line = lineRepository.findById(lineId)
        .orElseThrow(() -> new NotFoundException(ErrorCode.RECEIPT_LINE_NOT_FOUND));
    Receipt receipt = receiptService.get(viewer.publicUid(), line.getReceiptId());
    Long storeId = receipt.getStoreId() != null ? receipt.getStoreId() : receipt.getSuggestedStoreId();
    Store store = storeId == null ? null : storeRepository.findById(storeId).orElse(null);
    int limit = Math.max(1, Math.min(first == null ? 10 : first, MAX_SUGGESTIONS));
    List<Product> found = matchingService.suggestions(line, store, query, viewer.userId(), limit).stream()
        .filter(p -> p.getHiddenAt() == null || viewer.moderator()
            || Objects.equals(p.getCreatedByUserId(), viewer.userId()))
        .toList();
    return productOverlayService.applyOverlay(found, viewer.userId());
  }

  @QueryMapping
  public NewProductDefaultsService.Defaults receiptLineProductDefaults(@Argument Long lineId,
      Authentication authentication) {
    ViewerContext viewer = viewer(authentication);
    ReceiptLine line = lineRepository.findById(lineId)
        .orElseThrow(() -> new NotFoundException(ErrorCode.RECEIPT_LINE_NOT_FOUND));
    Receipt receipt = receiptService.get(viewer.publicUid(), line.getReceiptId());
    Long storeId = receipt.getStoreId() != null ? receipt.getStoreId() : receipt.getSuggestedStoreId();
    return productDefaultsService.forLine(line, storeId, viewer.userId());
  }

  // --- mutace

  @MutationMapping
  public Receipt submitElectronicReceipt(@Argument ElectronicReceiptInput input, Authentication authentication) {
    return electronicReceiptService.submit(viewer(authentication).publicUid(), input);
  }

  @MutationMapping
  public Receipt updateReceiptHeader(@Argument Long id, @Argument Long storeId,
      @Argument java.time.OffsetDateTime purchasedAt, Authentication authentication) {
    return reviewService.updateHeader(viewer(authentication).publicUid(), id, storeId, purchasedAt);
  }

  @MutationMapping
  public Receipt setReceiptLoyaltyCard(@Argument Long id, @Argument Boolean used, Authentication authentication) {
    return reviewService.setLoyaltyCard(viewer(authentication).publicUid(), id, used);
  }

  @MutationMapping
  public ReceiptLine matchReceiptLine(@Argument Long lineId, @Argument Long productId, @Argument Boolean newProduct,
      Authentication authentication) {
    return reviewService.matchLine(viewer(authentication).publicUid(), lineId, productId, Boolean.TRUE.equals(newProduct));
  }

  @MutationMapping
  public ReceiptLine ignoreReceiptLine(@Argument Long lineId, Authentication authentication) {
    return reviewService.ignoreLine(viewer(authentication).publicUid(), lineId);
  }

  @MutationMapping
  public ReceiptLine unmatchReceiptLine(@Argument Long lineId, Authentication authentication) {
    return reviewService.unmatchLine(viewer(authentication).publicUid(), lineId);
  }

  @MutationMapping
  public ReceiptReviewService.ConfirmResult confirmReceiptLines(@Argument Long receiptId, @Argument List<Long> lineIds,
      @Argument Boolean publishUnmatched, Authentication authentication) {
    String clientKind = servletRequest.getHeader("X-Client-Kind");
    ObservationSource source = "ANDROID".equalsIgnoreCase(clientKind) ? ObservationSource.MOBILE : ObservationSource.WEB;
    return reviewService.confirmLines(viewer(authentication).publicUid(), receiptId, lineIds, source,
        Boolean.TRUE.equals(publishUnmatched));
  }

  public record RematchView(Product product, boolean merged, int votes, int votesRequired) {
  }

  @MutationMapping
  public RematchView rematchReceiptItem(@Argument Long productId, @Argument Long targetId,
      Authentication authentication) {
    ViewerContext viewer = viewer(authentication);
    ReceiptItemRematchService.Result result = rematchService.rematch(viewer.publicUid(), productId, targetId);
    Product product = productRepository.findById(result.productId())
        .map(p -> productOverlayService.applyOverlay(List.of(p), viewer.userId()).getFirst())
        .orElseThrow(() -> new NotFoundException(ErrorCode.PRODUCT_NOT_FOUND));
    return new RematchView(product, result.merged(), result.votes(), result.votesRequired());
  }

  @MutationMapping
  public Receipt markReceiptSeen(@Argument Long id, Authentication authentication) {
    return receiptService.markSeen(viewer(authentication).publicUid(), id);
  }

  @MutationMapping
  public boolean deleteReceipt(@Argument Long id, Authentication authentication) {
    receiptService.delete(viewer(authentication).publicUid(), id);
    return true;
  }

  // --- pole typu Receipt

  @BatchMapping(typeName = "Receipt", field = "lines")
  public Map<Receipt, List<ReceiptLine>> lines(List<Receipt> receipts) {
    Map<Long, List<ReceiptLine>> byReceipt = linesByReceipt(receipts);
    Map<Receipt, List<ReceiptLine>> result = new LinkedHashMap<>();
    receipts.forEach(r -> result.put(r, byReceipt.getOrDefault(r.getId(), List.of())));
    return result;
  }

  @BatchMapping(typeName = "Receipt", field = "lineCounts")
  public Map<Receipt, ReceiptLineCounts> lineCounts(List<Receipt> receipts) {
    Map<Long, List<ReceiptLine>> byReceipt = linesByReceipt(receipts);
    Map<Receipt, ReceiptLineCounts> result = new LinkedHashMap<>();
    for (Receipt r : receipts) {
      List<ReceiptLine> lines = byReceipt.getOrDefault(r.getId(), List.of());
      result.put(r, new ReceiptLineCounts(lines.size(),
          count(lines, ReceiptLineStatus.UNMATCHED), count(lines, ReceiptLineStatus.SUGGESTED),
          count(lines, ReceiptLineStatus.MATCHED), count(lines, ReceiptLineStatus.IGNORED)));
    }
    return result;
  }

  @SchemaMapping(typeName = "Receipt", field = "store")
  public Store store(Receipt receipt, Authentication authentication) {
    return overlaidStore(receipt.getStoreId(), authentication);
  }

  @SchemaMapping(typeName = "Receipt", field = "suggestedStore")
  public Store suggestedStore(Receipt receipt, Authentication authentication) {
    return overlaidStore(receipt.getSuggestedStoreId(), authentication);
  }

  @SchemaMapping(typeName = "Receipt", field = "storeCurrency")
  public String storeCurrency(Receipt receipt) {
    return receipt.getStoreId() == null ? null
        : storeRepository.findById(receipt.getStoreId()).map(currencyResolver::forStore).orElse(null);
  }

  /** Kurz ke dni NÁKUPU v místě obchodu, ne dnešní (docs/lokalizace.md) — jeden pro celou účtenku. */
  @SchemaMapping(typeName = "Receipt", field = "conversion")
  public ReceiptConversion conversion(Receipt receipt, @Argument String country,
      @ContextValue(name = "displayCurrency", required = false) String displayCurrency) {
    String target = displayCurrency != null ? displayCurrency
        : countryResolver.isSupported(country) ? currencyResolver.forCountry(country) : null;
    if (target == null || receipt.getPurchasedAt() == null) {
      return null;
    }
    LocalDate day = receipt.getPurchasedAt()
        .atZoneSameInstant(ReceiptTimezone.forCountry(receipt.getStoreCountryRaw())).toLocalDate();
    return fxRateService.rate(receipt.getCurrency(), target, day)
        .map(rate -> new ReceiptConversion(rate.currency(), rate.value(), rate.rateDate()))
        .orElse(null);
  }

  @SchemaMapping(typeName = "Receipt", field = "imagePaths")
  public List<String> imagePaths(Receipt receipt) {
    return receiptService.images(receipt.getId()).stream()
        .map(i -> "/api/receipts/" + receipt.getId() + "/images/" + i.getSeq())
        .toList();
  }

  /** Stejné pravidlo jako ReceiptRepository.countUnseen — dávkově, seznam účtenek ho chce u každé. */
  @BatchMapping(typeName = "Receipt", field = "unseen")
  public Map<Receipt, Boolean> unseen(List<Receipt> receipts) {
    Map<Long, List<ReceiptLine>> byReceipt = linesByReceipt(receipts);
    Map<Receipt, Boolean> result = new LinkedHashMap<>();
    for (Receipt r : receipts) {
      boolean unseen = r.getProcessedAt() != null && (r.getSeenAt() == null
          || byReceipt.getOrDefault(r.getId(), List.of()).stream()
              .anyMatch(l -> l.getStatus() == ReceiptLineStatus.SUGGESTED && l.getUpdatedAt().isAfter(r.getSeenAt())));
      result.put(r, unseen);
    }
    return result;
  }

  // --- pole typu ReceiptLine

  @SchemaMapping(typeName = "ReceiptLine", field = "priceKind")
  public PriceKind priceKind(ReceiptLine line) {
    return line.getPriceKindGuess();
  }

  /** Dávkově — zaškrtnutí karty je na účtence, ne na řádku. */
  @BatchMapping(typeName = "ReceiptLine", field = "discountPriceKind")
  public Map<ReceiptLine, PriceKind> discountPriceKind(List<ReceiptLine> lines) {
    Map<Long, Boolean> cardByReceipt = new HashMap<>();
    receiptRepository.findAllById(lines.stream().map(ReceiptLine::getReceiptId).distinct().toList())
        .forEach(r -> cardByReceipt.put(r.getId(), r.getLoyaltyCardUsed()));
    Map<ReceiptLine, PriceKind> result = new LinkedHashMap<>();
    // Řádek bez ceny po slevě v mapě chybí — BatchMapping pak pole vrátí jako null.
    for (ReceiptLine line : lines) {
      PriceKind kind = ReceiptReviewService.discountPriceKind(line, cardByReceipt.get(line.getReceiptId()));
      if (kind != null) {
        result.put(line, kind);
      }
    }
    return result;
  }

  /**
   * U spárovaného řádku název zboží z katalogu, jinak čitelný název od workeru. Dosazuje se až
   * při čtení a do řádku se neukládá: po zrušení spárování by tam zůstal cizí název a název
   * z Open Food Facts do {@code core.*} nesmí. Odhad (FUZZY) je jen domněnka, ten název nemění.
   */
  @BatchMapping(typeName = "ReceiptLine", field = "labelDisplay")
  public Map<ReceiptLine, String> labelDisplay(List<ReceiptLine> lines, Authentication authentication) {
    Map<ReceiptLine, Product> products = lineProduct(lines, authentication);
    Map<ReceiptLine, String> result = new LinkedHashMap<>();
    for (ReceiptLine line : lines) {
      Product product = products.get(line);
      boolean guess = line.getMatchSource() == ReceiptMatchSource.FUZZY && line.getStatus() != ReceiptLineStatus.MATCHED;
      boolean named = product != null && !guess && product.getName() != null && !product.getName().isBlank();
      result.put(line, named ? product.getName() : line.getLabelDisplay());
    }
    return result;
  }

  @SchemaMapping(typeName = "ReceiptLine", field = "nonProduct")
  public boolean nonProduct(ReceiptLine line) {
    return lineChecks.isNonProduct(line);
  }

  @SchemaMapping(typeName = "ReceiptLine", field = "suspicious")
  public boolean suspicious(ReceiptLine line) {
    return ReceiptLineChecks.isSuspicious(line);
  }

  @SchemaMapping(typeName = "ReceiptLine", field = "offCandidate")
  public ExternalProductCandidate offCandidate(ReceiptLine line) {
    if (line.getMatchSource() != ReceiptMatchSource.OFF || line.getProductId() != null) {
      return null;
    }
    return matchingService.offCandidate(line).map(candidateFactory::fromOff).orElse(null);
  }

  @BatchMapping(typeName = "ReceiptLine", field = "product")
  public Map<ReceiptLine, Product> lineProduct(List<ReceiptLine> lines, Authentication authentication) {
    Long viewerId = viewer(authentication).userId();
    List<Long> ids = lines.stream().map(ReceiptLine::getProductId).filter(Objects::nonNull).distinct().toList();
    Map<Long, Product> byId = productOverlayService.applyOverlay(productRepository.findAllById(ids), viewerId).stream()
        .collect(Collectors.toMap(Product::getId, Function.identity()));
    Map<ReceiptLine, Product> result = new LinkedHashMap<>();
    lines.forEach(l -> result.put(l, l.getProductId() == null ? null : byId.get(l.getProductId())));
    return result;
  }

  // --- Product.storeLabels (veřejné — označení je katalogový údaj, ne údaj o nákupu)

  @BatchMapping(typeName = "Product", field = "storeLabels")
  public Map<Product, List<ProductStoreLabelView>> storeLabels(List<Product> products) {
    List<Long> ids = products.stream().map(Product::getId).toList();
    List<ProductStoreLabel> labels = labelRepository.findByProductIdInOrderByLastSeenAtDesc(ids).stream()
        .filter(l -> l.getStatus() == ProductAliasStatus.ACTIVE)
        .toList();
    Map<Long, String> chainNames = chainRepository.findAllById(labels.stream().map(ProductStoreLabel::getChainId)
            .filter(Objects::nonNull).distinct().toList()).stream()
        .collect(Collectors.toMap(RetailChain::getId, RetailChain::getName));
    Map<Long, String> storeNames = storeRepository.findAllById(labels.stream().map(ProductStoreLabel::getStoreId)
            .filter(Objects::nonNull).distinct().toList()).stream()
        .collect(Collectors.toMap(Store::getId, Store::getName));
    Map<Long, List<ProductStoreLabelView>> byProduct = labels.stream().collect(Collectors.groupingBy(
        ProductStoreLabel::getProductId,
        Collectors.mapping(l -> new ProductStoreLabelView(l.getLabel(),
            l.getChainId() == null ? null : chainNames.get(l.getChainId()),
            l.getStoreId() == null ? null : storeNames.get(l.getStoreId()),
            l.getLastSeenAt()), Collectors.toList())));
    Map<Product, List<ProductStoreLabelView>> result = new LinkedHashMap<>();
    products.forEach(p -> result.put(p, byProduct.getOrDefault(p.getId(), List.of())));
    return result;
  }

  private Map<Long, List<ReceiptLine>> linesByReceipt(List<Receipt> receipts) {
    return lineRepository.findByReceiptIdInOrderByLineNoAsc(receipts.stream().map(Receipt::getId).toList()).stream()
        .collect(Collectors.groupingBy(ReceiptLine::getReceiptId));
  }

  private static int count(List<ReceiptLine> lines, ReceiptLineStatus status) {
    return (int) lines.stream().filter(l -> l.getStatus() == status).count();
  }

  private Store overlaidStore(Long storeId, Authentication authentication) {
    if (storeId == null) {
      return null;
    }
    Long viewerId = viewer(authentication).userId();
    return storeRepository.findById(storeId).map(s -> storeOverlayService.applyOverlay(s, viewerId)).orElse(null);
  }

  private ViewerContext viewer(Authentication authentication) {
    return viewerContextResolver.resolve(authentication);
  }
}
