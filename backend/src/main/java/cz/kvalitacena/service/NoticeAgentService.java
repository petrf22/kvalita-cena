package cz.kvalitacena.service;

import cz.kvalitacena.config.NoticeProperties;
import cz.kvalitacena.db.entity.ChainStatus;
import cz.kvalitacena.db.entity.CodeType;
import cz.kvalitacena.db.entity.NoticeKind;
import cz.kvalitacena.db.entity.NoticeLinkStatus;
import cz.kvalitacena.db.entity.NoticeOrigin;
import cz.kvalitacena.db.entity.NoticeSeverity;
import cz.kvalitacena.db.entity.NoticeStatus;
import cz.kvalitacena.db.entity.Product;
import cz.kvalitacena.db.entity.ProductNotice;
import cz.kvalitacena.db.entity.ProductNoticeLink;
import cz.kvalitacena.db.repo.ProductCodeRepository;
import cz.kvalitacena.db.repo.ProductNoticeLinkRepository;
import cz.kvalitacena.db.repo.ProductNoticeRepository;
import cz.kvalitacena.db.repo.ProductRepository;
import cz.kvalitacena.db.repo.RetailChainRepository;
import cz.kvalitacena.security.ProductVisibility;
import cz.kvalitacena.security.ViewerContext;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import static cz.kvalitacena.service.ProductNoticeService.blankToNull;
import static cz.kvalitacena.service.ProductNoticeService.trimToEmpty;
import static cz.kvalitacena.service.ProductNoticeService.truncate;

/**
 * Strojové API agenta upozornění (tools/upozorneni/, docs/upozorneni.md, „Strojové API pro
 * agenta"). Agent smí jen číst veřejný katalog a zakládat NÁVRHY — upozornění s vazbami
 * {@code SUGGESTED}. Zveřejnit nesmí nic (docs/ai.md, „AI nikdy nerozhoduje").
 *
 * <p>Chyby jsou prostý text pro nástroj provozovatele (vzor {@code CuratorLabelController}),
 * ne lokalizovaný kód pro klienta appky.
 */
@Service
@RequiredArgsConstructor
public class NoticeAgentService {

  private static final int MAX_SEEN_BATCH = 500;
  /** Agent posílá text ořezaný na feeds.MAX_TEXT (12 000); rezerva pro jistotu. */
  private static final int MAX_ITEM_TEXT = 20_000;
  /** Délky sloupců ai.notice_source_item.url/content_hash — klíč položky. */
  private static final int MAX_ITEM_URL = 1000;
  private static final int MAX_ITEM_HASH = 64;
  private static final int MAX_CANDIDATES = 20;
  private static final int MAX_LINKS = 30;

  private final ProductNoticeRepository noticeRepository;
  private final ProductNoticeLinkRepository linkRepository;
  private final ProductNoticeService noticeService;
  private final ProductRepository productRepository;
  private final ProductCodeRepository productCodeRepository;
  private final RetailChainRepository chainRepository;
  private final LabelCurationService labelCurationService;
  private final ProductOverlayService productOverlayService;
  private final NamedParameterJdbcTemplate jdbc;
  private final NoticeProperties properties;
  private final cz.kvalitacena.config.I18nProperties i18nProperties;

  /**
   * Položka ze zdroje. Text a datum z feedu server drží kvůli /items/pending — klíčem je jen
   * (url, contentHash).
   */
  public record SourceItem(String source, String url, String contentHash, String title, String text,
      OffsetDateTime publishedAt, String sourceKey, String country, String content, Boolean backfill) {
    public SourceItem(String source, String url, String contentHash, String title) {
      this(source, url, contentHash, title, null, null);
    }

    public SourceItem(String source, String url, String contentHash, String title, String text,
        OffsetDateTime publishedAt) {
      this(source, url, contentHash, title, text, publishedAt, null, null, null, null);
    }
  }

  /** Konfigurace, kterou agent bere ze serveru — jazyky appky, úřední zdroje, start backfillu. */
  public record AgentConfig(List<String> languages, List<String> officialSources, LocalDate backfillSince,
      List<String> rootCategories, int maxAgentDraftsPerDay, int maxAgentProductsPerDay) {
  }

