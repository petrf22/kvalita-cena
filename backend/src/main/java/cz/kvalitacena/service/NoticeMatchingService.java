package cz.kvalitacena.service;

import cz.kvalitacena.config.I18nProperties;
import cz.kvalitacena.config.NoticeProperties;
import cz.kvalitacena.db.entity.Category;
import cz.kvalitacena.db.entity.CodeType;
import cz.kvalitacena.db.entity.NoticeKind;
import cz.kvalitacena.db.entity.NoticeLinkStatus;
import cz.kvalitacena.db.entity.NoticeMatchMethod;
import cz.kvalitacena.db.entity.NoticeOrigin;
import cz.kvalitacena.db.entity.NoticeSeverity;
import cz.kvalitacena.db.entity.NoticeStatus;
import cz.kvalitacena.db.entity.OffFetchStatus;
import cz.kvalitacena.db.entity.OffProduct;
import cz.kvalitacena.db.entity.Product;
import cz.kvalitacena.db.entity.ProductCode;
import cz.kvalitacena.db.entity.ProductCreatedVia;
import cz.kvalitacena.db.entity.ProductNotice;
import cz.kvalitacena.db.entity.ProductNoticeLink;
import cz.kvalitacena.db.entity.ProductNoticeSubject;
import cz.kvalitacena.db.entity.ProductNoticeTranslation;
import cz.kvalitacena.db.repo.CategoryRepository;
import cz.kvalitacena.db.repo.ProductCodeRepository;
import cz.kvalitacena.db.repo.ProductNoticeLinkRepository;
import cz.kvalitacena.db.repo.ProductNoticeRepository;
import cz.kvalitacena.db.repo.ProductNoticeSubjectRepository;
import cz.kvalitacena.db.repo.ProductNoticeTranslationRepository;
import cz.kvalitacena.db.repo.ProductRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static cz.kvalitacena.service.ProductNoticeService.blankToNull;
import static cz.kvalitacena.service.ProductNoticeService.trimToEmpty;
import static cz.kvalitacena.service.ProductNoticeService.truncate;

