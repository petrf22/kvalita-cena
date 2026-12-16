package cz.kvalitacena.controller;

import cz.kvalitacena.config.NoticeProperties;
import cz.kvalitacena.db.entity.NoticeKind;
import cz.kvalitacena.db.entity.NoticeSentiment;
import cz.kvalitacena.db.entity.NoticeStatus;
import cz.kvalitacena.db.entity.Product;
import cz.kvalitacena.db.entity.Receipt;
import cz.kvalitacena.db.entity.ReceiptLine;
import cz.kvalitacena.db.entity.ReceiptLineStatus;
import cz.kvalitacena.db.entity.RetailChain;
import cz.kvalitacena.db.entity.Store;
import cz.kvalitacena.db.repo.ProductRepository;
import cz.kvalitacena.db.repo.ReceiptRepository;
import cz.kvalitacena.db.repo.RetailChainRepository;
import cz.kvalitacena.db.repo.StoreRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.UnauthorizedException;
import cz.kvalitacena.security.ProductVisibility;
import cz.kvalitacena.security.ViewerContext;
import cz.kvalitacena.security.ViewerContextResolver;
import cz.kvalitacena.service.ProductNoticeService;
import cz.kvalitacena.service.ProductNoticeService.LinkInput;
import cz.kvalitacena.service.ProductNoticeService.LinkView;
import cz.kvalitacena.service.ProductNoticeService.NoticeBadge;
import cz.kvalitacena.service.ProductNoticeService.NoticeInput;
import cz.kvalitacena.service.ProductNoticeService.NoticePage;
import cz.kvalitacena.service.ProductNoticeService.NoticeView;
import cz.kvalitacena.service.ProductNoticeService.ListFilter;
import cz.kvalitacena.service.ProductNoticeService.OwnedMatch;
import cz.kvalitacena.service.ProductNoticeService.TranslationInput;
import cz.kvalitacena.db.entity.Category;
import cz.kvalitacena.db.repo.CategoryRepository;
import cz.kvalitacena.service.ProductOverlayService;
import lombok.RequiredArgsConstructor;
import org.springframework.graphql.data.method.annotation.Argument;
import org.springframework.graphql.data.method.annotation.BatchMapping;
import org.springframework.graphql.data.method.annotation.MutationMapping;
import org.springframework.graphql.data.method.annotation.QueryMapping;
import org.springframework.graphql.data.method.annotation.SchemaMapping;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Upozornění ke zboží (docs/upozorneni.md) — veřejné čtení ({@code Product.notices},
 * {@code noticeBadge}, {@code productNotices}, {@code ReceiptLine.notices}) a nástroj
 * moderátora. Autorizace moderátora je predikát v kontroleru jako v
 * {@link ModerationGraphQlController}.
 */
@Controller
@RequiredArgsConstructor
public class NoticeGraphQlController {

  private static final ZoneId ZONE = ZoneId.of("Europe/Prague");

  private final ProductNoticeService noticeService;
  private final ViewerContextResolver viewerContextResolver;
  private final ProductRepository productRepository;
  private final ProductOverlayService productOverlayService;
  private final RetailChainRepository chainRepository;
  private final ReceiptRepository receiptRepository;
  private final StoreRepository storeRepository;
  private final NoticeProperties properties;
  private final CategoryRepository categoryRepository;

  /** GraphQL vstup — ID chodí jako String, service bere Long. */
  public record NoticeLinkGqlInput(Long productId, Long chainId, String lotText, boolean confirmed) {
  }

  public record NoticeGqlInput(Long id, NoticeKind kind, cz.kvalitacena.db.entity.NoticeSeverity severity,
      String title, String body, String sourceUrl, String sourceName, LocalDate sourcePublishedAt,
      LocalDate validFrom, LocalDate validUntil, String moderatorNote, List<NoticeLinkGqlInput> links,
      List<TranslationInput> translations) {
  }

  // --- veřejné

  @QueryMapping
  public NoticePage productNotices(@Argument NoticeKind kind, @Argument NoticeSentiment sentiment,
      @Argument List<String> countries, @Argument List<String> categories,
      @Argument Integer first, @Argument Integer offset) {
    return noticeService.publicList(kind, sentiment, new ListFilter(countries, categories), first, offset);
  }

