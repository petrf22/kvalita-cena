package cz.kvalitacena.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import cz.kvalitacena.config.LeafletProperties;
import cz.kvalitacena.controller.LeafletBbox;
import cz.kvalitacena.controller.LeafletCandidateView;
import cz.kvalitacena.controller.LeafletDetailView;
import cz.kvalitacena.controller.LeafletHeaderInput;
import cz.kvalitacena.controller.LeafletItemInput;
import cz.kvalitacena.controller.LeafletItemView;
import cz.kvalitacena.controller.LeafletPageResult;
import cz.kvalitacena.controller.LeafletPageView;
import cz.kvalitacena.controller.LeafletSummaryView;
import cz.kvalitacena.db.entity.AnnouncementStatus;
import cz.kvalitacena.db.entity.Category;
import cz.kvalitacena.db.entity.Leaflet;
import cz.kvalitacena.db.entity.LeafletItem;
import cz.kvalitacena.db.entity.LeafletItemStatus;
import cz.kvalitacena.db.entity.LeafletStatus;
import cz.kvalitacena.db.entity.NetContentUom;
import cz.kvalitacena.db.entity.PriceAnnouncement;
import cz.kvalitacena.db.entity.PriceKind;
import cz.kvalitacena.db.entity.QuantityBasis;
import cz.kvalitacena.db.entity.Product;
import cz.kvalitacena.db.entity.RetailChain;
import cz.kvalitacena.db.repo.CategoryRepository;
import cz.kvalitacena.db.repo.LeafletItemRepository;
import cz.kvalitacena.db.repo.LeafletPageRepository;
import cz.kvalitacena.db.repo.LeafletRepository;
import cz.kvalitacena.db.repo.PriceAnnouncementRepository;
import cz.kvalitacena.db.repo.ProductRepository;
import cz.kvalitacena.db.repo.RetailChainRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.NotFoundException;
import cz.kvalitacena.exception.ValidationException;
import lombok.RequiredArgsConstructor;
import org.hibernate.Hibernate;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Moderace akčních letáků na webu (docs/letaky.md, „Moderace"): seznam, detail, úpravy
 * položek a hlavičky, zamítnutí. Zveřejnění je zvlášť v {@link LeafletApprovalService}.
 * Volá se jen po kontrole role moderátora v controlleru.
 */
@Service
@RequiredArgsConstructor
public class LeafletModerationService {

  private static final BigDecimal MAX_AMOUNT = new BigDecimal("99999999.99");
  private static final BigDecimal MAX_NET_CONTENT = new BigDecimal("1000000");

  private final LeafletRepository leafletRepository;
  private final LeafletItemRepository itemRepository;
  private final LeafletPageRepository pageRepository;
  private final RetailChainRepository chainRepository;
  private final CategoryRepository categoryRepository;
  private final ProductRepository productRepository;
  private final PriceAnnouncementRepository announcementRepository;
  private final ProductOverlayService productOverlayService;
  private final ProductScopeService productScopeService;
  private final CurrencyResolver currencyResolver;
  private final LeafletService leafletService;
  private final LeafletProperties properties;
  private final ObjectMapper objectMapper = new ObjectMapper();

  @Transactional(readOnly = true)
  public LeafletPageResult list(LeafletStatus status, Integer first, Integer offset) {
    int size = Math.max(1, Math.min(first == null ? 20 : first, 100));
    int from = Math.max(0, offset == null ? 0 : offset);
    List<Leaflet> leaflets = leafletRepository.findPage(status, PageRequest.of(from / size, size));
    Map<Long, Map<LeafletItemStatus, Long>> counts = new HashMap<>();
    if (!leaflets.isEmpty()) {
      for (Object[] row : itemRepository.countByLeafletIdsGrouped(leaflets.stream().map(Leaflet::getId).toList())) {
        counts.computeIfAbsent((Long) row[0], k -> new HashMap<>()).put((LeafletItemStatus) row[1], (Long) row[2]);
      }
    }
    List<LeafletSummaryView> items = leaflets.stream().map(l -> {
      Map<LeafletItemStatus, Long> c = counts.getOrDefault(l.getId(), Map.of());
      int total = (int) c.values().stream().mapToLong(Long::longValue).sum();
      return new LeafletSummaryView(l.getId(), initialized(l.getChain()), l.getTitle(), l.getValidFrom(), l.getValidTo(),
          l.getStatus(), l.getPageCount(), total, c.getOrDefault(LeafletItemStatus.PENDING, 0L).intValue(),
          c.getOrDefault(LeafletItemStatus.APPROVED, 0L).intValue(),
          l.getSource() == null ? null : l.getSource().getName(), l.getOriginalName(), l.getCreatedAt(),
          l.getLastError());
    }).toList();
    return new LeafletPageResult(items, (int) leafletRepository.countByStatusOrAll(status));
  }

  @Transactional(readOnly = true)
  public LeafletDetailView detail(Long id, Long viewerId) {
    Leaflet leaflet = leafletRepository.findById(id)
        .orElseThrow(() -> new NotFoundException(ErrorCode.LEAFLET_NOT_FOUND));
    return toDetail(leaflet, viewerId);
  }

  @Transactional
  public LeafletDetailView updateHeader(Long id, LeafletHeaderInput input, Long viewerId) {
    Leaflet leaflet = requireEditable(id);
    Long oldChainId = leaflet.getChain() == null ? null : leaflet.getChain().getId();
    RetailChain chain = input.chainId() == null ? null : chainRepository.findById(input.chainId())
        .orElseThrow(() -> new NotFoundException(ErrorCode.CHAIN_NOT_FOUND));
    if (input.validFrom() != null && input.validTo() != null && input.validFrom().isAfter(input.validTo())) {
      throw new ValidationException(ErrorCode.LEAFLET_HEADER_INCOMPLETE);
    }
    leaflet.setChain(chain);
    leaflet.setTitle(trimTo(input.title(), 200));
    leaflet.setValidFrom(input.validFrom());
    leaflet.setValidTo(input.validTo());
    Long newChainId = chain == null ? null : chain.getId();
    if (!java.util.Objects.equals(oldChainId, newChainId)) {
      // Jiný řetězec = jiný rozsah bezkódového zboží; kandidáti nerozhodnutých položek se
      // dohledají znovu (zvolené zboží moderátora zůstává — může být globální).
      for (LeafletItem item : itemRepository.findByLeafletIdOrderByPageNoAscSeqAsc(id)) {
        if (item.getStatus() == LeafletItemStatus.PENDING) {
          item.setCandidates(leafletService.candidatesJson(item.getName(), newChainId));
        }
      }
    }
    return toDetail(leaflet, viewerId);
  }

  @Transactional
  public LeafletItemView updateItem(Long itemId, LeafletItemInput input, Long viewerId) {
    LeafletItem item = itemRepository.findById(itemId)
        .orElseThrow(() -> new NotFoundException(ErrorCode.LEAFLET_ITEM_NOT_FOUND));
    Leaflet leaflet = requireEditable(item.getLeafletId());
    String oldName = item.getName();
    apply(item, input, leaflet);
    if (!java.util.Objects.equals(oldName, item.getName())) {
      item.setCandidates(leafletService.candidatesJson(item.getName(), chainId(leaflet)));
    }
    item.setEditedAt(OffsetDateTime.now());
    return toItemViews(List.of(item), viewerId).getFirst();
  }

  @Transactional
  public LeafletItemView addItem(Long leafletId, LeafletItemInput input, Long viewerId) {
    Leaflet leaflet = requireEditable(leafletId);
    LeafletItem item = LeafletItem.builder()
        .leafletId(leafletId)
        .seq(itemRepository.maxSeq(leafletId) + 1)
        .pageNo(1)
        .build();
    apply(item, input, leaflet);
    item.setCandidates(leafletService.candidatesJson(item.getName(), chainId(leaflet)));
    item.setEditedAt(OffsetDateTime.now());
    item = itemRepository.save(item);
    return toItemViews(List.of(item), viewerId).getFirst();
  }

  /** Hromadně schválit/přeskočit/vrátit — schválení se ověří až při schválení letáku. */
  @Transactional
  public List<LeafletItemView> setItemsStatus(Collection<Long> ids, LeafletItemStatus status, Long viewerId) {
    List<LeafletItem> items = itemRepository.findAllById(ids);
    Set<Long> leafletIds = items.stream().map(LeafletItem::getLeafletId).collect(Collectors.toSet());
    leafletIds.forEach(this::requireEditable);
    for (LeafletItem item : items) {
      item.setStatus(status);
      item.setEditedAt(OffsetDateTime.now());
    }
    items.sort((a, b) -> a.getPageNo() != b.getPageNo() ? Integer.compare(a.getPageNo(), b.getPageNo())
        : Integer.compare(a.getSeq(), b.getSeq()));
    return toItemViews(items, viewerId);
  }

  @Transactional
  public LeafletDetailView reject(Long id, String reason, Long moderatorId) {
    String trimmed = trimTo(reason, 500);
    if (trimmed == null) {
      throw new ValidationException(ErrorCode.LEAFLET_REASON_REQUIRED);
    }
    Leaflet leaflet = leafletRepository.findForUpdateById(id)
        .orElseThrow(() -> new NotFoundException(ErrorCode.LEAFLET_NOT_FOUND));
    if (leaflet.getStatus() != LeafletStatus.RECOGNIZED && leaflet.getStatus() != LeafletStatus.FAILED
        && leaflet.getStatus() != LeafletStatus.QUEUED) {
      throw new ValidationException(ErrorCode.LEAFLET_STATE_INVALID);
    }
    leaflet.setStatus(LeafletStatus.REJECTED);
    leaflet.setRejectReason(trimmed);
    leaflet.setDecidedByUserId(moderatorId);
    leaflet.setDecidedAt(OffsetDateTime.now());
    leaflet.setLeaseUntil(null);
    return toDetail(leaflet, moderatorId);
  }

  /**
   * Selhaný nebo rozpoznaný leták znovu k rozpoznání — úpravy moderátora se zahodí. U rozpoznaného
   * chce moderátor nové čtení, uložená přečtení stránek se proto smažou. U selhaného zůstanou
   * a model dočte jen chybějící stránky; po odmítnutém výsledku je smazal už
   * {@link LeafletService#fail} (docs/letaky.md, „Co se čte jen jednou").
   */
  @Transactional
  public LeafletDetailView requeue(Long id, Long moderatorId) {
    Leaflet leaflet = leafletRepository.findForUpdateById(id)
        .orElseThrow(() -> new NotFoundException(ErrorCode.LEAFLET_NOT_FOUND));
    if ((leaflet.getStatus() != LeafletStatus.FAILED && leaflet.getStatus() != LeafletStatus.RECOGNIZED)
        || leaflet.getFileStorageKey() == null) {
      throw new ValidationException(ErrorCode.LEAFLET_STATE_INVALID);
    }
    if (leaflet.getStatus() == LeafletStatus.RECOGNIZED) {
      pageRepository.deleteReadings(id);
    }
    itemRepository.deleteByLeafletId(id);
    leaflet.setStatus(LeafletStatus.QUEUED);
    leaflet.setAttempts((short) 0);
    leaflet.setLeaseUntil(null);
    leaflet.setLastError(null);
    leaflet.setEnqueuedAt(OffsetDateTime.now());
    return toDetail(leaflet, moderatorId);
  }

  @Transactional
  public void withdrawAnnouncement(Long announcementId, String reason) {
    String trimmed = trimTo(reason, 500);
    if (trimmed == null) {
      throw new ValidationException(ErrorCode.LEAFLET_REASON_REQUIRED);
    }
    PriceAnnouncement announcement = announcementRepository.findById(announcementId)
        .orElseThrow(() -> new NotFoundException(ErrorCode.ANNOUNCEMENT_NOT_FOUND));
    if (announcement.getStatus() == AnnouncementStatus.WITHDRAWN) return;
    announcement.setStatus(AnnouncementStatus.WITHDRAWN);
    announcement.setWithdrawnReason(trimmed);
    announcement.setWithdrawnAt(OffsetDateTime.now());
  }

  // --- pomocné

  private Leaflet requireEditable(Long id) {
    Leaflet leaflet = leafletRepository.findForUpdateById(id)
        .orElseThrow(() -> new NotFoundException(ErrorCode.LEAFLET_NOT_FOUND));
    if (leaflet.getStatus() != LeafletStatus.RECOGNIZED) {
      throw new ValidationException(ErrorCode.LEAFLET_STATE_INVALID);
    }
    return leaflet;
  }

  /** Validace jako při zápisu ceny: gramáž jen jako dvojice, MULTIBUY s počtem a součtem. */
  private void apply(LeafletItem item, LeafletItemInput in, Leaflet leaflet) {
    String label = String.valueOf(item.getSeq());
    item.setName(trimTo(in.name(), 200));
    item.setBrand(trimTo(in.brand(), 120));
    boolean variableWeight = Boolean.TRUE.equals(in.variableWeight());
    item.setVariableWeight(variableWeight);
    // Váhové zboží nemá gramáž, základ ceny (kg/l) se proto posílá zvlášť a je povinný.
    if (variableWeight && in.quantityBasis() != QuantityBasis.PER_KG && in.quantityBasis() != QuantityBasis.PER_L) {
      throw new ValidationException(ErrorCode.LEAFLET_ITEM_INCOMPLETE, label);
    }
    item.setQuantityBasis(variableWeight ? in.quantityBasis() : null);
    NetContentUom uom = in.netContentUom() == NetContentUom.PCS ? null : in.netContentUom();
    BigDecimal content = in.netContentValue();
    if ((content == null) != (uom == null) || (content != null
        && (content.signum() <= 0 || content.compareTo(MAX_NET_CONTENT) > 0))) {
      throw new ValidationException(ErrorCode.LEAFLET_ITEM_INCOMPLETE, label);
    }
    item.setNetContentValue(content == null ? null : content.setScale(3, RoundingMode.HALF_UP));
    item.setNetContentUom(uom);
    item.setPriceAmount(amount(in.priceAmount(), label));
    item.setRegularPrice(amount(in.regularPrice(), label));
    PriceKind kind = in.priceKind() == null ? PriceKind.PROMO : in.priceKind();
    if (kind != PriceKind.PROMO && kind != PriceKind.CLUB_CARD && kind != PriceKind.MULTIBUY) {
      throw new ValidationException(ErrorCode.LEAFLET_ITEM_INCOMPLETE, label);
    }
    item.setPriceKind(kind);
    if (kind == PriceKind.MULTIBUY) {
      if (in.multibuyQty() == null || in.multibuyQty() < 2 || in.multibuyQty() > 99 || in.multibuyTotal() == null) {
        throw new ValidationException(ErrorCode.LEAFLET_ITEM_INCOMPLETE, label);
      }
      item.setMultibuyQty(in.multibuyQty());
      item.setMultibuyTotal(amount(in.multibuyTotal(), label));
    } else {
      item.setMultibuyQty(null);
      item.setMultibuyTotal(null);
    }
    if (in.validFrom() != null && in.validTo() != null && in.validFrom().isAfter(in.validTo())) {
      throw new ValidationException(ErrorCode.LEAFLET_ITEM_INCOMPLETE, label);
    }
    item.setValidFrom(in.validFrom());
    item.setValidTo(in.validTo());
    if (in.productId() != null) {
      Product product = productRepository.findById(in.productId())
          .orElseThrow(() -> new NotFoundException(ErrorCode.PRODUCT_NOT_FOUND));
      Product resolved = product;
      while (resolved.getMergedInto() != null) {
        resolved = resolved.getMergedInto();
      }
      // Hned při výběru, ať moderátor nečeká na chybu až při schválení (to kontroluje znovu —
      // řetězec v hlavičce se mohl mezitím změnit).
      if (leaflet.getChain() != null && !productScopeService.isAvailableInChain(resolved, leaflet.getChain())) {
        throw new ValidationException(ErrorCode.LEAFLET_ITEM_PRODUCT_SCOPE, label);
      }
      item.setProductId(product.getId());
      item.setCreateProduct(false);
    } else {
      item.setProductId(null);
      item.setCreateProduct(Boolean.TRUE.equals(in.createProduct()));
    }
    if (in.categoryId() != null) {
      categoryRepository.findById(in.categoryId())
          .orElseThrow(() -> new NotFoundException(ErrorCode.CATEGORY_NOT_FOUND));
    }
    item.setCategoryId(in.categoryId());
    if (in.pageNo() != null && in.pageNo() >= 1 && (leaflet.getPageCount() == 0 || in.pageNo() <= leaflet.getPageCount())) {
      item.setPageNo(in.pageNo());
    }
    if (in.bbox() != null) {
      LeafletBbox b = in.bbox();
      double x = clamp(b.x());
      double y = clamp(b.y());
      double w = Math.min(clamp(b.w()), 1 - x);
      double h = Math.min(clamp(b.h()), 1 - y);
      if (w > 0 && h > 0) {
        item.setBboxX(scale5(x));
        item.setBboxY(scale5(y));
        item.setBboxW(scale5(w));
        item.setBboxH(scale5(h));
      }
    }
  }

  private static BigDecimal amount(BigDecimal value, String label) {
    if (value == null) return null;
    if (value.signum() <= 0 || value.compareTo(MAX_AMOUNT) > 0) {
      throw new ValidationException(ErrorCode.LEAFLET_ITEM_INCOMPLETE, label);
    }
    return value.setScale(2, RoundingMode.HALF_UP);
  }

  LeafletDetailView toDetail(Leaflet leaflet, Long viewerId) {
    // ?v= je id řádku stránky: nové rozpoznání (requeue) nahraje stránky znovu jako nové řádky,
    // takže web, který drží obrázky podle URL, nenechá nové výřezy nad starým obrázkem
    // (.claude/rules/letaky.md, bbox k vyrenderované stránce). Endpoint parametr ignoruje.
    List<LeafletPageView> pages = pageRepository.findByLeafletIdOrderByPageNoAsc(leaflet.getId()).stream()
        .map(p -> new LeafletPageView(p.getPageNo(), p.getWidth(), p.getHeight(),
            p.getStorageKey() == null ? null
                : "/api/leaflets/" + leaflet.getId() + "/pages/" + p.getPageNo() + "?v=" + p.getId()))
        .toList();
    List<LeafletItemView> items = toItemViews(itemRepository.findByLeafletIdOrderByPageNoAscSeqAsc(leaflet.getId()), viewerId);
    RetailChain chain = initialized(leaflet.getChain());
    return new LeafletDetailView(leaflet.getId(), chain, leaflet.getCountry(), leaflet.getTitle(), leaflet.getValidFrom(),
        leaflet.getValidTo(), leaflet.getStatus(),
        currencyResolver.forCountry(chain == null ? leaflet.getCountry() : chain.getCountry()),
        pages, items, leaflet.getSource() == null ? null : leaflet.getSource().getName(), leaflet.getOriginalName(),
        leaflet.getOriginalUrl(), leaflet.getCreatedAt(), leaflet.getProcessedAt(), leaflet.getRejectReason(),
        leaflet.getLastError(), leaflet.getAttempts());
  }

  private record Candidate(long productId, double score) {
  }

  private List<LeafletItemView> toItemViews(List<LeafletItem> items, Long viewerId) {
    Map<Long, List<Candidate>> candidates = new HashMap<>();
    Set<Long> productIds = new LinkedHashSet<>();
    Set<Long> categoryIds = new HashSet<>();
    for (LeafletItem item : items) {
      List<Candidate> list = parseCandidates(item.getCandidates());
      candidates.put(item.getId(), list);
      list.forEach(c -> productIds.add(c.productId()));
      if (item.getProductId() != null) productIds.add(item.getProductId());
      if (item.getCategoryId() != null) categoryIds.add(item.getCategoryId());
    }
    Map<Long, Product> products = productIds.isEmpty() ? Map.of()
        : productOverlayService.applyOverlay(productRepository.findWithBrandAndCategoryByIdIn(productIds), viewerId)
            .stream().collect(Collectors.toMap(Product::getId, Function.identity(), (a, b) -> a));
    Map<Long, Category> categories = categoryIds.isEmpty() ? Map.of()
        : categoryRepository.findAllById(categoryIds).stream().collect(Collectors.toMap(Category::getId, Function.identity()));
    return items.stream().map(item -> new LeafletItemView(item.getId(), item.getPageNo(), item.getSeq(),
        item.getBboxX() == null ? null : new LeafletBbox(item.getBboxX().doubleValue(), item.getBboxY().doubleValue(),
            item.getBboxW().doubleValue(), item.getBboxH().doubleValue()),
        item.getRawText(), item.getName(), item.getBrand(), item.getNetContentValue(), item.getNetContentUom(),
        item.isVariableWeight(), item.getPriceAmount(), item.getRegularPrice(), item.getPriceKind(),
        item.getMultibuyQty(), item.getMultibuyTotal(), item.getValidFrom(), item.getValidTo(),
        item.getConfidence() == null ? null : item.getConfidence().doubleValue(),
        candidates.getOrDefault(item.getId(), List.of()).stream()
            .filter(c -> products.containsKey(c.productId()))
            .map(c -> new LeafletCandidateView(products.get(c.productId()), c.score()))
            .toList(),
        item.getProductId() == null ? null : products.get(item.getProductId()),
        item.isCreateProduct(), item.getCategoryId() == null ? null : categories.get(item.getCategoryId()),
        item.getStatus(), item.getAnnouncementId(), item.getQuantityBasis())).toList();
  }

  private List<Candidate> parseCandidates(String json) {
    if (json == null || json.isBlank()) return List.of();
    try {
      List<Map<String, Object>> raw = objectMapper.readValue(json, new TypeReference<>() { });
      return raw.stream()
          .filter(m -> m.get("productId") instanceof Number && m.get("score") instanceof Number)
          .map(m -> new Candidate(((Number) m.get("productId")).longValue(), ((Number) m.get("score")).doubleValue()))
          .toList();
    } catch (Exception e) {
      return List.of();
    }
  }

  private static Long chainId(Leaflet leaflet) {
    return leaflet.getChain() == null ? null : leaflet.getChain().getId();
  }

  private static RetailChain initialized(RetailChain chain) {
    if (chain != null) Hibernate.initialize(chain);
    return chain;
  }

  private static double clamp(double v) {
    return Double.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
  }

  private static BigDecimal scale5(double v) {
    return BigDecimal.valueOf(v).setScale(5, RoundingMode.HALF_UP);
  }

  static String trimTo(String s, int max) {
    if (s == null || s.isBlank()) return null;
    String t = s.trim();
    return t.length() <= max ? t : t.substring(0, max).trim();
  }
}