  public record SourceCursor(String source, String cursor, OffsetDateTime updatedAt) {
  }

  public record PendingResponse(List<SourceItem> items) {
  }

  public record SeenRequest(List<SourceItem> items) {
  }

  public record SeenResponse(List<SourceItem> fresh) {
  }

  /** Položky, jejichž zpracování agent dokončil (processed) nebo v něm selhal (failed). */
  public record ItemsRequest(List<SourceItem> items) {
  }

  public record TriageRequest(String url, String contentHash, String resultJson) {
  }

  public record Candidate(Long id, String name, String brand, String gtin, BigDecimal netContentValue,
      String netContentUom, String matchedBy, double score) {
  }

  public record ChainRef(Long id, String name, String country) {
  }

  public record CandidatesResponse(List<Candidate> products, List<ChainRef> chains) {
  }

  public record RecentNotice(Long id, NoticeKind kind, NoticeStatus status, String title, String sourceUrl,
      OffsetDateTime createdAt, List<Long> productIds, List<Long> chainIds) {
  }

  public record DraftLink(Long productId, Long chainId, String lotText, Double confidence, String reason) {
  }

  public record DraftRequest(NoticeKind kind, NoticeSeverity severity, String title, String body, String sourceUrl,
      String sourceName, LocalDate sourcePublishedAt, LocalDate validUntil, String moderatorNote,
      List<SourceItem> items, List<DraftLink> links) {
  }

  public record DraftResponse(Long id, int links, int droppedLinks) {
  }