  /**
   * Upozornění ke zboží přihlášeného uživatele. Anonym dostane chybu UNAUTHORIZED, ne prázdný
   * seznam: prošlý access token request mlčky zanonymizuje (CLAUDE.md, „Prošlý access token") a
   * klient by úspěšné [] vzal jako „nic nového" a posunul čas přečtení přes skutečné nálezy.
   */
  @QueryMapping
  public List<OwnedMatch> myNoticeMatches(@Argument java.time.OffsetDateTime since,
      @Argument List<String> categories, Authentication authentication) {
    ViewerContext viewer = viewerContextResolver.resolve(authentication);
    if (viewer.userId() == null) {
      throw new UnauthorizedException(ErrorCode.NOTICE_MATCHES_REQUIRE_LOGIN);
    }
    return noticeService.ownedMatches(viewer.userId(), since, categories);
  }

  /** Zboží uživatele u nálezu — s osobní vrstvou katalogu a stejnou viditelností jako product(id). */
  @BatchMapping(typeName = "OwnNoticeMatch", field = "product")
  public Map<OwnedMatch, Product> ownMatchProduct(List<OwnedMatch> matches, Authentication authentication) {
    ViewerContext viewer = viewerContextResolver.resolve(authentication);
    List<Product> visible = productRepository.findAllById(matches.stream().map(OwnedMatch::productId).distinct()
            .toList()).stream()
        .filter(p -> ProductVisibility.isVisible(p, viewer))
        .toList();
    Map<Long, Product> byId = productOverlayService.applyOverlay(visible, viewer.userId())
        .stream().collect(Collectors.toMap(Product::getId, Function.identity()));
    Map<OwnedMatch, Product> result = new LinkedHashMap<>();
    matches.forEach(m -> {
      Product product = byId.get(m.productId());
      if (product != null) {
        result.put(m, product);
      }
    });
    return result;
  }

  @BatchMapping(typeName = "ProductNotice", field = "category")
  public Map<NoticeView, Category> noticeCategory(List<NoticeView> notices) {
    return categoriesOf(notices);
  }

  @BatchMapping(typeName = "ModerationNotice", field = "category")
  public Map<NoticeView, Category> moderationNoticeCategory(List<NoticeView> notices) {
    return categoriesOf(notices);
  }

  private Map<NoticeView, Category> categoriesOf(List<NoticeView> notices) {
    Map<Long, Category> byId = categoryRepository.findAllById(notices.stream().map(NoticeView::categoryId)
            .filter(Objects::nonNull).distinct().toList()).stream()
        .collect(Collectors.toMap(Category::getId, Function.identity()));
    Map<NoticeView, Category> result = new LinkedHashMap<>();
    notices.forEach(n -> {
      Category c = n.categoryId() == null ? null : byId.get(n.categoryId());
      if (c != null) {
        result.put(n, c);
      }
    });
    return result;
  }

  @QueryMapping
  public NoticeView productNotice(@Argument Long id) {
    return noticeService.publicDetail(id);
  }

  @BatchMapping(typeName = "Product", field = "notices")
  public Map<Product, List<NoticeView>> productNoticesField(List<Product> products) {
    Map<Long, List<NoticeView>> byProduct = noticeService
        .activeForProducts(products.stream().map(Product::getId).distinct().toList());
    Map<Product, List<NoticeView>> result = new LinkedHashMap<>();
    products.forEach(p -> result.put(p, byProduct.getOrDefault(p.getId(), List.of())));
    return result;
  }

  @BatchMapping(typeName = "Product", field = "noticeBadge")
  public Map<Product, NoticeBadge> noticeBadge(List<Product> products) {
    Map<Long, List<NoticeView>> byProduct = noticeService
        .activeForProducts(products.stream().map(Product::getId).distinct().toList());
    // Zboží bez upozornění v mapě chybí — BatchMapping pak pole vrátí jako null.
    Map<Product, NoticeBadge> result = new LinkedHashMap<>();
    products.forEach(p -> {
      NoticeBadge badge = ProductNoticeService.badgeOf(byProduct.get(p.getId()));
      if (badge != null) {
        result.put(p, badge);
      }
    });
    return result;
  }

