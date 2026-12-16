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
import cz.kvalitacena.db.entity.ProductNoticeTranslation;
import cz.kvalitacena.config.I18nProperties;
import cz.kvalitacena.db.entity.ProductStatus;
import cz.kvalitacena.db.repo.ProductNoticeLinkRepository;
import cz.kvalitacena.db.repo.ProductNoticeRepository;
import cz.kvalitacena.db.repo.ProductNoticeTranslationRepository;
import cz.kvalitacena.db.entity.NoticeMatchMethod;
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
 * moderátor; jedinou výjimkou je nález z úředního zdroje, který zveřejní a při přesné shodě EAN
 * propojí {@link NoticeMatchingService} (docs/ai.md, „Upozornění ke zboží"). Veřejně se čtou
 * jen CONFIRMED vazby; SUGGESTED zůstávají i u zveřejněného jako fronta moderátora.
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
  private final ProductNoticeTranslationRepository translationRepository;
  private final ProductNameResolver productNameResolver;
  private final I18nProperties i18nProperties;
  private final org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate jdbc;

  /** Pohled na upozornění — týž record nese GraphQL typ ProductNotice i ModerationNotice. */
  public record NoticeView(Long id, NoticeKind kind, NoticeSentiment sentiment, NoticeSeverity severity,
      NoticeStatus status, NoticeOrigin origin, String lang, String title, String body, String sourceUrl,
      String sourceName, LocalDate sourcePublishedAt, LocalDate validFrom, LocalDate validUntil,
      String moderatorNote, OffsetDateTime createdAt, OffsetDateTime updatedAt, OffsetDateTime publishedAt,
      OffsetDateTime withdrawnAt, String withdrawReason, List<LinkView> links, String country, String sourceLang,
      Long categoryId, boolean official, boolean autoPublished, List<TranslationView> translations) {
  }

  /**
   * @param lang jazyk vráceného textu ({@code title}/{@code body} ve {@link NoticeView}) —
   *             jazyk requestu, pokud v něm text existuje, jinak fallback
   */
  public record TranslationView(String lang, String title, String body, boolean machineTranslated) {
  }

  public record LinkView(Long id, Long productId, Long chainId, String lotText, NoticeLinkStatus status,
      BigDecimal confidence, String reason, NoticeMatchMethod matchMethod) {
  }

  /** Filtr přehledu podle země zdroje a kořenové kategorie (nastavení uživatele, docs/upozorneni.md). */
  public record ListFilter(List<String> countries, List<String> categories) {
    public static final ListFilter NONE = new ListFilter(null, null);
    /** Hodnota filtru kategorií pro nález bez kategorie. */
    public static final String OTHER = "OTHER";
  }

  public record NoticeBadge(NoticeSentiment sentiment, NoticeSeverity severity) {
  }

  public record NoticePage(List<NoticeView> items, int totalCount, boolean hasMore) {
  }

  /** Vstup editoru moderátora (GraphQL NoticeInput). */
  public record NoticeInput(Long id, NoticeKind kind, NoticeSeverity severity, String title, String body,
      String sourceUrl, String sourceName, LocalDate sourcePublishedAt, LocalDate validFrom, LocalDate validUntil,
      String moderatorNote, List<LinkInput> links, List<TranslationInput> translations) {
    public NoticeInput(Long id, NoticeKind kind, NoticeSeverity severity, String title, String body,
        String sourceUrl, String sourceName, LocalDate sourcePublishedAt, LocalDate validFrom, LocalDate validUntil,
        String moderatorNote, List<LinkInput> links) {
      this(id, kind, severity, title, body, sourceUrl, sourceName, sourcePublishedAt, validFrom, validUntil,
          moderatorNote, links, null);
    }
  }

  /** Překlad shrnutí od moderátora — {@code null} seznam = překlady se nemění. */
  public record TranslationInput(String lang, String title, String body) {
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
    return publicList(kind, sentiment, ListFilter.NONE, first, offset);
  }

  /**
   * Veřejný přehled s filtrem země zdroje a kořenové kategorie. Prázdný seznam (nebo null) =
   * bez filtru; {@link ListFilter#OTHER} v kategoriích = i nálezy bez kategorie.
   */
  @Transactional(readOnly = true)
  public NoticePage publicList(NoticeKind kind, NoticeSentiment sentiment, ListFilter filter, Integer first,
      Integer offset) {
    int size = Math.clamp(first == null ? 20 : first, 1, MAX_PAGE);
    int from = Math.max(offset == null ? 0 : offset, 0);
    String kindName = kind == null ? null : kind.name();
    String sentimentName = sentiment == null ? null : sentiment.name();
    LocalDate today = today();
    FilterParams fp = filterParams(filter);
    List<NoticeView> items = toViews(noticeRepository.findActivePage(kindName, sentimentName, fp.countriesOn(),
        fp.countries(), fp.categoriesOn(), fp.categories(), fp.other(), today, size, from), true);
    long total = noticeRepository.countActive(kindName, sentimentName, fp.countriesOn(), fp.countries(),
        fp.categoriesOn(), fp.categories(), fp.other(), today);
    return new NoticePage(items, (int) total, from + items.size() < total);
  }

  record FilterParams(boolean countriesOn, List<String> countries, boolean categoriesOn, List<String> categories,
      boolean other) {
  }

  /** Native SQL neumí prázdné IN () — prázdný filtr se vypne příznakem a dostane zástupnou hodnotu. */
  static FilterParams filterParams(ListFilter filter) {
    List<String> countries = filter == null || filter.countries() == null ? List.of()
        : filter.countries().stream().filter(Objects::nonNull).map(c -> c.trim().toUpperCase(java.util.Locale.ROOT))
            .filter(c -> !c.isEmpty()).distinct().toList();
    List<String> categories = filter == null || filter.categories() == null ? List.of()
        : filter.categories().stream().filter(Objects::nonNull).map(String::trim).filter(c -> !c.isEmpty())
            .distinct().toList();
    boolean other = categories.contains(ListFilter.OTHER);
    List<String> slugs = categories.stream().filter(c -> !c.equals(ListFilter.OTHER)).toList();
    return new FilterParams(!countries.isEmpty(), countries.isEmpty() ? List.of("-") : countries,
        !categories.isEmpty(), slugs.isEmpty() ? List.of("-") : slugs, other);
  }

  /**
   * Nález ke zboží přihlášeného uživatele — „Týká se tvého zboží". {@code matchedAt} je novější
   * ze zveřejnění nálezu a potvrzení vazby na toto zboží: od něj klient počítá, co je nové.
   */
  public record OwnedMatch(NoticeView notice, Long productId, OffsetDateTime matchedAt) {
  }

  private static final int MAX_OWNED_MATCHES = 50;

  /**
   * Nálezy, které se týkají zboží přihlášeného uživatele (docs/soukromi.md, „Upozornění na
   * vlastní zboží"): jeho vlastní zápisy cen, dokud jsou na něj navázané (pseudonymizace po
   * 180 dnech vazbu ruší), a potvrzené řádky jeho účtenek. Počítá se jen na vyžádání
   * přihlášeného uživatele a výsledek se nikam neukládá — ani co už viděl (to drží klient
   * přes {@code since}). Bez ohledu na zemi zdroje, v jazyce requestu.
   */
  @Transactional(readOnly = true)
  public List<OwnedMatch> ownedMatches(Long userId, OffsetDateTime since, List<String> categories) {
    List<Long> owned = jdbc.queryForList("""
        SELECT product_id FROM core.price_observation WHERE submitter_id = :uid
        UNION
        SELECT l.product_id FROM core.receipt_line l JOIN core.receipt r ON r.id = l.receipt_id
        WHERE r.owner_user_id = :uid AND l.status = 'MATCHED' AND l.product_id IS NOT NULL
        """, Map.of("uid", userId), Long.class);
    if (owned.isEmpty()) {
      return List.of();
    }
    FilterParams fp = filterParams(new ListFilter(null, categories));
    List<NoticeView> views = toViews(noticeRepository.findActiveForOwnedProducts(owned, since, fp.categoriesOn(),
        fp.categories(), fp.other(), today(), MAX_OWNED_MATCHES), true);
    Set<Long> ownedSet = new HashSet<>(owned);
    Map<Long, OffsetDateTime> publishedAt = new HashMap<>();
    views.forEach(v -> publishedAt.put(v.id(), v.publishedAt()));
    // Okamžik shody pro každou dvojici nález–zboží — u nálezu, který se týká dvou zboží
    // uživatele, může být jedna vazba stará (už viděná) a druhá čerstvě potvrzená.
    Map<String, OffsetDateTime> matchedAt = new HashMap<>();
    linkRepository.findByNoticeIdInOrderByIdAsc(publishedAt.keySet()).stream()
        .filter(l -> l.getStatus() == NoticeLinkStatus.CONFIRMED && ownedSet.contains(l.getProductId()))
        .forEach(l -> {
          OffsetDateTime published = publishedAt.get(l.getNoticeId());
          OffsetDateTime at = l.getConfirmedAt() == null || l.getConfirmedAt().isBefore(published)
              ? published : l.getConfirmedAt();
          matchedAt.merge(l.getNoticeId() + ":" + l.getProductId(), at, (a, b) -> a.isAfter(b) ? a : b);
        });
    List<OwnedMatch> result = new ArrayList<>();
    for (NoticeView view : views) {
      view.links().stream().map(LinkView::productId).filter(ownedSet::contains).distinct().forEach(productId -> {
        OffsetDateTime at = matchedAt.getOrDefault(view.id() + ":" + productId, view.publishedAt());
        if (since == null || !at.isBefore(since)) {
          result.add(new OwnedMatch(view, productId, at));
        }
      });
    }
    return result;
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
    return moderationList(status, false, first, offset);
  }

  /**
   * @param withSuggestedLinks fronta navržených vazeb — návrhy i ZVEŘEJNĚNÉ nálezy, které mají
   *                           nepotvrzenou vazbu (párování nálezu bez EAN, nové zboží), bez
   *                           ohledu na {@code status}
   */
  @Transactional(readOnly = true)
  public NoticePage moderationList(NoticeStatus status, boolean withSuggestedLinks, Integer first, Integer offset) {
    int size = Math.clamp(first == null ? 20 : first, 1, MAX_PAGE);
    int from = Math.max(offset == null ? 0 : offset, 0);
    if (withSuggestedLinks) {
      List<NoticeView> items = toViews(noticeRepository.findWithSuggestedLinksPage(size, from), false);
      long total = noticeRepository.countWithSuggestedLinks();
      return new NoticePage(items, (int) total, from + items.size() < total);
    }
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
    if (input.translations() != null) {
      replaceTranslations(notice, input.translations());
    }
    // Nezměněné potvrzené vazby se znovu nekontrolují — zboží mohl moderátor mezitím zamítnout
    // nebo skrýt, a oprava překlepu by pak neprošla. Změněné musí obstát jako při zveřejnění.
    // Nepotvrzené (SUGGESTED) zůstávají i u zveřejněného — jsou to další návrhy do fronty
    // (párování nového zboží), veřejně se nečtou.
    if (notice.getStatus() == NoticeStatus.PUBLISHED && !confirmedBefore.equals(confirmedLinkKeys(notice.getId()))) {
      requireConfirmedLink(notice);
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
    requireConfirmedLink(notice);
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
  private void requireConfirmedLink(ProductNotice notice) {
    // Úřední nález smí být zveřejněný i bez vazby — v přehledu „Nová upozornění"; spáruje se,
    // až zboží se stejným EAN vznikne (docs/upozorneni.md, „Nálezy z úředních zdrojů a testů").
    if (notice.isOfficial()) {
      return;
    }
    Long noticeId = notice.getId();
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
    // Víc řádků editoru na stejné zboží/řetězec (třeba dvě šarže) se spojí do jedné vazby —
    // unikátní (notice, product, chain) by druhou jinak tiše zahodil. Stejná pravidla jako
    // sloučení zboží (ProductMergeService.mergeNoticeLinks): potvrzená + navržená → jen šarže
    // potvrzené, jedna bez šarže → celé zboží, jinak se šarže spojí.
    Map<String, LinkInput> merged = new LinkedHashMap<>();
    for (LinkInput link : links) {
      if (link.productId() == null && link.chainId() == null) {
        throw new ValidationException(ErrorCode.NOTICE_LINK_INVALID);
      }
      Long productId = link.productId() == null ? null : linkable.get(link.productId());
      LinkInput normalized = new LinkInput(productId, link.chainId(), blankToNull(link.lotText()), link.confirmed());
      merged.merge(linkKey(productId, link.chainId()), normalized, ProductNoticeService::mergeLinkInputs);
    }
    linkRepository.deleteByNoticeId(noticeId);
    linkRepository.flush();
    List<ProductNoticeLink> toSave = new ArrayList<>();
    for (Map.Entry<String, LinkInput> entry : merged.entrySet()) {
      LinkInput link = entry.getValue();
      String lotText = link.lotText();
      // Oříznout by znamenalo tiše zveřejnit užší rozsah stažení, než moderátor zadal.
      if (lotText != null && lotText.length() > MAX_LOT) {
        throw new ValidationException(ErrorCode.NOTICE_LOT_TOO_LONG, MAX_LOT);
      }
      ProductNoticeLink old = previous.get(entry.getKey());
      toSave.add(ProductNoticeLink.builder()
          .noticeId(noticeId)
          .productId(link.productId())
          .chainId(link.chainId())
          .lotText(lotText)
          .status(link.confirmed() ? NoticeLinkStatus.CONFIRMED : NoticeLinkStatus.SUGGESTED)
          // Znovu uložená potvrzená vazba si nechá původní okamžik potvrzení — jinak by každá
          // oprava překlepu hlásila nález uživatelům znovu jako nový.
          .confirmedAt(link.confirmed() && old != null && old.getStatus() == NoticeLinkStatus.CONFIRMED
              ? old.getConfirmedAt() : null)
          .confidence(old == null ? null : old.getConfidence())
          .reason(old == null ? null : old.getReason())
          .matchMethod(old == null ? NoticeMatchMethod.MANUAL : old.getMatchMethod())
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

  private static LinkInput mergeLinkInputs(LinkInput a, LinkInput b) {
    if (a.confirmed() != b.confirmed()) {
      return a.confirmed() ? a : b;
    }
    String lot = a.lotText() == null || b.lotText() == null ? null
        : a.lotText().equals(b.lotText()) ? a.lotText() : a.lotText() + "; " + b.lotText();
    return new LinkInput(a.productId(), a.chainId(), lot, a.confirmed());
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
                publicOnly ? null : l.getConfidence(), publicOnly ? null : l.getReason(),
                publicOnly ? null : l.getMatchMethod())));
    Map<Long, List<ProductNoticeTranslation>> translations = new HashMap<>();
    translationRepository.findByNoticeIdIn(notices.stream().map(ProductNotice::getId).toList())
        .forEach(t -> translations.computeIfAbsent(t.getNoticeId(), k -> new ArrayList<>()).add(t));
    String requested = productNameResolver.requestLanguage();
    return notices.stream().map(n -> {
      List<ProductNoticeTranslation> own = translations.getOrDefault(n.getId(), List.of());
      // Moderátor edituje primární text — překlad podle jazyka jeho appky by se uložením
      // zapsal jako primární (překlady má zvlášť v `translations`).
      TranslationView text = publicOnly ? resolveText(n, own, requested)
          : new TranslationView(n.getLang(), n.getTitle(), n.getBody(), false);
      List<TranslationView> all = publicOnly ? List.of() : own.stream()
          .sorted(Comparator.comparing(ProductNoticeTranslation::getLang))
          .map(t -> new TranslationView(t.getLang(), t.getTitle(), t.getBody(), t.isMachineTranslated())).toList();
      return new NoticeView(n.getId(), n.getKind(), n.getSentiment(), n.getSeverity(),
          n.getStatus(), n.getOrigin(), text.lang(), text.title(), text.body(), n.getSourceUrl(), n.getSourceName(),
          n.getSourcePublishedAt(), n.getValidFrom(), n.getValidUntil(), publicOnly ? null : n.getModeratorNote(),
          n.getCreatedAt(), n.getUpdatedAt(), n.getPublishedAt(), n.getWithdrawnAt(), n.getWithdrawReason(),
          links.getOrDefault(n.getId(), List.of()), n.getCountry(), n.getSourceLang(), n.getCategoryId(),
          n.isOfficial(), n.isAutoPublished(), all);
    }).toList();
  }

  /**
   * Text v jazyce requestu (docs/lokalizace.md, stejný princip jako název zboží): překlad
   * v jazyce requestu → primární text → výchozí jazyk appky → cokoli. Jen pro veřejný pohled;
   * moderátorský dostane vždy primární text a překlady zvlášť ({@code NoticeView.translations}).
   */
  TranslationView resolveText(ProductNotice n, List<ProductNoticeTranslation> translations, String requested) {
    TranslationView primary = new TranslationView(n.getLang(), n.getTitle(), n.getBody(), false);
    if (requested.equals(n.getLang())) {
      return primary;
    }
    Map<String, ProductNoticeTranslation> byLang = new HashMap<>();
    translations.forEach(t -> byLang.put(t.getLang(), t));
    ProductNoticeTranslation hit = byLang.get(requested);
    if (hit == null && n.getTitle().isEmpty()) {
      hit = byLang.get(i18nProperties.getSupportedLocales().getFirst());
    }
    if (hit == null && n.getTitle().isEmpty()) {
      hit = byLang.values().stream().min(Comparator.comparing(ProductNoticeTranslation::getLang)).orElse(null);
    }
    return hit == null ? primary
        : new TranslationView(hit.getLang(), hit.getTitle(), hit.getBody(), hit.isMachineTranslated());
  }

  /**
   * Nahradí překlady shrnutí z editoru. Překlad v primárním jazyce se neukládá (primární text
   * je v product_notice.title/body, jeden zdroj pravdy). Změněný text přestane být strojový.
   */
  private void replaceTranslations(ProductNotice notice, List<TranslationInput> inputs) {
    // Existující řádky se mění přímo přes spravované entity a maže se jen odebraný jazyk.
    // Hromadný DELETE by entity v persistence contextu neodpojil a save() se stejným složeným
    // klíčem by pak udělal merge do už smazaného řádku: nezměněný překlad by se znovu
    // nevložil, změněný by skončil chybou optimistic locku.
    Map<String, ProductNoticeTranslation> previous = new HashMap<>();
    translationRepository.findByNoticeIdIn(List.of(notice.getId())).forEach(t -> previous.put(t.getLang(), t));
    Map<String, ProductNoticeTranslation> kept = new HashMap<>();
    for (TranslationInput input : inputs) {
      String lang = blankToNull(input.lang());
      String title = trimToEmpty(input.title());
      String body = trimToEmpty(input.body());
      if (lang == null || !i18nProperties.getSupportedLocales().contains(lang) || lang.equals(notice.getLang())
          || title.isEmpty() || body.isEmpty() || kept.containsKey(lang)) {
        continue;
      }
      if (title.length() > MAX_TITLE) {
        throw new ValidationException(ErrorCode.NOTICE_TITLE_TOO_LONG, MAX_TITLE);
      }
      if (body.length() > MAX_BODY) {
        throw new ValidationException(ErrorCode.NOTICE_BODY_TOO_LONG, MAX_BODY);
      }
      ProductNoticeTranslation old = previous.get(lang);
      if (old == null) {
        kept.put(lang, translationRepository.save(ProductNoticeTranslation.builder().noticeId(notice.getId())
            .lang(lang).title(title).body(body).machineTranslated(false).build()));
      } else {
        // Změněný text přestane být strojový; nezměněný si příznak nechá.
        if (!old.getTitle().equals(title) || !old.getBody().equals(body)) {
          old.setTitle(title);
          old.setBody(body);
          old.setMachineTranslated(false);
        }
        kept.put(lang, old);
      }
    }
    List<ProductNoticeTranslation> removed = previous.values().stream()
        .filter(t -> !kept.containsKey(t.getLang())).toList();
    translationRepository.deleteAll(removed);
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