  /**
   * Ze seznamu vrátí položky, které agent ještě nezpracoval, a nové rovnou zapíše — agent je
   * bezstavový. Zapsaná položka se vrací dál, dokud ji agent neoznačí jako zpracovanou
   * (/items/processed, /drafts) nebo dokud nepřekročí strop selhání (/items/failed). Jinak by
   * výpadek modelu nebo denní strop návrhů stažení z prodeje navždy ztratil.
   */
  @Transactional
  public SeenResponse seen(SeenRequest request) {
    List<SourceItem> items = request == null || request.items() == null ? List.of() : request.items();
    if (items.size() > MAX_SEEN_BATCH) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nejvýš " + MAX_SEEN_BATCH + " položek naráz");
    }
    List<SourceItem> fresh = new ArrayList<>();
    for (SourceItem item : items) {
      if (blankToNull(item.url()) == null || blankToNull(item.contentHash()) == null
          || blankToNull(item.source()) == null) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Položka potřebuje source, url a contentHash");
      }
      int inserted = jdbc.update("""
          INSERT INTO ai.notice_source_item (source, url, content_hash, title, item_text, published_at,
              source_key, country, content, backfill)
          VALUES (:source, :url, :hash, :title, :text, :publishedAt, :sourceKey, :country,
              CAST(:content AS JSONB), :backfill)
          ON CONFLICT (url, content_hash) DO UPDATE SET source = EXCLUDED.source,
              item_text = COALESCE(notice_source_item.item_text, EXCLUDED.item_text),
              published_at = COALESCE(notice_source_item.published_at, EXCLUDED.published_at),
              source_key = COALESCE(notice_source_item.source_key, EXCLUDED.source_key),
              country = COALESCE(notice_source_item.country, EXCLUDED.country),
              content = COALESCE(notice_source_item.content, EXCLUDED.content)
            WHERE notice_source_item.processed_at IS NULL AND notice_source_item.failures < :maxFailures
          """, new MapSqlParameterSource()
          .addValue("maxFailures", properties.getMaxItemFailures())
          .addValue("source", truncate(item.source().trim(), 50))
          .addValue("url", itemUrl(item.url()))
          .addValue("hash", itemHash(item.contentHash()))
          .addValue("title", truncate(blankToNull(item.title()), 500))
          .addValue("text", truncate(blankToNull(item.text()), MAX_ITEM_TEXT))
          .addValue("publishedAt", item.publishedAt())
          .addValue("sourceKey", truncate(blankToNull(item.sourceKey()), 200))
          .addValue("country", country(item.country()))
          .addValue("content", blankToNull(item.content()))
          .addValue("backfill", Boolean.TRUE.equals(item.backfill())));
      if (inserted > 0) {
        // Bez textu — agent ho má, zpátky by šel jen zbytečně velký přenos.
        fresh.add(new SourceItem(item.source(), item.url(), item.contentHash(), item.title()));
      }
    }
    return new SeenResponse(fresh);
  }

  /**
   * Všechny položky, které agent ještě neuzavřel a nepřekročily strop selhání — bez ohledu na to,
   * jestli jsou ještě v RSS. Odložená položka (strop návrhů, 429, výpadek) by jinak po vypadnutí
   * z feedu zůstala navždy nevyřízená. Okno app.notice.pending-max-days. Čerstvé položky jdou
   * PŘED prvotním načtením historie (backfill nemá časové okno, takže by jinak strop dávky na
   * dny zaplnil a nové stažení ze zdroje by čekalo, než na něj dojde řada); uvnitř obou skupin
   * nejstarší napřed.
   */
  @Transactional(readOnly = true)
  public PendingResponse pending(Integer limit) {
    int max = limit == null || limit <= 0 ? MAX_SEEN_BATCH : Math.min(limit, MAX_SEEN_BATCH);
    List<SourceItem> items = jdbc.query("""
        SELECT source, url, content_hash, title, item_text, published_at, source_key, country,
               CAST(content AS TEXT) AS content, backfill
        FROM ai.notice_source_item
        WHERE processed_at IS NULL AND failures < :maxFailures
          -- Prvotní načtení historie (backfill) doběhne po dávkách za víc dní — okno na něj neplatí.
          AND (backfill OR fetched_at >= CURRENT_TIMESTAMP - make_interval(days => :days))
        ORDER BY backfill, fetched_at, id
        LIMIT :limit
        """, new MapSqlParameterSource()
        .addValue("maxFailures", properties.getMaxItemFailures())
        .addValue("days", properties.getPendingMaxDays())
        .addValue("limit", max),
        (rs, row) -> new SourceItem(rs.getString("source"), rs.getString("url"), rs.getString("content_hash"),
            rs.getString("title"), rs.getString("item_text"), rs.getObject("published_at", OffsetDateTime.class),
            rs.getString("source_key"), rs.getString("country"), rs.getString("content"), rs.getBoolean("backfill")));
    return new PendingResponse(items);
  }

  private static String country(String value) {
    String c = blankToNull(value);
    return c != null && c.matches("[A-Za-z]{2}") ? c.toUpperCase(java.util.Locale.ROOT) : null;
  }

  /** Konfigurace pro agenta — jediný zdroj jazyků appky je app.i18n.supported-locales. */
  @Transactional(readOnly = true)
  public AgentConfig config() {
    List<String> roots = jdbc.queryForList(
        "SELECT slug FROM core.category WHERE parent_id IS NULL ORDER BY sort_order, slug", Map.of(), String.class);
    return new AgentConfig(i18nProperties.getSupportedLocales(),
        properties.getOfficialSources().keySet().stream().sorted().toList(), properties.getBackfillSince(), roots,
        properties.getMaxAgentDraftsPerDay(), properties.getMaxAgentProductsPerDay());
  }

  @Transactional(readOnly = true)
  public List<SourceCursor> cursors() {
    return jdbc.query("SELECT source, cursor, updated_at FROM ai.notice_source_cursor ORDER BY source", Map.of(),
        (rs, row) -> new SourceCursor(rs.getString("source"), rs.getString("cursor"),
            rs.getObject("updated_at", OffsetDateTime.class)));
  }

  /** Kde agent u zdroje skončil — po úspěšném zpracování dávky, selhaný běh pokračuje odtud. */
  @Transactional
  public void saveCursor(SourceCursor cursor) {
    if (cursor == null || blankToNull(cursor.source()) == null || blankToNull(cursor.cursor()) == null) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Kurzor potřebuje source a cursor");
    }
    jdbc.update("""
        INSERT INTO ai.notice_source_cursor (source, cursor, updated_at) VALUES (:source, :cursor, CURRENT_TIMESTAMP)
        ON CONFLICT (source) DO UPDATE SET cursor = EXCLUDED.cursor, updated_at = EXCLUDED.updated_at
        """, new MapSqlParameterSource().addValue("source", truncate(cursor.source().trim(), 50))
        .addValue("cursor", truncate(cursor.cursor().trim(), 500)));
  }

  /** Agent položku dokončil (irelevantní, přeskočená, duplicitní) — /items/seen ji už nevrátí. */
  @Transactional
  public void processed(ItemsRequest request) {
    for (SourceItem item : requireItems(request)) {
      jdbc.update("""
          UPDATE ai.notice_source_item SET processed_at = CURRENT_TIMESTAMP
          WHERE url = :url AND content_hash = :hash AND processed_at IS NULL
          """, itemKey(item));
    }
  }

  /** Zpracování položky selhalo — po app.notice.max-item-failures ji /items/seen přestane vracet. */
  @Transactional
  public void failed(ItemsRequest request) {
    for (SourceItem item : requireItems(request)) {
      jdbc.update("""
          UPDATE ai.notice_source_item SET failures = failures + 1
          WHERE url = :url AND content_hash = :hash AND processed_at IS NULL
          """, itemKey(item));
    }
  }

  private static List<SourceItem> requireItems(ItemsRequest request) {
    List<SourceItem> items = request == null || request.items() == null ? List.of() : request.items();
    if (items.size() > MAX_SEEN_BATCH) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nejvýš " + MAX_SEEN_BATCH + " položek naráz");
    }
    for (SourceItem item : items) {
      if (blankToNull(item.url()) == null || blankToNull(item.contentHash()) == null) {
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Položka potřebuje url a contentHash");
      }
    }
    return items;
  }

  /**
   * Klíč položky ořezaný stejně, jak ho {@link #seen} zapsal — jinak by položka s delší URL
   * nebo hashem nešla nikdy uzavřít (processed/failed/triage/návrh by nenašly řádek) a agent
   * by ji po celé okno pending-max-days zpracovával každý běh znovu, i s návrhy navíc.
   */
  private static MapSqlParameterSource itemKey(SourceItem item) {
    return new MapSqlParameterSource().addValue("url", itemUrl(item.url()))
        .addValue("hash", itemHash(item.contentHash()));
  }

  private static String itemUrl(String url) {
    return truncate(url.trim(), MAX_ITEM_URL);
  }

  private static String itemHash(String hash) {
    return truncate(hash.trim(), MAX_ITEM_HASH);
  }

  /** Výsledek třídění modelem k položce — jen k ladění promptu, nic z něj nerozhoduje. */
  @Transactional
  public void triage(TriageRequest request) {
    if (request == null || blankToNull(request.url()) == null || blankToNull(request.contentHash()) == null) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Chybí url nebo contentHash");
    }
    jdbc.update("""
        UPDATE ai.notice_source_item SET triage_result = CAST(:result AS JSONB)
        WHERE url = :url AND content_hash = :hash
        """, new MapSqlParameterSource()
        .addValue("result", request.resultJson())
        .addValue("url", itemUrl(request.url()))
        .addValue("hash", itemHash(request.contentHash())));
  }

  /**
   * Kandidáti z katalogu: EAN přesně (normalizovaný na GTIN-14), jinak podobnost názvu. Řetězce
   * jdou celé — je jich pár desítek a model je potřebuje znát jménem. Jen zboží, které vidí
   * anonym ({@link ProductVisibility}): agent posílá kandidáty hostovanému modelu, takže skryté
   * ani zamítnuté zboží z katalogu ven nesmí — ani jako shoda přes EAN s jistotou 1,0.
   */
  @Transactional(readOnly = true)
  public CandidatesResponse candidates(String ean, String query, Integer limit) {
    int size = Math.clamp(limit == null ? 10 : limit, 1, MAX_CANDIDATES);
    Map<Long, Candidate> result = new LinkedHashMap<>();
    String digits = ean == null ? "" : ean.replaceAll("\\D", "");
    if (digits.length() >= 8 && digits.length() <= 14) {
      productCodeRepository.findFirstByCodeAndCodeType(GtinNormalization.toGtin14(digits), CodeType.GTIN)
          .ifPresent(code -> {
            Product product = productOverlayService
                .applyOverlay(productRepository.findWithBrandAndCategoryByIdIn(List.of(code.getProduct().getId())),
                    null)
                .stream().findFirst().orElse(null);
            if (product != null && ProductVisibility.isVisible(product, ViewerContext.ANONYMOUS)) {
              result.put(product.getId(), toCandidate(product, code.getCode(), "EAN", 1.0));
            }
          });
    }
    if (blankToNull(query) != null) {
      List<LabelCurationService.ProductCandidate> found = labelCurationService.searchProducts(query, null, size);
      // Hledání pro kurátora skryté zboží nevynechává (pracuje s ním provozovatel) — tady ano.
      Set<Long> visible = new HashSet<>();
      productRepository.findAllById(found.stream().map(LabelCurationService.ProductCandidate::id).toList())
          .stream().filter(p -> ProductVisibility.isVisible(p, ViewerContext.ANONYMOUS))
          .forEach(p -> visible.add(p.getId()));
      for (LabelCurationService.ProductCandidate c : found) {
        if (!visible.contains(c.id())) {
          continue;
        }
        result.putIfAbsent(c.id(), new Candidate(c.id(), c.name(), c.brand(), null, c.netContentValue(),
            c.netContentUom(), "NAME", c.score()));
      }
    }
    // Stejný název mívá v každé zemi jiný řetězec, proto i země.
    List<ChainRef> chains = chainRepository.findAll().stream()
        .filter(ch -> !ch.isHidden() && ChainStatus.SELECTABLE.contains(ch.getStatus()))
        .map(ch -> new ChainRef(ch.getId(), ch.getName(), ch.getCountry()))
        .sorted((a, b) -> a.name().compareToIgnoreCase(b.name()))
        .toList();
    return new CandidatesResponse(result.values().stream().limit(size).toList(), chains);
  }

  private static Candidate toCandidate(Product product, String gtin, String matchedBy, double score) {
    String brand = product.getBrand() != null ? product.getBrand().getName() : product.getExternalBrandName();
    return new Candidate(product.getId(), product.getName(), brand, gtin, product.getNetContentValue(),
        product.getNetContentUom() == null ? null : product.getNetContentUom().name(), matchedBy, score);
  }

  /** Upozornění všech stavů za posledních N dní — agent podle nich pozná, že událost už zná. */
  @Transactional(readOnly = true)
  public List<RecentNotice> recent(Integer days) {
    int window = Math.clamp(days == null ? 60 : days, 1, properties.getRecentMaxDays());
    List<ProductNotice> notices = noticeRepository
        .findByCreatedAtAfterOrderByCreatedAtDesc(OffsetDateTime.now().minusDays(window));
    Map<Long, List<ProductNoticeLink>> links = new LinkedHashMap<>();
    if (!notices.isEmpty()) {
      linkRepository.findByNoticeIdInOrderByIdAsc(notices.stream().map(ProductNotice::getId).toList())
          .forEach(l -> links.computeIfAbsent(l.getNoticeId(), k -> new ArrayList<>()).add(l));
    }
    return notices.stream().map(n -> {
      List<ProductNoticeLink> own = links.getOrDefault(n.getId(), List.of());
      return new RecentNotice(n.getId(), n.getKind(), n.getStatus(), n.getTitle(), n.getSourceUrl(),
          n.getCreatedAt(),
          own.stream().map(ProductNoticeLink::getProductId).filter(Objects::nonNull).distinct().toList(),
          own.stream().map(ProductNoticeLink::getChainId).filter(Objects::nonNull).distinct().toList());
    }).toList();
  }

  /**
   * Založí návrh. Vazba na zboží nebo řetězec, který neexistuje, se tiše zahodí (počet vrací
   * odpověď) — model smí navrhnout jen to, co mu vrátil {@link #candidates}, a server to
   * nepředpokládá, ale ověřuje.
   */
  @Transactional
  public DraftResponse createDraft(DraftRequest request) {
    if (request == null || request.kind() == null) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Chybí kind");
    }
    if (request.links() != null && request.links().stream()
        .map(l -> blankToNull(l == null ? null : l.lotText()))
        .anyMatch(lot -> lot != null && lot.length() > ProductNoticeService.MAX_LOT)) {
      // Oříznutá šarže by v návrhu tvrdila užší rozsah stažení, než má zdroj.
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
          "lotText smí mít nejvýš " + ProductNoticeService.MAX_LOT + " znaků");
    }
    // Strop je na kalendářní den (Europe/Prague), ne na posledních 24 h — denní běh spuštěný
    // o něco dřív než včera by jinak narazil na včerejší návrhy. Zámek do konce transakce řadí
    // souběžné běhy za sebe, ať kontrolu a zápis nepředběhne jiný request.
    noticeRepository.lockAgentDrafts();
    long today = noticeRepository.countByOriginAndAutoPublishedFalseAndCreatedAtAfter(NoticeOrigin.AGENT,
        ProductNoticeService.today().atStartOfDay(ProductNoticeService.ZONE).toOffsetDateTime());
    if (today >= properties.getMaxAgentDraftsPerDay()) {
      throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
          "Denní strop návrhů (" + properties.getMaxAgentDraftsPerDay() + ") je vyčerpaný");
    }
    String sourceUrl = blankToNull(request.sourceUrl());
    if (sourceUrl == null || !ProductNoticeService.isHttpUrl(sourceUrl)) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "sourceUrl musí být adresa http(s)");
    }
    // Vysokou závažnost smí mít jen stažení z prodeje — u jiného druhu ji agent nedostane,
    // místo aby kvůli tomu návrh propadl.
    NoticeSeverity severity = request.kind() == NoticeKind.RECALL && request.severity() == NoticeSeverity.HIGH
        ? NoticeSeverity.HIGH : NoticeSeverity.INFO;
    LocalDate validFrom = ProductNoticeService.today();
    LocalDate validUntil = request.validUntil() != null && !request.validUntil().isBefore(validFrom)
        ? request.validUntil() : noticeService.defaultValidUntil(request.kind(), validFrom);
    OffsetDateTime now = OffsetDateTime.now();
    ProductNotice notice = noticeRepository.save(ProductNotice.builder()
        .kind(request.kind())
        .sentiment(request.kind().sentiment())
        .severity(severity)
        .status(NoticeStatus.DRAFT)
        .origin(NoticeOrigin.AGENT)
        .lang("cs")
        .country("CZ")
        .title(truncate(trimToEmpty(request.title()), ProductNoticeService.MAX_TITLE))
        .body(truncate(trimToEmpty(request.body()), ProductNoticeService.MAX_BODY))
        .sourceUrl(sourceUrl)
        .sourceName(truncate(blankToNull(request.sourceName()), 200))
        .sourcePublishedAt(request.sourcePublishedAt())
        .validFrom(validFrom)
        .validUntil(validUntil)
        .moderatorNote(truncate(blankToNull(request.moderatorNote()), 2000))
        .createdAt(now)
        .updatedAt(now)
        .build());

    List<DraftLink> requested = request.links() == null ? List.of() : request.links();
    Set<Long> productIds = new HashSet<>();
    Set<Long> chainIds = new HashSet<>();
    requested.forEach(l -> {
      if (l.productId() != null) productIds.add(l.productId());
      if (l.chainId() != null) chainIds.add(l.chainId());
    });
    // Jen zboží v katalogu: sloučené se přeloží na cíl, odmítnuté se zahodí (ProductNoticeService).
    Map<Long, Long> knownProducts = noticeService.linkableProducts(productIds);
    Set<Long> knownChains = new HashSet<>();
    chainRepository.findAllById(chainIds).forEach(c -> knownChains.add(c.getId()));

    // Víc vazeb na stejné zboží a řetězec (unikátní v DB) se slučuje, ne zahazuje — jinak by
    // u stažení se šaržemi L123 a L456 moderátor dostal jen L123 a o zbytku by nevěděl.
    Map<String, MergedLink> merged = new LinkedHashMap<>();
    int dropped = 0;
    for (DraftLink link : requested) {
      Long productId = link.productId() == null ? null : knownProducts.get(link.productId());
      Long chainId = link.chainId() != null && knownChains.contains(link.chainId()) ? link.chainId() : null;
      boolean productDropped = link.productId() != null && productId == null;
      boolean chainDropped = link.chainId() != null && chainId == null;
      String key = productId + ":" + chainId;
      if ((productId == null && chainId == null) || productDropped || chainDropped
          || (!merged.containsKey(key) && merged.size() >= MAX_LINKS)) {
        dropped++;
        continue;
      }
      merged.computeIfAbsent(key, k -> new MergedLink(productId, chainId)).add(link);
    }
    List<String> overflowingLots = new ArrayList<>();
    List<ProductNoticeLink> links = new ArrayList<>();
    for (MergedLink m : merged.values()) {
      String lotText = m.lotText();
      if (lotText != null && lotText.length() > ProductNoticeService.MAX_LOT) {
        // Sloučené šarže se do limitu nevejdou — vazba radši na celé zboží (širší varování,
        // ne užší) a moderátor dostane šarže do poznámky, ať rozsah zúží podle zdroje.
        overflowingLots.add(lotText);
        lotText = null;
      }
      links.add(ProductNoticeLink.builder()
          .noticeId(notice.getId())
          .productId(m.productId)
          .chainId(m.chainId)
          .lotText(lotText)
          .status(NoticeLinkStatus.SUGGESTED)
          .confidence(m.confidence == null ? null
              : BigDecimal.valueOf(Math.clamp(m.confidence, 0.0, 1.0)).setScale(2, RoundingMode.HALF_UP))
          .reason(truncate(m.reason, 500))
          .build());
    }
    if (!overflowingLots.isEmpty()) {
      String note = "Šarže se po sloučení vazeb nevešly do " + ProductNoticeService.MAX_LOT
          + " znaků, vazba je na celé zboží — zúž ji podle zdroje: " + String.join(" | ", overflowingLots);
      String previous = notice.getModeratorNote();
      notice.setModeratorNote(truncate(previous == null ? note : previous + "\n" + note, 2000));
      noticeRepository.save(notice);
    }
    linkRepository.saveAll(links);

    if (request.items() != null) {
      for (SourceItem item : request.items()) {
        if (item.url() == null || item.contentHash() == null) continue;
        // Návrh položku uzavírá — /items/seen ji už nevrátí.
        jdbc.update("""
            UPDATE ai.notice_source_item
            SET notice_id = :id, processed_at = COALESCE(processed_at, CURRENT_TIMESTAMP)
            WHERE url = :url AND content_hash = :hash
            """, itemKey(item).addValue("id", notice.getId()));
      }
    }
    // Sloučená vazba se nepočítá jako zahozená — její šarže v návrhu zůstaly.
    return new DraftResponse(notice.getId(), links.size(), dropped);
  }

  /** Vazby návrhu na stejné zboží a řetězec, sloučené do jedné (šarže, jistota, důvod). */
  private static final class MergedLink {
    private final Long productId;
    private final Long chainId;
    private final Set<String> lots = new LinkedHashSet<>();
    private boolean wholeProduct;
    private Double confidence;
    private String reason;

    MergedLink(Long productId, Long chainId) {
      this.productId = productId;
      this.chainId = chainId;
    }

    void add(DraftLink link) {
      String lot = blankToNull(link.lotText());
      if (lot == null) {
        wholeProduct = true;
      } else {
        lots.add(lot);
      }
      if (link.confidence() != null && (confidence == null || link.confidence() > confidence)) {
        confidence = link.confidence();
      }
      if (reason == null) {
        reason = blankToNull(link.reason());
      }
    }

    /** Vazba bez šarže pokrývá celé zboží, takže přebije i šarže z ostatních. */
    String lotText() {
      return wholeProduct || lots.isEmpty() ? null : String.join("; ", lots);
    }
  }
}