  /**
   * Upozornění, která se týkají konkrétního nákupu — datum nákupu a řetězec účtenky
   * (docs/upozorneni.md, „Vazby"). Bez data nákupu se bere datum nahrání účtenky.
   */
  @BatchMapping(typeName = "ReceiptLine", field = "notices")
  public Map<ReceiptLine, List<NoticeView>> receiptLineNotices(List<ReceiptLine> lines) {
    Map<ReceiptLine, List<NoticeView>> result = new LinkedHashMap<>();
    List<Long> productIds = lines.stream().map(NoticeGraphQlController::noticeProductId).filter(Objects::nonNull)
        .distinct().toList();
    Map<Long, List<NoticeView>> byProduct = noticeService.activeForProducts(productIds);
    Map<Long, Receipt> receipts = receiptRepository
        .findAllById(lines.stream().map(ReceiptLine::getReceiptId).distinct().toList()).stream()
        .collect(Collectors.toMap(Receipt::getId, Function.identity()));
    Map<Long, Long> chainByStore = new HashMap<>();
    storeRepository.findAllById(receipts.values().stream().map(Receipt::getStoreId).filter(Objects::nonNull)
            .distinct().toList())
        .forEach(s -> chainByStore.put(s.getId(), chainId(s)));
    for (ReceiptLine line : lines) {
      Long productId = noticeProductId(line);
      List<NoticeView> notices = productId == null ? List.of() : byProduct.getOrDefault(productId, List.of());
      Receipt receipt = receipts.get(line.getReceiptId());
      if (notices.isEmpty() || receipt == null) {
        result.put(line, List.of());
        continue;
      }
      LocalDate purchased = (receipt.getPurchasedAt() != null ? receipt.getPurchasedAt() : receipt.getCreatedAt())
          .atZoneSameInstant(ZONE).toLocalDate();
      Long receiptChain = receipt.getStoreId() == null ? null : chainByStore.get(receipt.getStoreId());
      result.put(line, notices.stream()
          .filter(n -> !purchased.isBefore(n.validFrom().minusDays(properties.getReceiptLookbackDays())))
          .filter(n -> n.links().stream().anyMatch(l -> productId.equals(l.productId())
              && (l.chainId() == null || l.chainId().equals(receiptChain))))
          .toList());
    }
    return result;
  }

  /**
   * Zboží řádku, ke kterému se upozornění ukazují: potvrzený nákup (MATCHED) a návrh serveru
   * (SUGGESTED — uživatel má stažení vidět ještě při kontrole účtenky, ne až po potvrzení).
   * Ignorovaný řádek nikdy: uživatel tím řekl, že párování nesedí, a červený pruh „staženo
   * z prodeje" by se týkal zboží, které nekoupil.
   */
  private static Long noticeProductId(ReceiptLine line) {
    return line.getStatus() == ReceiptLineStatus.MATCHED || line.getStatus() == ReceiptLineStatus.SUGGESTED
        ? line.getProductId() : null;
  }

  private static Long chainId(Store store) {
    RetailChain chain = store.getChain();
    return chain == null ? null : chain.getId();
  }

  /**
   * Zboží ve vazbě — s osobní vrstvou katalogu jako všude jinde (ObservationGraphQlController)
   * a se stejnou viditelností jako {@code product(id)}: skryté nebo zamítnuté zboží se ostatním
   * tváří jako neexistující, vazba pak vrátí {@code product: null}. Moderátor vidí každé — jinak
   * by v editoru zmizela vazba na zboží, které mezitím zamítl, a nešla by odebrat.
   */
  @BatchMapping(typeName = "ProductNoticeLink", field = "product")
  public Map<LinkView, Product> linkProduct(List<LinkView> links, Authentication authentication) {
    ViewerContext viewer = viewerContextResolver.resolve(authentication);
    List<Long> ids = links.stream().map(LinkView::productId).filter(Objects::nonNull).distinct().toList();
    List<Product> visible = productRepository.findAllById(ids).stream()
        .filter(p -> viewer.moderator() || ProductVisibility.isVisible(p, viewer))
        .toList();
    Map<Long, Product> byId = productOverlayService.applyOverlay(visible, viewer.userId())
        .stream().collect(Collectors.toMap(Product::getId, Function.identity()));
    Map<LinkView, Product> result = new LinkedHashMap<>();
    links.forEach(l -> {
      Product product = l.productId() == null ? null : byId.get(l.productId());
      if (product != null) {
        result.put(l, product);
      }
    });
    return result;
  }