/**
 * Jedna sdílená služba pro ukládání nálezů a jejich párování se zbožím (docs/upozorneni.md,
 * „Nálezy z úředních zdrojů a testů"):
 *
 * <ul>
 *   <li><b>A</b> — nález z úředního zdroje s EAN, který zdroj výslovně uvádí: zboží se najde
 *       podle kódu, nebo založí ({@code created_via = AGENT}), propojí CONFIRMED a nález se
 *       zveřejní;</li>
 *   <li><b>B</b> — nález bez EAN: návrhy vazeb podle značky + modelu a podobnosti názvu
 *       (pg_trgm), vždy jen SUGGESTED do fronty moderátora;</li>
 *   <li><b>C</b> — nově vzniklé zboží ({@link ProductCreatedEvent}) se spáruje s uloženými
 *       nálezy stejnými pravidly.</li>
 * </ul>
 *
 * <p>Automaticky se rozhoduje jen deterministicky: zdroj je úřední podle konfigurace serveru
 * ({@code app.notice.official-sources} — id zdroje a zároveň URL nálezu na doméně úřadu,
 * {@link NoticeProperties#isOfficial}), EAN musí projít kontrolním součtem a doslova se
 * vyskytovat v textu nebo strukturovaných datech zdroje — EAN, který si model domyslel, se
 * zahodí. Nález z webového vyhledávání se nikdy nezveřejní ani nezaloží zboží sám
 * (docs/ai.md, „Upozornění ke zboží").
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class NoticeMatchingService {

  /** Délka shrnutí od agenta (zadání: max 300 znaků) — delší se zkrátí na hranici slova. */
  static final int MAX_SUMMARY = 300;
  private static final int MAX_FINDINGS = 200;
  private static final int MAX_SUBJECTS = 30;
  private static final int MAX_EVIDENCE = 200_000;
  /**
   * Délka core.product_notice_subject.lot_text. Delší text se zkrátí, ale zůstane delší než
   * limit vazby (MAX_LOT), takže z něj vždy vznikne vazba na celé zboží, nikdy užší.
   */
  static final int MAX_SUBJECT_LOT = 4000;
  private static final Pattern DIGIT_RUN = Pattern.compile("\\d(?:[\\d \\u00a0-]*\\d)?");

  private final ProductNoticeRepository noticeRepository;
  private final ProductNoticeLinkRepository linkRepository;
  private final ProductNoticeSubjectRepository subjectRepository;
  private final ProductNoticeTranslationRepository translationRepository;
  private final ProductNoticeService noticeService;
  private final ProductRepository productRepository;
  private final ProductCodeRepository productCodeRepository;
  private final ProductCatalogService productCatalogService;
  private final ProductOverlayService productOverlayService;
  private final OpenFoodFactsService offService;
  private final OffNetContentConverter offNetContentConverter;
  private final CategoryRepository categoryRepository;
  private final NamedParameterJdbcTemplate jdbc;
  private final NoticeProperties properties;
  private final I18nProperties i18nProperties;
  private final PlatformTransactionManager transactionManager;

  /** Text nálezu v jednom jazyce appky. */
  public record FindingText(String title, String body) {
  }

  /** Zboží tak, jak ho uvádí zdroj. {@code eans} jsou kandidáti — server je ověří. */
  public record FindingSubject(String name, String brand, String model, List<String> eans, String lotText) {
  }

  /**
   * Nález od agenta. {@code evidence} je syrový text a strukturovaná data položky zdroje (ne
   * výstup modelu) — proti nim server ověřuje EAN. {@code categorySlug} je nápověda (kořen
   * stromu kategorií) ze zdroje nebo od modelu, použije se až po kategorii zboží a OFF.
   */
  public record Finding(String source, String sourceKey, NoticeKind kind, NoticeSeverity severity,
      String country, String sourceLang, String sourceUrl, String sourceName, LocalDate sourcePublishedAt,
      Double confidence, String categorySlug, Map<String, FindingText> texts, List<FindingSubject> subjects,
      String evidence, String moderatorNote, List<NoticeAgentService.SourceItem> items) {
  }

  public record FindingsRequest(List<Finding> findings) {
  }

  /** Co se s nálezem stalo — agent z toho skládá souhrn běhu (i v --dry-run). */
  public record FindingResult(String sourceKey, Long noticeId, String outcome, NoticeStatus status,
      List<CreatedProduct> createdProducts, List<Long> confirmedProductIds, int suggestedLinks,
      List<String> rejectedEans, String categorySlug, String error) {
  }

  public record CreatedProduct(Long id, String gtin, String name) {
  }

  public record FindingsResponse(boolean dryRun, List<FindingResult> results) {
  }

  /**
   * Uloží dávku nálezů. Každý nález má vlastní transakci — chybný nález (kolize, výjimka)
   * nezahodí ostatní a selhaný běh nepřijde o to, co už uložil. {@code dryRun}: každý nález se
   * provede celý (i založení zboží) a odvolá (rollback), odpověď řekne, co by se stalo. Nálezy
   * v dry-run tedy navzájem nevidí, co by založily ty předchozí.
   */
  public FindingsResponse recordFindings(FindingsRequest request, boolean dryRun) {
    List<Finding> findings = request == null || request.findings() == null ? List.of() : request.findings();
    if (findings.size() > MAX_FINDINGS) {
      throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nejvýš " + MAX_FINDINGS + " nálezů naráz");
    }
    TransactionTemplate tx = new TransactionTemplate(transactionManager);
    tx.setPropagationBehavior(TransactionTemplate.PROPAGATION_REQUIRES_NEW);
    List<FindingResult> results = new ArrayList<>();
    for (Finding finding : findings) {
      try {
        results.add(tx.execute(status -> {
          FindingResult result = recordFinding(finding);
          if (dryRun) {
            status.setRollbackOnly();
          }
          return result;
        }));
      } catch (RuntimeException e) {
        log.warn("Nález {} se nepodařilo uložit: {}", finding == null ? null : finding.sourceKey(), e.getMessage(), e);
        results.add(error(finding, "INTERNAL: " + truncate(String.valueOf(e.getMessage()), 200)));
      }
    }
    return new FindingsResponse(dryRun, results);
  }

  /** Jeden nález — viz třída. Validační chyba se vrátí ve výsledku, nevyhodí se. */
  @Transactional
  public FindingResult recordFinding(Finding finding) {
    String problem = validate(finding);
    if (problem != null) {
      return error(finding, problem);
    }
    String source = finding.source().trim();
    String sourceKey = truncate(finding.sourceKey().trim(), 200);
    Optional<ProductNotice> existing = noticeRepository.findBySourceAndSourceKey(source, sourceKey);
    if (existing.isPresent()) {
      closeItems(finding, existing.get().getId());
      return new FindingResult(sourceKey, existing.get().getId(), "DUPLICATE", existing.get().getStatus(),
          List.of(), List.of(), 0, List.of(), null, null);
    }
    boolean official = properties.isOfficial(source, finding.sourceUrl());
    if (!official && properties.getOfficialSources().containsKey(source)) {
      log.warn("Nález {}/{}: URL {} neleží na doméně úředního zdroje — jde do fronty moderátora",
          source, sourceKey, finding.sourceUrl());
    }
    if (!official) {
      // Nález z webu jde do fronty moderátora — stejný denní strop jako návrhy (chyba v agentovi
      // nesmí zaplavit frontu).
      noticeRepository.lockAgentDrafts();
      long today = noticeRepository.countByOriginAndAutoPublishedFalseAndCreatedAtAfter(NoticeOrigin.AGENT,
          ProductNoticeService.today().atStartOfDay(ProductNoticeService.ZONE).toOffsetDateTime());
      if (today >= properties.getMaxAgentDraftsPerDay()) {
        return error(finding, "DAILY_DRAFT_LIMIT");
      }
    }

    String evidence = normalizeEvidence(finding.evidence());
    List<String> rejectedEans = new ArrayList<>();
    List<VerifiedSubject> subjects = new ArrayList<>();
    for (FindingSubject subject : finding.subjects() == null ? List.<FindingSubject>of()
        : finding.subjects().stream().limit(MAX_SUBJECTS).toList()) {
      if (subject == null) continue;
      Set<String> gtins = new LinkedHashSet<>();
      for (String ean : subject.eans() == null ? List.<String>of() : subject.eans()) {
        String verified = verifyEan(ean, evidence);
        if (verified == null) {
          rejectedEans.add(ean);
          log.info("Nález {}/{}: EAN {} zahozen — neprošel kontrolou nebo ho zdroj neuvádí", source, sourceKey, ean);
        } else {
          gtins.add(verified);
        }
      }
      subjects.add(new VerifiedSubject(truncate(blankToNull(subject.name()), 300),
          truncate(blankToNull(subject.brand()), 200), truncate(blankToNull(subject.model()), 200),
          // Celý text šarží — přetečení limitu vazby řeší saveLinks (celé zboží + poznámka),
          // zkrácený seznam by se tvářil jako úplný a zveřejnil užší rozsah stažení.
          List.copyOf(gtins), truncate(blankToNull(subject.lotText()), MAX_SUBJECT_LOT)));
    }

    Map<String, FindingText> texts = cleanTexts(finding.texts());
    String primaryLang = primaryLang(texts);
    FindingText primary = texts.get(primaryLang);
    // Platnost se počítá od data zdroje, ne od importu — jinak by prvotní načtení historie
    // (backfill od app.notice.backfill-since) vydávalo měsíce staré stažení za čerstvé a na
    // celou výchozí platnost ho znovu ukázalo. Prošlý historický nález se uloží (párování
    // nového zboží, moderace), ale veřejně se neukáže.
    LocalDate today = ProductNoticeService.today();
    LocalDate validFrom = finding.sourcePublishedAt() != null && finding.sourcePublishedAt().isBefore(today)
        ? finding.sourcePublishedAt() : today;
    LocalDate validUntil = noticeService.defaultValidUntil(finding.kind(), validFrom);
    boolean expired = validUntil != null && validUntil.isBefore(today);
    OffsetDateTime now = OffsetDateTime.now();
    NoticeSeverity severity = finding.kind() == NoticeKind.RECALL && finding.severity() == NoticeSeverity.HIGH
        ? NoticeSeverity.HIGH : NoticeSeverity.INFO;
    ProductNotice notice = noticeRepository.save(ProductNotice.builder()
        .kind(finding.kind())
        .sentiment(finding.kind().sentiment())
        .severity(severity)
        .status(NoticeStatus.DRAFT)
        .origin(NoticeOrigin.AGENT)
        .lang(primaryLang)
        .country(country(finding.country()))
        .title(primary.title())
        .body(primary.body())
        .sourceUrl(finding.sourceUrl().trim())
        .sourceName(truncate(blankToNull(finding.sourceName()), 200))
        .sourcePublishedAt(finding.sourcePublishedAt())
        .validFrom(validFrom)
        .validUntil(validUntil)
        .moderatorNote(truncate(blankToNull(finding.moderatorNote()), 2000))
        .createdAt(now)
        .updatedAt(now)
        .source(source)
        .sourceKey(sourceKey)
        .sourceLang(lang(finding.sourceLang()))
        .official(official)
        .confidence(confidence(finding.confidence()))
        .build());
    List<ProductNoticeTranslation> translations = new ArrayList<>();
    // Primární jazyk je jen v product_notice.title/body (jeden zdroj pravdy, stejně jako editor).
    texts.entrySet().stream().filter(e -> !e.getKey().equals(primaryLang)).forEach(e -> translations.add(
        ProductNoticeTranslation.builder()
        .noticeId(notice.getId()).lang(e.getKey()).title(e.getValue().title()).body(e.getValue().body())
        .machineTranslated(true).build()));
    translationRepository.saveAll(translations);
    for (VerifiedSubject s : subjects) {
      if (s.gtins().isEmpty()) {
        if (s.name() != null || s.brand() != null || s.model() != null) {
          saveSubject(notice.getId(), null, s);
        }
      } else {
        s.gtins().forEach(g -> saveSubject(notice.getId(), g, s));
      }
    }

    // --- párování
    List<CreatedProduct> created = new ArrayList<>();
    Map<Long, LinkDraft> links = new LinkedHashMap<>();
    Category hintCategory = rootCategory(finding.categorySlug());
    Category category = null;
    for (VerifiedSubject s : subjects) {
      boolean matchedByEan = false;
      for (String gtin : s.gtins()) {
        Optional<ProductCode> code = productCodeRepository.findFirstByCodeAndCodeType(gtin, CodeType.GTIN);
        Product product = code.map(this::linkableProduct).orElse(null);
        OffProduct off = null;
        if (code.isPresent() && product == null) {
          // Kód patří zboží, na které vazba nesmí (zamítnuté). Druhé zboží se stejným EAN
          // vzniknout nemůže (uq_product_code_code_type_chain) — pokus by shodil celý nález
          // i s ostatními platnými vazbami. Nález se uloží bez této vazby.
          log.info("Nález {}/{}: EAN {} patří zboží, které nejde propojit — bez vazby", source, sourceKey, gtin);
        } else if (product == null) {
          off = offSnapshot(gtin);
          if (category == null && off != null) {
            category = rootCategory(off.getMappedCategorySlug());
          }
          if (official && canCreate(s, off)) {
            product = createAgentProduct(s, gtin, finding.sourceLang(), off, category != null ? category : hintCategory);
            if (product != null) {
              created.add(new CreatedProduct(product.getId(), gtin, product.getName()));
            }
          }
        }
        if (product != null) {
          matchedByEan = true;
          if (category == null) {
            category = productRootCategory(product);
          }
          links.merge(product.getId(), new LinkDraft(product.getId(), s.lotText(), official
              ? NoticeLinkStatus.CONFIRMED : NoticeLinkStatus.SUGGESTED, NoticeMatchMethod.EAN_EXACT, 1.0,
              "EAN " + gtin + " uvádí zdroj"), LinkDraft::merge);
        }
      }
      if (!matchedByEan) {
        for (LinkDraft suggestion : suggestByName(s)) {
          links.putIfAbsent(suggestion.productId(), suggestion);
        }
      }
    }
    if (category == null) {
      category = hintCategory;
    }
    notice.setCategoryId(category == null ? null : category.getId());
    saveLinks(notice.getId(), links.values());

    if (official && primary.title().length() > 0 && primary.body().length() > 0) {
      notice.setStatus(NoticeStatus.PUBLISHED);
      notice.setAutoPublished(true);
      notice.setPublishedAt(now);
    }
    noticeRepository.save(notice);
    closeItems(finding, notice.getId());
    List<Long> confirmed = links.values().stream().filter(l -> l.status() == NoticeLinkStatus.CONFIRMED)
        .map(LinkDraft::productId).toList();
    int suggested = (int) links.values().stream().filter(l -> l.status() == NoticeLinkStatus.SUGGESTED).count();
    String outcome = notice.getStatus() != NoticeStatus.PUBLISHED ? "QUEUED"
        : expired ? "PUBLISHED_EXPIRED"
        : confirmed.isEmpty() ? "PUBLISHED_UNLINKED" : "PUBLISHED_LINKED";
    return new FindingResult(sourceKey, notice.getId(), outcome, notice.getStatus(), created, confirmed, suggested,
        rejectedEans, category == null ? null : category.getSlug(), null);
  }

  /**
   * C — nově vzniklé zboží spáruje s uloženými nálezy. Běží po commitu založení ve vlastní
   * transakci: chyba párování nesmí shodit založení zboží (sken u kasy), jen se zaloguje.
   */
  @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
  @Transactional(propagation = Propagation.REQUIRES_NEW)
  public void onProductCreated(ProductCreatedEvent event) {
    matchAfterCommit(event.productId());
  }

  /** Existující zboží dostalo první EAN — stejné párování jako u nového zboží. */
  @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
  @Transactional(propagation = Propagation.REQUIRES_NEW)
  public void onProductGtinAdded(ProductGtinAddedEvent event) {
    matchAfterCommit(event.productId());
  }

  private void matchAfterCommit(Long productId) {
    try {
      matchProduct(productId);
    } catch (RuntimeException e) {
      log.warn("Párování zboží {} s nálezy selhalo: {}", productId, e.getMessage(), e);
    }
  }

  /**
   * Spáruje zboží s nálezy: přesná shoda EAN s úředním zveřejněným nálezem → CONFIRMED, jinak
   * (neúřední, návrh, podobnost názvu u zboží bez EAN) SUGGESTED do fronty. Opakované volání
   * nic nezdvojí. Vrací počet nových vazeb.
   */
  @Transactional
  public int matchProduct(Long productId) {
    Product product = productRepository.findById(productId).orElse(null);
    if (product == null || !ProductVisibilityCheck.linkable(product)) {
      return 0;
    }
    List<String> gtins = productCodeRepository.findByProductId(productId).stream()
        .filter(c -> c.getCodeType() == CodeType.GTIN).map(ProductCode::getCode).toList();
    Map<Long, LinkDraft> byNotice = new LinkedHashMap<>();
    if (!gtins.isEmpty()) {
      List<ProductNoticeSubject> subjects = subjectRepository.findByGtin14In(gtins);
      Map<Long, ProductNotice> notices = new HashMap<>();
      noticeRepository.findAllById(subjects.stream().map(ProductNoticeSubject::getNoticeId).distinct().toList())
          .forEach(n -> notices.put(n.getId(), n));
      for (ProductNoticeSubject subject : subjects) {
        ProductNotice notice = notices.get(subject.getNoticeId());
        if (notice == null || !matchable(notice)) continue;
        boolean auto = notice.isOfficial() && notice.getStatus() == NoticeStatus.PUBLISHED;
        byNotice.merge(notice.getId(), new LinkDraft(productId, subject.getLotText(),
            auto ? NoticeLinkStatus.CONFIRMED : NoticeLinkStatus.SUGGESTED, NoticeMatchMethod.EAN_EXACT, 1.0,
            "EAN " + subject.getGtin14() + " uvádí zdroj"), LinkDraft::merge);
      }
    } else if (product.getName() != null) {
      // Zboží bez EAN: jen návrh podle podobnosti se zbožím ze zdrojů bez EAN.
      String brand = product.getBrand() == null ? "" : product.getBrand().getName();
      String query = (brand + " " + product.getName()).trim();
      jdbc.query("""
          SELECT s.notice_id, s.lot_text,
                 similarity(core.norm_text(coalesce(s.brand, '') || ' ' || coalesce(s.model, s.name, '')),
                            core.norm_text(:q)) AS score
          FROM core.product_notice_subject s
          JOIN core.product_notice n ON n.id = s.notice_id
          WHERE s.gtin14 IS NULL
            AND n.status IN ('DRAFT', 'PUBLISHED')
            AND n.created_at >= CURRENT_TIMESTAMP - make_interval(days => :days)
            AND similarity(core.norm_text(coalesce(s.brand, '') || ' ' || coalesce(s.model, s.name, '')),
                           core.norm_text(:q)) >= :threshold
          ORDER BY score DESC
          LIMIT :limit
          """, new MapSqlParameterSource()
          .addValue("q", query)
          .addValue("days", properties.getMatch().getFuzzyLookbackDays())
          .addValue("threshold", properties.getMatch().getFuzzyThreshold())
          .addValue("limit", properties.getMatch().getMaxSuggestions()), rs -> {
            byNotice.putIfAbsent(rs.getLong("notice_id"), new LinkDraft(productId, rs.getString("lot_text"),
                NoticeLinkStatus.SUGGESTED, NoticeMatchMethod.FUZZY, rs.getDouble("score"), "Podobný název"));
          });
    }
    int added = 0;
    for (Map.Entry<Long, LinkDraft> e : byNotice.entrySet()) {
      added += saveLinks(e.getKey(), List.of(e.getValue()));
    }
    return added;
  }

  // --- pomocné

  private record VerifiedSubject(String name, String brand, String model, List<String> gtins, String lotText) {
  }

  /**
   * Vazba před zápisem; víc subjektů na stejné zboží se spojí. Stejná pravidla jako sloučení
   * zboží (ProductMergeService.mergeNoticeLinks): při rozdílném stavu vyhraje potvrzená vazba
   * CELÁ — šarže i původ (metoda, důvod). Šarže z nepotvrzeného návrhu (podobnost názvu) se
   * nesmí zveřejnit a návrh bez šarže nesmí přesnou shodu rozšířit na celé zboží. Při stejném
   * stavu: jedna bez šarže → celé zboží, jinak se šarže spojí.
   */
  record LinkDraft(Long productId, String lotText, NoticeLinkStatus status, NoticeMatchMethod method,
      double confidence, String reason) {
    LinkDraft merge(LinkDraft other) {
      if (status != other.status) {
        return status == NoticeLinkStatus.CONFIRMED ? this : other;
      }
      String lot = lotText == null || other.lotText == null ? null
          : lotText.equals(other.lotText) ? lotText : lotText + "; " + other.lotText;
      LinkDraft stronger = other.confidence > confidence ? other : this;
      return new LinkDraft(productId, lot, status, stronger.method, stronger.confidence, stronger.reason);
    }
  }

  /**
   * Zapíše vazby, které ještě neexistují (unikátní (notice, product, chain)). Existující
   * SUGGESTED vazbu povýší na CONFIRMED jen přesná shoda EAN. Šarže delší než limit → celé
   * zboží (širší varování, ne užší) a poznámka moderátorovi, stejně jako u návrhů.
   */
  private int saveLinks(Long noticeId, Collection<LinkDraft> drafts) {
    if (drafts.isEmpty()) return 0;
    Map<Long, ProductNoticeLink> existing = new HashMap<>();
    linkRepository.findByNoticeIdInOrderByIdAsc(List.of(noticeId)).stream()
        .filter(l -> l.getChainId() == null && l.getProductId() != null)
        .forEach(l -> existing.put(l.getProductId(), l));
    int added = 0;
    List<String> overflow = new ArrayList<>();
    for (LinkDraft d : drafts) {
      ProductNoticeLink old = existing.get(d.productId());
      String lot = d.lotText();
      if (lot != null && lot.length() > ProductNoticeService.MAX_LOT) {
        lot = null;
      }
      if (old != null) {
        if (old.getStatus() == NoticeLinkStatus.SUGGESTED && d.status() == NoticeLinkStatus.CONFIRMED
            && d.method() == NoticeMatchMethod.EAN_EXACT) {
          // Povýšená vazba přebírá šarži i původ z přesné shody — šarže z návrhu podle názvu
          // nikdo nepotvrdil (LinkDraft.merge).
          if (lot == null && d.lotText() != null) {
            overflow.add(d.lotText());
          }
          old.setStatus(NoticeLinkStatus.CONFIRMED);
          old.setMatchMethod(NoticeMatchMethod.EAN_EXACT);
          old.setLotText(lot);
          old.setConfidence(confidence(d.confidence()));
          old.setReason(truncate(d.reason(), 500));
          linkRepository.save(old);
        }
        continue;
      }
      if (lot == null && d.lotText() != null) {
        overflow.add(d.lotText());
      }
      linkRepository.save(ProductNoticeLink.builder()
          .noticeId(noticeId)
          .productId(d.productId())
          .lotText(lot)
          .status(d.status())
          .matchMethod(d.method())
          .confidence(confidence(d.confidence()))
          .reason(truncate(d.reason(), 500))
          .build());
      added++;
    }
    if (!overflow.isEmpty()) {
      noticeRepository.findById(noticeId).ifPresent(n -> {
        String note = "Šarže se nevešly do " + ProductNoticeService.MAX_LOT
            + " znaků, vazba je na celé zboží — zúž ji podle zdroje: " + String.join(" | ", overflow);
        n.setModeratorNote(truncate(n.getModeratorNote() == null ? note : n.getModeratorNote() + "\n" + note, 2000));
        noticeRepository.save(n);
      });
    }
    return added;
  }

  /** B — návrhy podle značky + modelu (přesně) a podobnosti názvu. Vždy SUGGESTED. */
  private List<LinkDraft> suggestByName(VerifiedSubject s) {
    List<LinkDraft> result = new ArrayList<>();
    Set<Long> seen = new HashSet<>();
    int limit = properties.getMatch().getMaxSuggestions();
    if (s.brand() != null && s.model() != null) {
      jdbc.query("""
          SELECT p.id FROM core.product p JOIN core.brand b ON b.id = p.brand_id
          WHERE p.status IN ('ACTIVE', 'DRAFT') AND p.hidden_at IS NULL
            AND core.norm_text(b.name) = core.norm_text(:brand)
            AND strpos(core.norm_text(p.name), core.norm_text(:model)) > 0
          ORDER BY p.id LIMIT :limit
          """, new MapSqlParameterSource().addValue("brand", s.brand()).addValue("model", s.model())
          .addValue("limit", limit), rs -> {
            long id = rs.getLong(1);
            if (seen.add(id)) {
              result.add(new LinkDraft(id, s.lotText(), NoticeLinkStatus.SUGGESTED, NoticeMatchMethod.BRAND_MODEL,
                  0.9, "Shoda značky a modelu"));
            }
          });
    }
    String query = String.join(" ", Objects.requireNonNullElse(s.brand(), ""),
        s.model() != null ? s.model() : Objects.requireNonNullElse(s.name(), "")).trim();
    if (query.length() >= 3 && result.size() < limit) {
      jdbc.query("""
          SELECT p.id, similarity(core.norm_text(coalesce(b.name, '') || ' ' || p.name), core.norm_text(:q)) AS score
          FROM core.product p LEFT JOIN core.brand b ON b.id = p.brand_id
          WHERE p.status IN ('ACTIVE', 'DRAFT') AND p.hidden_at IS NULL AND p.name IS NOT NULL
            AND core.norm_text(p.name) % core.norm_text(:q)
            AND similarity(core.norm_text(coalesce(b.name, '') || ' ' || p.name), core.norm_text(:q)) >= :threshold
          ORDER BY score DESC, p.id LIMIT :limit
          """, new MapSqlParameterSource().addValue("q", query)
          .addValue("threshold", properties.getMatch().getFuzzyThreshold())
          .addValue("limit", limit), rs -> {
            long id = rs.getLong("id");
            if (seen.add(id) && result.size() < limit) {
              result.add(new LinkDraft(id, s.lotText(), NoticeLinkStatus.SUGGESTED, NoticeMatchMethod.FUZZY,
                  rs.getDouble("score"), "Podobný název"));
            }
          });
    }
    return result;
  }

  /** Zboží, na které smí vazba ukazovat (sloučené → cíl), nebo null (zamítnuté). */
  private Product linkableProduct(ProductCode code) {
    Map<Long, Long> linkable = noticeService.linkableProducts(List.of(code.getProduct().getId()));
    Long id = linkable.get(code.getProduct().getId());
    return id == null ? null : productRepository.findById(id).orElse(null);
  }

  /**
   * Snapshot OFF k EAN (název, značka, kategorie) — i ze sesterských databází (nepotravinové
   * zboží); dotazy sdílí limit se skenem, výpadek nevadí.
   */
  private OffProduct offSnapshot(String gtin) {
    try {
      OffLookupResult lookup = offService.lookupWithSisters(gtin);
      return lookup.status() == OffLookupStatus.FOUND ? lookup.product() : null;
    } catch (RuntimeException e) {
      log.info("OFF lookup {} pro nález selhal: {}", gtin, e.getMessage());
      return null;
    }
  }

  /** Zadání A: aspoň název a značka — ze zdroje, nebo dohledané podle EAN v Open Food Facts. */
  private static boolean canCreate(VerifiedSubject s, OffProduct off) {
    boolean offFound = off != null && off.getFetchStatus() == OffFetchStatus.FOUND;
    boolean name = s.name() != null || s.model() != null
        || (offFound && (off.getProductName() != null || !off.getNames().isEmpty()));
    boolean brand = s.brand() != null || (offFound && off.getBrandName() != null);
    return name && brand;
  }

  private Product createAgentProduct(VerifiedSubject s, String gtin, String sourceLang, OffProduct off,
      Category category) {
    OffsetDateTime dayStart = ProductNoticeService.today().atStartOfDay(ProductNoticeService.ZONE).toOffsetDateTime();
    // Kontrola stropu a založení pod transakčním zámkem — dva souběžné /findings by jinak
    // oba načetly počet pod stropem a oba založily zboží.
    noticeRepository.lockAgentProducts();
    if (productRepository.countByCreatedViaAndCreatedAtAfter(ProductCreatedVia.AGENT, dayStart)
        >= properties.getMaxAgentProductsPerDay()) {
      log.warn("Denní strop zboží od agenta ({}) vyčerpán — EAN {} se spáruje až při skenu",
          properties.getMaxAgentProductsPerDay(), gtin);
      return null;
    }
    String name = s.name();
    if (name == null && s.model() != null) {
      name = s.model();
    } else if (name != null && s.model() != null && !name.toLowerCase(Locale.ROOT)
        .contains(s.model().toLowerCase(Locale.ROOT))) {
      name = name + " " + s.model();
    }
    return productCatalogService.agentProduct(name, lang(sourceLang), s.brand(), gtin, category,
        off, off == null ? null : offNetContentConverter.convert(off));
  }

  private Category rootCategory(String slug) {
    if (blankToNull(slug) == null) return null;
    return categoryRepository.findBySlug(slug.trim()).map(this::root).orElse(null);
  }

  private Category productRootCategory(Product product) {
    Product overlaid = productOverlayService.applyOverlay(product, null);
    Category category = overlaid.getCategory();
    return category == null ? null : root(category);
  }

  private Category root(Category category) {
    String path = category.getPath();
    String rootSlug = path == null ? category.getSlug() : path.split("/")[0];
    return rootSlug.equals(category.getSlug()) ? category : categoryRepository.findBySlug(rootSlug).orElse(category);
  }

  private static boolean matchable(ProductNotice n) {
    return n.getStatus() == NoticeStatus.PUBLISHED || n.getStatus() == NoticeStatus.DRAFT;
  }

  private void saveSubject(Long noticeId, String gtin, VerifiedSubject s) {
    subjectRepository.save(ProductNoticeSubject.builder()
        .noticeId(noticeId).gtin14(gtin).name(s.name()).brand(s.brand()).model(s.model())
        .lotText(truncate(s.lotText(), MAX_SUBJECT_LOT)).build());
  }

  private void closeItems(Finding finding, Long noticeId) {
    if (finding.items() == null) return;
    for (NoticeAgentService.SourceItem item : finding.items()) {
      if (item == null || blankToNull(item.url()) == null || blankToNull(item.contentHash()) == null) continue;
      jdbc.update("""
          UPDATE ai.notice_source_item
          SET notice_id = :id, processed_at = COALESCE(processed_at, CURRENT_TIMESTAMP)
          WHERE url = :url AND content_hash = :hash
          """, new MapSqlParameterSource().addValue("id", noticeId)
          .addValue("url", truncate(item.url().trim(), 1000)).addValue("hash", truncate(item.contentHash().trim(), 64)));
    }
  }

  private String validate(Finding f) {
    if (f == null) return "EMPTY";
    if (blankToNull(f.source()) == null || blankToNull(f.sourceKey()) == null) return "SOURCE_REQUIRED";
    if (f.kind() == null) return "KIND_REQUIRED";
    String url = blankToNull(f.sourceUrl());
    if (url == null || !ProductNoticeService.isHttpUrl(url)) return "SOURCE_URL_INVALID";
    if (cleanTexts(f.texts()).isEmpty()) return "TEXT_REQUIRED";
    if (f.evidence() != null && f.evidence().length() > MAX_EVIDENCE) return "EVIDENCE_TOO_LONG";
    return null;
  }

  private static FindingResult error(Finding f, String code) {
    String key = f == null ? null : f.sourceKey();
    return new FindingResult(key, null, "ERROR", null, List.of(), List.of(), 0, List.of(), null, code);
  }

  /** Jen jazyky appky, neprázdný titulek i text; titulek ≤ 120, shrnutí ≤ 300 znaků. */
  private Map<String, FindingText> cleanTexts(Map<String, FindingText> texts) {
    Map<String, FindingText> result = new LinkedHashMap<>();
    if (texts == null) return result;
    for (String lang : i18nProperties.getSupportedLocales()) {
      FindingText t = texts.get(lang);
      if (t == null) continue;
      String title = trimToEmpty(t.title());
      String body = trimToEmpty(t.body());
      if (title.isEmpty() || body.isEmpty()) continue;
      result.put(lang, new FindingText(shorten(title, ProductNoticeService.MAX_TITLE), shorten(body, MAX_SUMMARY)));
    }
    return result;
  }

  /** Primární text: výchozí jazyk appky (fallback celé appky), jinak první dostupný. */
  private String primaryLang(Map<String, FindingText> texts) {
    String fallback = i18nProperties.getSupportedLocales().getFirst();
    return texts.containsKey(fallback) ? fallback : texts.keySet().iterator().next();
  }

  static String shorten(String text, int max) {
    if (text.length() <= max) return text;
    int cut = text.lastIndexOf(' ', max - 1);
    return (cut > max / 2 ? text.substring(0, cut) : text.substring(0, max - 1)).stripTrailing() + "…";
  }

  /**
   * EAN projde jen s platnou kontrolní číslicí GS1, mimo omezený oběh a když se jeho číslice
   * vyskytují v důkazu (text/strukturovaná data zdroje) jako samostatné číslo — mezery a
   * pomlčky uvnitř čísla se ignorují („8 590000 123456"). Vrací GTIN-14 nebo null.
   */
  static String verifyEan(String ean, Set<String> evidenceNumbers) {
    if (ean == null) return null;
    String digits = ean.replaceAll("[\\s-]", "");
    if (!GtinNormalization.isGlobalGtin(digits)) return null;
    String gtin = GtinNormalization.toGtin14(digits);
    for (String number : evidenceNumbers) {
      if (number.equals(digits) || (number.length() >= 8 && GtinNormalization.toGtin14(number).equals(gtin))) {
        return gtin;
      }
    }
    return null;
  }

  private static String verifyEan(String ean, String evidence) {
    return verifyEan(ean, numbersIn(evidence));
  }

  private static String normalizeEvidence(String evidence) {
    return evidence == null ? "" : evidence;
  }

  /** Všechna čísla v textu, s vynechanými mezerami/pomlčkami mezi číslicemi. */
  static Set<String> numbersIn(String text) {
    Set<String> result = new HashSet<>();
    Matcher m = DIGIT_RUN.matcher(text);
    while (m.find()) {
      String run = m.group();
      result.add(run.replaceAll("[ \\u00a0-]", ""));
      // Seznam kódů oddělených mezerou („4006381333931 4006381333948") je taky víc čísel.
      for (String part : run.split("[ \\u00a0-]+")) {
        result.add(part);
      }
    }
    return result;
  }

  private String country(String value) {
    String c = blankToNull(value);
    return c != null && c.matches("[A-Za-z]{2}") ? c.toUpperCase(Locale.ROOT) : "EU";
  }

  private static String lang(String value) {
    String l = blankToNull(value);
    return l != null && l.matches("[A-Za-z]{2}") ? l.toLowerCase(Locale.ROOT) : null;
  }

  private static BigDecimal confidence(Double value) {
    return value == null || value.isNaN() ? null
        : BigDecimal.valueOf(Math.clamp(value, 0.0, 1.0)).setScale(2, RoundingMode.HALF_UP);
  }

  /** Stejná viditelnost jako vazba (ACTIVE/DRAFT) — sloučené a zamítnuté se nepárují. */
  private static final class ProductVisibilityCheck {
    static boolean linkable(Product p) {
      return p.getStatus() == cz.kvalitacena.db.entity.ProductStatus.ACTIVE
          || p.getStatus() == cz.kvalitacena.db.entity.ProductStatus.DRAFT;
    }
  }
}
