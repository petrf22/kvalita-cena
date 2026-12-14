package cz.kvalitacena.service;

import cz.kvalitacena.config.NoticeProperties;
import cz.kvalitacena.db.entity.NoticeKind;
import cz.kvalitacena.db.entity.NoticeLinkStatus;
import cz.kvalitacena.db.entity.NoticeOrigin;
import cz.kvalitacena.db.entity.NoticeSentiment;
import cz.kvalitacena.db.entity.NoticeSeverity;
import cz.kvalitacena.db.entity.NoticeStatus;
import cz.kvalitacena.db.entity.Product;
import cz.kvalitacena.db.entity.ProductNotice;
import cz.kvalitacena.db.entity.ProductNoticeLink;
import cz.kvalitacena.db.entity.ProductStatus;
import cz.kvalitacena.db.repo.ProductNoticeLinkRepository;
import cz.kvalitacena.db.repo.ProductNoticeRepository;
import cz.kvalitacena.db.repo.ProductRepository;
import cz.kvalitacena.db.repo.RetailChainRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.NotFoundException;
import cz.kvalitacena.exception.ValidationException;
import cz.kvalitacena.security.ProductVisibility;
import cz.kvalitacena.security.ViewerContext;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.net.URI;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Upozornění ke zboží (docs/upozorneni.md) — veřejné čtení a práce moderátora. Zveřejňuje
 * výhradně moderátor; nepotvrzené vazby se při zveřejnění mažou, takže veřejně jsou vidět jen
 * vazby, které potvrdil člověk („AI nerozhoduje", docs/ai.md).
 */
@Service
@RequiredArgsConstructor
public class ProductNoticeService {

  public static final int MAX_TITLE = 120;
  public static final int MAX_BODY = 800;
  /** Délka core.product_notice_link.lot_text — delší šarže se odmítne, neořezává. */
  static final int MAX_LOT = 300;
  private static final int MAX_SOURCE_NAME = 200;
  private static final int MAX_SOURCE_URL = 1000;
  private static final int MAX_NOTE = 2000;
  private static final int MAX_REASON = 500;
  private static final int MAX_PAGE = 100;
  /** Kalendářní „dnes" pro platnost — appka vznikla pro český trh, platnost je datum, ne okamžik. */
  static final ZoneId ZONE = ZoneId.of("Europe/Prague");

  private final ProductNoticeRepository noticeRepository;
  private final ProductNoticeLinkRepository linkRepository;
  private final ProductRepository productRepository;
  private final RetailChainRepository chainRepository;
  private final NoticeProperties properties;

  /** Pohled na upozornění — týž record nese GraphQL typ ProductNotice i ModerationNotice. */
  public record NoticeView(Long id, NoticeKind kind, NoticeSentiment sentiment, NoticeSeverity severity,
      NoticeStatus status, NoticeOrigin origin, String lang, String title, String body, String sourceUrl,
      String sourceName, LocalDate sourcePublishedAt, LocalDate validFrom, LocalDate validUntil,
      String moderatorNote, OffsetDateTime createdAt, OffsetDateTime updatedAt, OffsetDateTime publishedAt,
      OffsetDateTime withdrawnAt, String withdrawReason, List<LinkView> links) {
  }

  public record LinkView(Long id, Long productId, Long chainId, String lotText, NoticeLinkStatus status,
      BigDecimal confidence, String reason) {
  }

  public record NoticeBadge(NoticeSentiment sentiment, NoticeSeverity severity) {
  }

  public record NoticePage(List<NoticeView> items, int totalCount, boolean hasMore) {
  }

  /** Vstup editoru moderátora (GraphQL NoticeInput). */
  public record NoticeInput(Long id, NoticeKind kind, NoticeSeverity severity, String title, String body,
      String sourceUrl, String sourceName, LocalDate sourcePublishedAt, LocalDate validFrom, LocalDate validUntil,
      String moderatorNote, List<LinkInput> links) {
  }

  public record LinkInput(Long productId, Long chainId, String lotText, boolean confirmed) {
  }

  // --- veřejné čtení

  /** Aktivní upozornění po zboží — jen potvrzené vazby (Product.notices dávkově). */
  @Transactional(readOnly = true)
  public Map<Long, List<NoticeView>> activeForProducts(Collection<Long> productIds) {
    Map<Long, List<NoticeView>> result = new HashMap<>();
    if (productIds.isEmpty()) {
      return result;
    }
    List<NoticeView> views = toViews(noticeRepository.findActiveForProducts(productIds, today()), true);
    Set<Long> wanted = new HashSet<>(productIds);
    for (NoticeView view : views) {
      view.links().stream().map(LinkView::productId).filter(wanted::contains).distinct()
          .forEach(productId -> result.computeIfAbsent(productId, k -> new ArrayList<>()).add(view));
    }
    result.values().forEach(list -> list.sort(PUBLIC_ORDER));
    return result;
  }

  /** Nejzávažnější aktivní upozornění zboží pro ikonku — negativní má přednost před pozitivním. */
  public static NoticeBadge badgeOf(List<NoticeView> notices) {
    if (notices == null || notices.isEmpty()) {
      return null;
    }
    NoticeView top = notices.stream().min(PUBLIC_ORDER).orElseThrow();
    return new NoticeBadge(top.sentiment(), top.severity());
  }

  /**
   * Pořadí na detailu: HIGH napřed, pak negativní před pozitivním, pak nejnovější. Uživatel musí
   * vidět stažení z prodeje dřív než starší ocenění.
   */
  static final Comparator<NoticeView> PUBLIC_ORDER = Comparator
      .comparing((NoticeView n) -> n.severity() != NoticeSeverity.HIGH)
      .thenComparing(n -> n.sentiment() != NoticeSentiment.NEGATIVE)
      .thenComparing(NoticeView::publishedAt, Comparator.nullsLast(Comparator.reverseOrder()));

  @Transactional(readOnly = true)
  public NoticePage publicList(NoticeKind kind, NoticeSentiment sentiment, Integer first, Integer offset) {
    int size = Math.clamp(first == null ? 20 : first, 1, MAX_PAGE);
    int from = Math.max(offset == null ? 0 : offset, 0);
    String kindName = kind == null ? null : kind.name();
    String sentimentName = sentiment == null ? null : sentiment.name();
    LocalDate today = today();
    List<NoticeView> items = toViews(noticeRepository.findActivePage(kindName, sentimentName, today, size, from), true);
    long total = noticeRepository.countActive(kindName, sentimentName, today);
    return new NoticePage(items, (int) total, from + items.size() < total);
  }

  /** Jedno veřejné upozornění — mimo platnost nebo nezveřejněné se chová jako neexistující. */
  @Transactional(readOnly = true)
  public NoticeView publicDetail(Long id) {
    ProductNotice notice = noticeRepository.findById(id).filter(n -> isActive(n, today()))
        .orElseThrow(() -> new NotFoundException(ErrorCode.NOTICE_NOT_FOUND));
    return toViews(List.of(notice), true).getFirst();
  }

  private boolean isExpired(LocalDate validUntil) {
    return validUntil != null && validUntil.isBefore(today());
  }

  static boolean isActive(ProductNotice n, LocalDate today) {
    return n.getStatus() == NoticeStatus.PUBLISHED && !n.getValidFrom().isAfter(today)
        && (n.getValidUntil() == null || !n.getValidUntil().isBefore(today));
  }

  // --- moderátor

  @Transactional(readOnly = true)
  public NoticePage moderationList(NoticeStatus status, Integer first, Integer offset) {
    int size = Math.clamp(first == null ? 20 : first, 1, MAX_PAGE);
    int from = Math.max(offset == null ? 0 : offset, 0);
    NoticeStatus effective = status == null ? NoticeStatus.DRAFT : status;
    List<NoticeView> items = toViews(noticeRepository.findByStatusPage(effective.name(), size, from), false);
    long total = noticeRepository.countByStatus(effective);
    return new NoticePage(items, (int) total, from + items.size() < total);
  }

  @Transactional(readOnly = true)
  public NoticeView moderationDetail(Long id) {
    return toViews(List.of(find(id)), false).getFirst();
  }

  /**
   * Založí nebo upraví upozornění (návrh i zveřejněné — oprava textu nesmí vyžadovat stažení).
   * Vazby se nahradí celé; u vazby, která zůstala, se zachová jistota a důvod od agenta.
   */
  @Transactional
  public NoticeView save(NoticeInput input) {
    ProductNotice notice;
    OffsetDateTime now = OffsetDateTime.now();
    if (input.id() == null) {
      notice = ProductNotice.builder()
          .status(NoticeStatus.DRAFT)
          .origin(NoticeOrigin.MODERATOR)
          .lang("cs")
          .country("CZ")
          .createdAt(now)
          .build();
    } else {
      notice = findForUpdate(input.id());
      if (notice.getStatus() == NoticeStatus.REJECTED || notice.getStatus() == NoticeStatus.WITHDRAWN) {
        throw new ValidationException(ErrorCode.NOTICE_STATE_INVALID);
      }
    }
    NoticeKind kind = Objects.requireNonNull(input.kind());
    notice.setKind(kind);
    notice.setSentiment(kind.sentiment());
    notice.setSeverity(input.severity() == null ? NoticeSeverity.INFO : input.severity());
    notice.setTitle(trimToEmpty(input.title()));
    notice.setBody(trimToEmpty(input.body()));
    notice.setSourceUrl(blankToNull(input.sourceUrl()));
    notice.setSourceName(truncate(blankToNull(input.sourceName()), MAX_SOURCE_NAME));
    notice.setSourcePublishedAt(input.sourcePublishedAt());
    LocalDate validFrom = input.validFrom() != null ? input.validFrom()
        : notice.getValidFrom() != null ? notice.getValidFrom() : today();
    // Začátek platnosti v budoucnu by zveřejněné upozornění stejně tiše schoval (isActive) —
    // až do toho dne, a moderace by mezitím ukazovala PUBLISHED. Nezměněné datum projde.
    if (notice.getStatus() == NoticeStatus.PUBLISHED && validFrom.isAfter(today())
        && !validFrom.equals(notice.getValidFrom())) {
      throw new ValidationException(ErrorCode.NOTICE_VALIDITY_NOT_STARTED);
    }
    notice.setValidFrom(validFrom);
    // U zveřejněného by konec platnosti v minulosti tiše schoval upozornění uživatelům, zatímco
    // moderace by dál ukazovala PUBLISHED — stejná past jako u publish(). Na ukončení je
    // withdrawNotice. Nezměněné datum projde, ať jde opravit text u už propadlého.
    if (notice.getStatus() == NoticeStatus.PUBLISHED && isExpired(input.validUntil())
        && !Objects.equals(input.validUntil(), notice.getValidUntil())) {
      throw new ValidationException(ErrorCode.NOTICE_VALIDITY_EXPIRED);
    }
    notice.setValidUntil(input.validUntil());
    notice.setModeratorNote(truncate(blankToNull(input.moderatorNote()), MAX_NOTE));
    notice.setUpdatedAt(now);
    validateContent(notice, notice.getStatus() == NoticeStatus.PUBLISHED);
    noticeRepository.save(notice);
    Set<String> confirmedBefore = notice.getId() == null ? Set.of() : confirmedLinkKeys(notice.getId());
    replaceLinks(notice.getId(), input.links() == null ? List.of() : input.links());
    if (notice.getStatus() == NoticeStatus.PUBLISHED) {
      // Nezměněné potvrzené vazby se znovu nekontrolují — zboží mohl moderátor mezitím zamítnout
      // nebo skrýt, a oprava překlepu by pak neprošla. Změněné musí obstát jako při zveřejnění.
      if (!confirmedBefore.equals(confirmedLinkKeys(notice.getId()))) {
        requireConfirmedLink(notice.getId());
      }
      // Zveřejněné nesmí nést nepotvrzenou vazbu — veřejně se čtou jen CONFIRMED, ale ať
      // v datech nezůstává nic, co by vypadalo jako zveřejněné bez souhlasu člověka.
      linkRepository.deleteByNoticeIdAndStatus(notice.getId(), NoticeLinkStatus.SUGGESTED);
    }
    return moderationDetail(notice.getId());
  }

  @Transactional
  public NoticeView publish(Long id, Long moderatorUserId) {
    ProductNotice notice = findForUpdate(id);
    if (notice.getStatus() != NoticeStatus.DRAFT) {
      throw new ValidationException(ErrorCode.NOTICE_STATE_INVALID);
    }
    validateContent(notice, true);
    // Zveřejnit už prošlé by skončilo stavem PUBLISHED, který se nikde neukáže — moderátor by
    // viděl úspěch u upozornění, které nikdo neuvidí. Ať posune konec platnosti, nebo ho zamítne.
    if (isExpired(notice.getValidUntil())) {
      throw new ValidationException(ErrorCode.NOTICE_VALIDITY_EXPIRED);
    }
    requireConfirmedLink(id);
    linkRepository.deleteByNoticeIdAndStatus(id, NoticeLinkStatus.SUGGESTED);
    OffsetDateTime now = OffsetDateTime.now();
    notice.setStatus(NoticeStatus.PUBLISHED);
    notice.setPublishedAt(now);
    notice.setPublishedBy(moderatorUserId);
    notice.setUpdatedAt(now);
    noticeRepository.save(notice);
    return moderationDetail(id);
  }

  @Transactional
  public NoticeView reject(Long id) {
    ProductNotice notice = findForUpdate(id);
    if (notice.getStatus() != NoticeStatus.DRAFT) {
      throw new ValidationException(ErrorCode.NOTICE_STATE_INVALID);
    }
    notice.setStatus(NoticeStatus.REJECTED);
    notice.setUpdatedAt(OffsetDateTime.now());
    noticeRepository.save(notice);
    return moderationDetail(id);
  }

  @Transactional
  public NoticeView withdraw(Long id, String reason) {
    ProductNotice notice = findForUpdate(id);
    if (notice.getStatus() != NoticeStatus.PUBLISHED) {
      throw new ValidationException(ErrorCode.NOTICE_STATE_INVALID);
    }
    String trimmed = blankToNull(reason);
    if (trimmed == null) {
      throw new ValidationException(ErrorCode.NOTICE_WITHDRAW_REASON_REQUIRED);
    }
    OffsetDateTime now = OffsetDateTime.now();
    notice.setStatus(NoticeStatus.WITHDRAWN);
    notice.setWithdrawnAt(now);
    notice.setWithdrawReason(truncate(trimmed, MAX_REASON));
    notice.setUpdatedAt(now);
    noticeRepository.save(notice);
    return moderationDetail(id);
  }

  /** Výchozí konec platnosti podle druhu (jen předvyplnění — docs/upozorneni.md). */
  public LocalDate defaultValidUntil(NoticeKind kind, LocalDate from) {
    Integer days = properties.getDefaultValidityDays().get(kind);
    return days == null ? null : from.plusDays(days);
  }

  // --- společné

  void validateContent(ProductNotice notice, boolean forPublish) {
    if (notice.getTitle().length() > MAX_TITLE) {
      throw new ValidationException(ErrorCode.NOTICE_TITLE_TOO_LONG, MAX_TITLE);
    }
    if (notice.getBody().length() > MAX_BODY) {
      throw new ValidationException(ErrorCode.NOTICE_BODY_TOO_LONG, MAX_BODY);
    }
    if (notice.getSeverity() == NoticeSeverity.HIGH && notice.getKind() != NoticeKind.RECALL) {
      throw new ValidationException(ErrorCode.NOTICE_SEVERITY_INVALID);
    }
    if (notice.getValidUntil() != null && notice.getValidUntil().isBefore(notice.getValidFrom())) {
      throw new ValidationException(ErrorCode.NOTICE_VALIDITY_INVALID);
    }
    if (notice.getSourceUrl() != null && !isHttpUrl(notice.getSourceUrl())) {
      throw new ValidationException(ErrorCode.NOTICE_SOURCE_INVALID);
    }
    if (forPublish) {
      if (notice.getTitle().isEmpty()) {
        throw new ValidationException(ErrorCode.NOTICE_TITLE_REQUIRED);
      }
      if (notice.getBody().isEmpty()) {
        throw new ValidationException(ErrorCode.NOTICE_BODY_REQUIRED);
      }
      if (notice.getSourceUrl() == null) {
        throw new ValidationException(ErrorCode.NOTICE_SOURCE_REQUIRED);
      }
    }
  }

  static boolean isHttpUrl(String url) {
    if (url.length() > MAX_SOURCE_URL) {
      return false;
    }
    try {
      URI uri = URI.create(url);
      return ("http".equalsIgnoreCase(uri.getScheme()) || "https".equalsIgnoreCase(uri.getScheme()))
          && uri.getHost() != null;
    } catch (IllegalArgumentException e) {
      return false;
    }
  }

  /**
   * Aspoň jedna potvrzená vazba, která se veřejně ukáže — na řetězec, nebo na zboží, které vidí
   * anonym ({@link ProductVisibility}: ACTIVE/DRAFT a neskryté). Vazba na zboží zamítnuté nebo
   * skryté po uložení (replaceLinks ji nechá) se nepočítá, jinak by šlo zveřejnit upozornění,
   * které se u žádného zboží neobjeví a v seznamu by nemělo k čemu patřit.
   */
  private void requireConfirmedLink(Long noticeId) {
    List<ProductNoticeLink> confirmed = linkRepository.findByNoticeIdInOrderByIdAsc(List.of(noticeId)).stream()
        .filter(l -> l.getStatus() == NoticeLinkStatus.CONFIRMED)
        .toList();
    Set<Long> visible = productRepository.findAllById(confirmed.stream().map(ProductNoticeLink::getProductId)
            .filter(Objects::nonNull).collect(Collectors.toSet())).stream()
        .filter(p -> ProductVisibility.isVisible(p, ViewerContext.ANONYMOUS))
        .map(Product::getId)
        .collect(Collectors.toSet());
    if (confirmed.stream().noneMatch(l -> l.getProductId() == null || visible.contains(l.getProductId()))) {
      throw new ValidationException(ErrorCode.NOTICE_LINK_REQUIRED);
    }
  }

  /** Potvrzené vazby upozornění jako porovnatelná množina — zboží, řetězec, šarže. */
  private Set<String> confirmedLinkKeys(Long noticeId) {
    return linkRepository.findByNoticeIdInOrderByIdAsc(List.of(noticeId)).stream()
        .filter(l -> l.getStatus() == NoticeLinkStatus.CONFIRMED)
        .map(l -> linkKey(l.getProductId(), l.getChainId()) + ":" + l.getLotText())
        .collect(Collectors.toSet());
  }

  private void replaceLinks(Long noticeId, List<LinkInput> links) {
    Map<String, ProductNoticeLink> previous = new HashMap<>();
    linkRepository.findByNoticeIdInOrderByIdAsc(List.of(noticeId))
        .forEach(l -> previous.putIfAbsent(linkKey(l.getProductId(), l.getChainId()), l));
    Set<Long> productIds = links.stream().map(LinkInput::productId).filter(Objects::nonNull)
        .collect(Collectors.toSet());
    Set<Long> chainIds = links.stream().map(LinkInput::chainId).filter(Objects::nonNull)
        .collect(Collectors.toSet());
    Map<Long, Long> linkable = new HashMap<>(linkableProducts(productIds));
    // Už uložená vazba projde i na zboží, které mezitím moderátor zamítl — jinak by se kvůli
    // ní neuložila ani oprava překlepu (editor posílá vždy všechny vazby). Veřejně se taková
    // vazba neukáže (NoticeGraphQlController.linkProduct, requireConfirmedLink).
    previous.values().stream().map(ProductNoticeLink::getProductId)
        .filter(id -> id != null && productIds.contains(id))
        .forEach(id -> linkable.putIfAbsent(id, id));
    if (linkable.size() != productIds.size()
        || chainRepository.findAllById(chainIds).size() != chainIds.size()) {
      throw new ValidationException(ErrorCode.NOTICE_LINK_INVALID);
    }
    linkRepository.deleteByNoticeId(noticeId);
    linkRepository.flush();
    Set<String> seen = new HashSet<>();
    List<ProductNoticeLink> toSave = new ArrayList<>();
    for (LinkInput link : links) {
      if (link.productId() == null && link.chainId() == null) {
        throw new ValidationException(ErrorCode.NOTICE_LINK_INVALID);
      }
      String lotText = blankToNull(link.lotText());
      // Oříznout by znamenalo tiše zveřejnit užší rozsah stažení, než moderátor zadal.
      if (lotText != null && lotText.length() > MAX_LOT) {
        throw new ValidationException(ErrorCode.NOTICE_LOT_TOO_LONG, MAX_LOT);
      }
      Long productId = link.productId() == null ? null : linkable.get(link.productId());
      String key = linkKey(productId, link.chainId());
      if (!seen.add(key)) {
        continue;
      }
      ProductNoticeLink old = previous.get(key);
      toSave.add(ProductNoticeLink.builder()
          .noticeId(noticeId)
          .productId(productId)
          .chainId(link.chainId())
          .lotText(lotText)
          .status(link.confirmed() ? NoticeLinkStatus.CONFIRMED : NoticeLinkStatus.SUGGESTED)
          .confidence(old == null ? null : old.getConfidence())
          .reason(old == null ? null : old.getReason())
          .build());
    }
    linkRepository.saveAll(toSave);
  }

  /**
   * Zboží, na které smí vazba ukazovat: id → id, na které se vazba skutečně zapíše. Sloučené
   * zboží se přeloží na cíl (vazba na MERGED by se u živého zboží ani u řádků účtenek nikdy
   * neukázala — hledá se podle product_id cíle), jeden skok stačí, protože sloučení přepisuje
   * merged_into dřívějších zdrojů. Odmítnuté a neexistující zboží ve výsledku chybí.
   */
  @Transactional(readOnly = true)
  public Map<Long, Long> linkableProducts(Collection<Long> productIds) {
    Map<Long, Long> result = new HashMap<>();
    productRepository.findAllById(productIds).forEach(p -> {
      Product resolved = p.getStatus() == ProductStatus.MERGED ? p.getMergedInto() : p;
      if (resolved != null
          && (resolved.getStatus() == ProductStatus.ACTIVE || resolved.getStatus() == ProductStatus.DRAFT)) {
        result.put(p.getId(), resolved.getId());
      }
    });
    return result;
  }

  private static String linkKey(Long productId, Long chainId) {
    return productId + ":" + chainId;
  }

  /** Pro změnu — se zámkem řádku ({@link ProductNoticeRepository#findByIdForUpdate}). */
  ProductNotice findForUpdate(Long id) {
    return noticeRepository.findByIdForUpdate(id)
        .orElseThrow(() -> new NotFoundException(ErrorCode.NOTICE_NOT_FOUND));
  }

  ProductNotice find(Long id) {
    return noticeRepository.findById(id).orElseThrow(() -> new NotFoundException(ErrorCode.NOTICE_NOT_FOUND));
  }

  /**
   * @param publicOnly veřejný pohled — jen potvrzené vazby a bez poznámky moderátora (GraphQL
   *                   typ ProductNotice ji stejně nevystavuje, tady je to pojistka navíc)
   */
  List<NoticeView> toViews(List<ProductNotice> notices, boolean publicOnly) {
    if (notices.isEmpty()) {
      return List.of();
    }
    Map<Long, List<LinkView>> links = new LinkedHashMap<>();
    linkRepository.findByNoticeIdInOrderByIdAsc(notices.stream().map(ProductNotice::getId).toList()).stream()
        .filter(l -> !publicOnly || l.getStatus() == NoticeLinkStatus.CONFIRMED)
        .forEach(l -> links.computeIfAbsent(l.getNoticeId(), k -> new ArrayList<>())
            .add(new LinkView(l.getId(), l.getProductId(), l.getChainId(), l.getLotText(), l.getStatus(),
                publicOnly ? null : l.getConfidence(), publicOnly ? null : l.getReason())));
    return notices.stream().map(n -> new NoticeView(n.getId(), n.getKind(), n.getSentiment(), n.getSeverity(),
        n.getStatus(), n.getOrigin(), n.getLang(), n.getTitle(), n.getBody(), n.getSourceUrl(), n.getSourceName(),
        n.getSourcePublishedAt(), n.getValidFrom(), n.getValidUntil(), publicOnly ? null : n.getModeratorNote(),
        n.getCreatedAt(), n.getUpdatedAt(), n.getPublishedAt(), n.getWithdrawnAt(), n.getWithdrawReason(),
        links.getOrDefault(n.getId(), List.of()))).toList();
  }

  static LocalDate today() {
    return LocalDate.now(ZONE);
  }

  static String trimToEmpty(String value) {
    return value == null ? "" : value.trim();
  }

  static String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value.trim();
  }

  static String truncate(String value, int max) {
    return value == null || value.length() <= max ? value : value.substring(0, max);
  }
}