  @BatchMapping(typeName = "ProductNoticeLink", field = "chain")
  public Map<LinkView, RetailChain> linkChain(List<LinkView> links) {
    List<Long> ids = links.stream().map(LinkView::chainId).filter(Objects::nonNull).distinct().toList();
    Map<Long, RetailChain> byId = chainRepository.findAllById(ids).stream()
        .collect(Collectors.toMap(RetailChain::getId, Function.identity()));
    Map<LinkView, RetailChain> result = new LinkedHashMap<>();
    links.forEach(l -> {
      RetailChain chain = l.chainId() == null ? null : byId.get(l.chainId());
      if (chain != null) {
        result.put(l, chain);
      }
    });
    return result;
  }

  /** Vazba má zboží bez ohledu na to, jestli ho čtenář vidí — viz {@link #linkProduct}. */
  @SchemaMapping(typeName = "ProductNoticeLink", field = "hasProduct")
  public boolean linkHasProduct(LinkView link) {
    return link.productId() != null;
  }

  @SchemaMapping(typeName = "ProductNoticeLink", field = "confidence")
  public Double linkConfidence(LinkView link) {
    return link.confidence() == null ? null : link.confidence().doubleValue();
  }

  // --- moderátor

  @QueryMapping
  public NoticePage moderationNotices(@Argument NoticeStatus status, @Argument Integer first,
      @Argument Integer offset, @Argument Boolean withSuggestedLinks, Authentication authentication) {
    requireModerator(authentication);
    return noticeService.moderationList(status, Boolean.TRUE.equals(withSuggestedLinks), first, offset);
  }

  @QueryMapping
  public NoticeView moderationNotice(@Argument Long id, Authentication authentication) {
    requireModerator(authentication);
    return noticeService.moderationDetail(id);
  }

  @QueryMapping
  public LocalDate noticeDefaultValidUntil(@Argument NoticeKind kind, @Argument LocalDate validFrom,
      Authentication authentication) {
    requireModerator(authentication);
    return noticeService.defaultValidUntil(kind, validFrom != null ? validFrom : LocalDate.now(ZONE));
  }

  @MutationMapping
  public NoticeView saveNotice(@Argument NoticeGqlInput input, Authentication authentication) {
    requireModerator(authentication);
    List<LinkInput> links = input.links() == null ? List.of() : input.links().stream()
        .map(l -> new LinkInput(l.productId(), l.chainId(), l.lotText(), l.confirmed())).toList();
    return noticeService.save(new NoticeInput(input.id(), input.kind(), input.severity(), input.title(),
        input.body(), input.sourceUrl(), input.sourceName(), input.sourcePublishedAt(), input.validFrom(),
        input.validUntil(), input.moderatorNote(), links, input.translations()));
  }

  @MutationMapping
  public NoticeView publishNotice(@Argument Long id, Authentication authentication) {
    return noticeService.publish(id, requireModerator(authentication));
  }

  @MutationMapping
  public NoticeView rejectNotice(@Argument Long id, Authentication authentication) {
    requireModerator(authentication);
    return noticeService.reject(id);
  }

  @MutationMapping
  public NoticeView withdrawNotice(@Argument Long id, @Argument String reason, Authentication authentication) {
    requireModerator(authentication);
    return noticeService.withdraw(id, reason);
  }

  private Long requireModerator(Authentication authentication) {
    ViewerContext viewer = viewerContextResolver.resolve(authentication);
    if (!viewer.moderator()) {
      throw new UnauthorizedException(ErrorCode.MODERATION_REQUIRES_ROLE);
    }
    return viewer.userId();
  }
}
