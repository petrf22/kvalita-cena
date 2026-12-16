package cz.kvalitacena.service;

import cz.kvalitacena.controller.CreateProductInput;
import cz.kvalitacena.db.entity.AppUser;
import cz.kvalitacena.db.entity.AppUserStatus;
import cz.kvalitacena.db.entity.Brand;
import cz.kvalitacena.db.entity.Category;
import cz.kvalitacena.db.entity.CodeType;
import cz.kvalitacena.db.entity.NoticeKind;
import cz.kvalitacena.db.entity.NoticeLinkStatus;
import cz.kvalitacena.db.entity.NoticeMatchMethod;
import cz.kvalitacena.db.entity.NoticeSeverity;
import cz.kvalitacena.db.entity.NoticeStatus;
import cz.kvalitacena.db.entity.OffFetchStatus;
import cz.kvalitacena.db.entity.OffProduct;
import cz.kvalitacena.db.entity.Product;
import cz.kvalitacena.db.entity.ProductCode;
import cz.kvalitacena.db.entity.ProductCreatedVia;
import cz.kvalitacena.db.entity.ProductScope;
import cz.kvalitacena.db.entity.ProductStatus;
import cz.kvalitacena.db.entity.Store;
import cz.kvalitacena.db.entity.StoreStatus;
import cz.kvalitacena.db.entity.UnitBase;
import cz.kvalitacena.db.repo.AppUserRepository;
import cz.kvalitacena.db.repo.CategoryRepository;
import cz.kvalitacena.db.repo.OffProductRepository;
import cz.kvalitacena.db.repo.ProductCodeRepository;
import cz.kvalitacena.db.repo.ProductRepository;
import cz.kvalitacena.db.repo.StoreRepository;
import cz.kvalitacena.service.NoticeMatchingService.Finding;
import cz.kvalitacena.service.NoticeMatchingService.FindingResult;
import cz.kvalitacena.service.NoticeMatchingService.FindingSubject;
import cz.kvalitacena.service.NoticeMatchingService.FindingText;
import cz.kvalitacena.service.NoticeMatchingService.FindingsRequest;
import cz.kvalitacena.service.ProductNoticeService.ListFilter;
import cz.kvalitacena.service.ProductNoticeService.NoticeView;
import cz.kvalitacena.service.ProductNoticeService.OwnedMatch;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Nálezy denního agenta (docs/upozorneni.md, „Nálezy z úředních zdrojů a testů") — sdílená
 * služba {@link NoticeMatchingService} pro zakládání (A), párování bez EAN (B) a párování
 * nového zboží (C), a informování uživatele o jeho zboží. Test není {@code @Transactional},
 * aby se po commitu spustilo párování nového zboží ({@link ProductCreatedEvent}).
 */
@Testcontainers
@SpringBootTest
class NoticeFindingsIntegrationTest {

  @Container
  static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:17");

  @DynamicPropertySource
  static void registerProperties(DynamicPropertyRegistry registry) {
    registry.add("spring.datasource.url", postgres::getJdbcUrl);
    registry.add("spring.datasource.username", postgres::getUsername);
    registry.add("spring.datasource.password", postgres::getPassword);
    registry.add("spring.docker.compose.enabled", () -> false);
    // Bez sítě: OFF odpovídá jen z uloženého snapshotu.
    registry.add("app.external.open-food-facts.enabled", () -> false);
  }

  @Autowired
  private NoticeMatchingService matchingService;
  @Autowired
  private ProductNoticeService noticeService;
  @Autowired
  private ProductCatalogService catalogService;
  @Autowired
  private ProductRepository productRepository;
  @Autowired
  private ProductCodeRepository productCodeRepository;
  @Autowired
  private CategoryRepository categoryRepository;
  @Autowired
  private BrandResolutionService brandResolutionService;
  @Autowired
  private StoreRepository storeRepository;
  @Autowired
  private AppUserRepository appUserRepository;
  @Autowired
  private OffProductRepository offProductRepository;
  @Autowired
  private JdbcTemplate jdbcTemplate;

  @AfterEach
  void resetLocale() {
    LocaleContextHolder.resetLocaleContext();
  }

  // --- A

  @Test
  void officialFindingWithEanCreatesProductLinksAndPublishes() {
    String ean = randomEan();
    FindingResult result = record(finding("SAFETY_GATE", "DE", NoticeKind.RECALL,
        new FindingSubject("Spielzeugauto Turbo", "ToyCorp", "TX-1", List.of(ean), null),
        "Produkt: Spielzeugauto Turbo, Marke ToyCorp, Modell TX-1, EAN " + ean, "detske-zbozi"));

    assertThat(result.outcome()).isEqualTo("PUBLISHED_LINKED");
    assertThat(result.createdProducts()).hasSize(1);
    Product product = productRepository.findById(result.createdProducts().getFirst().id()).orElseThrow();
    assertThat(product.getCreatedVia()).isEqualTo(ProductCreatedVia.AGENT);
    assertThat(product.getStatus()).isEqualTo(ProductStatus.DRAFT);
    assertThat(product.getCreatedByUserId()).isNull();
    assertThat(product.getName()).isEqualTo("Spielzeugauto Turbo TX-1");
    assertThat(productCodeRepository.findFirstByCodeAndCodeType(GtinNormalization.toGtin14(ean), CodeType.GTIN))
        .isPresent();

    NoticeView notice = noticeService.moderationDetail(result.noticeId());
    assertThat(notice.status()).isEqualTo(NoticeStatus.PUBLISHED);
    assertThat(notice.autoPublished()).isTrue();
    assertThat(notice.official()).isTrue();
    assertThat(notice.links()).singleElement().satisfies(l -> {
      assertThat(l.productId()).isEqualTo(product.getId());
      assertThat(l.status()).isEqualTo(NoticeLinkStatus.CONFIRMED);
      assertThat(l.matchMethod()).isEqualTo(NoticeMatchMethod.EAN_EXACT);
    });
    assertThat(noticeService.activeForProducts(List.of(product.getId()))).containsKey(product.getId());
    assertThat(result.categorySlug()).isEqualTo("detske-zbozi");
  }

  @Test
  void existingProductIsLinkedWithoutCreatingAnother() {
    String ean = randomEan();
    Product existing = persistProduct("Kakao " + UUID.randomUUID(), ean);
    FindingResult result = record(finding("RASFF", "PL", NoticeKind.RECALL,
        new FindingSubject("Kakao", "Marka", null, List.of(ean), "L123"), "EAN: " + ean, null));

    assertThat(result.createdProducts()).isEmpty();
    assertThat(result.confirmedProductIds()).containsExactly(existing.getId());
    assertThat(noticeService.moderationDetail(result.noticeId()).links().getFirst().lotText()).isEqualTo("L123");
  }

  @Test
  void eanNotInSourceIsDroppedAndNothingIsCreated() {
    String ean = randomEan();
    FindingResult result = record(finding("SAFETY_GATE", "FR", NoticeKind.RECALL,
        new FindingSubject("Lampe", "LuxCo", "L-9", List.of(ean), null), "Lampe LuxCo L-9, bez kódu", null));

    assertThat(result.rejectedEans()).containsExactly(ean);
    assertThat(result.createdProducts()).isEmpty();
    // Úřední nález bez vazby se zveřejní v přehledu „Nová upozornění".
    assertThat(result.outcome()).isEqualTo("PUBLISHED_UNLINKED");
    assertThat(productCodeRepository.findFirstByCodeAndCodeType(GtinNormalization.toGtin14(ean), CodeType.GTIN))
        .isEmpty();
  }

  @Test
  void webFindingGoesToQueueEvenWithMatchingEan() {
    String ean = randomEan();
    Product existing = persistProduct("Jogurt " + UUID.randomUUID(), ean);
    String missing = randomEan();
    FindingResult result = record(finding("WEB_TESTS", "DE", NoticeKind.TEST_POSITIVE,
        new FindingSubject("Jogurt", "Milchhof", null, List.of(ean, missing), null),
        "Testsieger Jogurt EAN " + ean + " und " + missing, null));

    assertThat(result.status()).isEqualTo(NoticeStatus.DRAFT);
    assertThat(result.outcome()).isEqualTo("QUEUED");
    assertThat(result.createdProducts()).isEmpty();
    assertThat(noticeService.moderationDetail(result.noticeId()).links()).singleElement().satisfies(l -> {
      assertThat(l.productId()).isEqualTo(existing.getId());
      assertThat(l.status()).isEqualTo(NoticeLinkStatus.SUGGESTED);
    });
    assertThat(productCodeRepository.findFirstByCodeAndCodeType(GtinNormalization.toGtin14(missing), CodeType.GTIN))
        .isEmpty();
  }

  @Test
  void eanKnownToOpenFoodFactsCreatesProductWithoutCopyingOffValues() {
    String ean = randomEan();
    offProductRepository.saveAndFlush(OffProduct.builder().gtin(GtinNormalization.toGtin14(ean))
        .fetchStatus(OffFetchStatus.FOUND).productName("OFF název").brandName("OFF značka")
        .mappedCategorySlug("potraviny").fetchedAt(OffsetDateTime.now()).build());
    // Zdroj neuvádí značku — dohledá se podle EAN v Open Food Facts.
    FindingResult result = record(finding("SAFETY_GATE", "AT", NoticeKind.RECALL,
        new FindingSubject(null, null, null, List.of(ean), null), "GTIN " + ean, null));

    assertThat(result.createdProducts()).hasSize(1);
    Product product = productRepository.findById(result.createdProducts().getFirst().id()).orElseThrow();
    assertThat(product.getName()).isNull();
    assertThat(product.getBrand()).isNull();
    assertThat(product.getCategory()).isNull();
    assertThat(result.categorySlug()).isEqualTo("potraviny");
  }

  // --- B

  @Test
  void findingWithoutEanSuggestsByBrandAndModel() {
    String model = "Q" + ThreadLocalRandom.current().nextInt(100_000, 999_999);
    Brand brand = brandResolutionService.resolve("Brand " + UUID.randomUUID());
    Product product = persistProduct("Mixér " + model, null);
    product.setBrand(brand);
    productRepository.saveAndFlush(product);

    FindingResult result = record(finding("COI", "CZ", NoticeKind.RECALL,
        new FindingSubject("Mixér", brand.getName(), model, List.of(), null), "Mixér " + model, null));

    assertThat(result.outcome()).isEqualTo("PUBLISHED_UNLINKED");
    assertThat(result.suggestedLinks()).isEqualTo(1);
    NoticeView notice = noticeService.moderationDetail(result.noticeId());
    assertThat(notice.links()).singleElement().satisfies(l -> {
      assertThat(l.status()).isEqualTo(NoticeLinkStatus.SUGGESTED);
      assertThat(l.matchMethod()).isEqualTo(NoticeMatchMethod.BRAND_MODEL);
    });
    // Navržená vazba se veřejně neukáže, ale je ve frontě moderátora.
    assertThat(noticeService.activeForProducts(List.of(product.getId()))).isEmpty();
    assertThat(noticeService.moderationList(null, true, 100, 0).items()).extracting(NoticeView::id)
        .contains(result.noticeId());
  }

  // --- C

  @Test
  void productCreatedLaterIsLinkedToExistingFinding() {
    String ean = randomEan();
    FindingResult result = record(finding("LEBENSMITTELWARNUNG", "DE", NoticeKind.RECALL,
        new FindingSubject("Käse", null, null, List.of(ean), "LOT 7"), "EAN " + ean, null));
    // Bez značky se zboží samo nezaloží — počká na první sken.
    assertThat(result.createdProducts()).isEmpty();

    UUID user = persistUser();
    Category category = persistCategory();
    Product scanned = catalogService.create(new CreateProductInput("Sýr", "cs", List.of(), null, category.getId(),
        UnitBase.COUNT, null, null, null, false, null, ean), user);

    NoticeView notice = noticeService.moderationDetail(result.noticeId());
    assertThat(notice.links()).singleElement().satisfies(l -> {
      assertThat(l.productId()).isEqualTo(scanned.getId());
      assertThat(l.status()).isEqualTo(NoticeLinkStatus.CONFIRMED);
      assertThat(l.lotText()).isEqualTo("LOT 7");
    });
    assertThat(noticeService.activeForProducts(List.of(scanned.getId()))).containsKey(scanned.getId());
  }

  @Test
  void receiptItemWithEanIsLinkedToExistingFinding() {
    String ean = randomEan();
    FindingResult result = record(finding("WEB_TESTS", "AT", NoticeKind.TEST_POSITIVE,
        new FindingSubject("Müsli", null, null, List.of(ean), null), "EAN " + ean, null));
    AppUser user = appUserRepository.findByPublicUid(persistUser()).orElseThrow();
    Store store = storeRepository.saveAndFlush(Store.builder().name("Obchod " + UUID.randomUUID()).city("Praha")
        .country("CZ").status(StoreStatus.ACTIVE).build());

    Product item = catalogService.receiptItem("MUSLI", GtinNormalization.toGtin14(ean), persistCategory(),
        null, null, false, store, user, 50).product();

    // Neúřední nález: jen návrh do fronty.
    assertThat(noticeService.moderationDetail(result.noticeId()).links()).singleElement().satisfies(l -> {
      assertThat(l.productId()).isEqualTo(item.getId());
      assertThat(l.status()).isEqualTo(NoticeLinkStatus.SUGGESTED);
    });
  }

  // --- informování uživatele

  @Test
  void userWithSameEanSeesNoticeInOwnLanguageFromForeignSource() {
    String ean = randomEan();
    Product product = persistProduct("Paštika " + UUID.randomUUID(), ean);
    FindingResult result = record(finding("GIS", "PL", NoticeKind.RECALL,
        new FindingSubject("Pasztet", "Firma", null, List.of(ean), null), "Kod EAN " + ean, "potraviny"));
    Long userId = appUserRepository.findByPublicUid(persistUser()).orElseThrow().getId();
    persistMatchedReceiptLine(userId, product);
    Long otherUser = appUserRepository.findByPublicUid(persistUser()).orElseThrow().getId();

    LocaleContextHolder.setLocale(Locale.GERMAN);
    List<OwnedMatch> matches = noticeService.ownedMatches(userId, null, null);

    assertThat(matches).singleElement().satisfies(m -> {
      assertThat(m.productId()).isEqualTo(product.getId());
      assertThat(m.notice().id()).isEqualTo(result.noticeId());
      assertThat(m.notice().lang()).isEqualTo("de");
      assertThat(m.notice().title()).isEqualTo("Rückruf de");
      assertThat(m.notice().country()).isEqualTo("PL");
      assertThat(m.notice().sourceLang()).isEqualTo("pl");
    });
    assertThat(noticeService.ownedMatches(otherUser, null, null)).isEmpty();
    // Filtr kategorie se uplatní, země ne.
    assertThat(noticeService.ownedMatches(userId, null, List.of("drogerie"))).isEmpty();
    assertThat(noticeService.ownedMatches(userId, OffsetDateTime.now().plusMinutes(5), null)).isEmpty();
  }

  @Test
  void publicListFiltersByCountryAndCategory() {
    FindingResult pl = record(finding("GIS", "PL", NoticeKind.RECALL,
        new FindingSubject("Ser " + UUID.randomUUID(), null, null, List.of(), null), "x", "potraviny"));
    FindingResult other = record(finding("SAFETY_GATE", "PL", NoticeKind.RECALL,
        new FindingSubject("Lampa " + UUID.randomUUID(), null, null, List.of(), null), "x", null));

    List<Long> czOnly = noticeService.publicList(null, null, new ListFilter(List.of("CZ"), null), 100, 0).items()
        .stream().map(NoticeView::id).toList();
    List<Long> plFood = noticeService.publicList(null, null, new ListFilter(List.of("pl"), List.of("potraviny")),
        100, 0).items().stream().map(NoticeView::id).toList();
    List<Long> plOther = noticeService.publicList(null, null, new ListFilter(List.of("PL"), List.of("OTHER")),
        100, 0).items().stream().map(NoticeView::id).toList();

    assertThat(czOnly).doesNotContain(pl.noticeId(), other.noticeId());
    assertThat(plFood).contains(pl.noticeId()).doesNotContain(other.noticeId());
    assertThat(plOther).contains(other.noticeId()).doesNotContain(pl.noticeId());
  }

  // --- idempotence a dry-run

  @Test
  void sameSourceItemIsRecordedOnceAndDryRunWritesNothing() {
    String ean = randomEan();
    Finding f = finding("SAFETY_GATE", "IT", NoticeKind.RECALL,
        new FindingSubject("Bambola", "GiocoSrl", "B1", List.of(ean), null), "EAN " + ean, null);

    FindingResult dry = matchingService.recordFindings(new FindingsRequest(List.of(f)), true).results().getFirst();
    assertThat(dry.outcome()).isEqualTo("PUBLISHED_LINKED");
    assertThat(dry.createdProducts()).hasSize(1);
    assertThat(productCodeRepository.findFirstByCodeAndCodeType(GtinNormalization.toGtin14(ean), CodeType.GTIN))
        .isEmpty();

    FindingResult first = record(f);
    FindingResult again = record(f);
    assertThat(again.outcome()).isEqualTo("DUPLICATE");
    assertThat(again.noticeId()).isEqualTo(first.noticeId());
  }

  // --- pomocné

  private FindingResult record(Finding finding) {
    return matchingService.recordFindings(new FindingsRequest(List.of(finding)), false).results().getFirst();
  }

  private static Finding finding(String source, String country, NoticeKind kind, FindingSubject subject,
      String evidence, String categorySlug) {
    Map<String, FindingText> texts = new LinkedHashMap<>();
    for (String lang : List.of("cs", "sk", "en", "pl", "de")) {
      texts.put(lang, new FindingText((kind == NoticeKind.RECALL ? "Rückruf " : "Test ") + lang,
          "Shrnutí nálezu v jazyce " + lang + "."));
    }
    return new Finding(source, "key-" + UUID.randomUUID(), kind, NoticeSeverity.INFO, country,
        country.toLowerCase(Locale.ROOT), "https://example.org/" + UUID.randomUUID(), source, LocalDate.now(), 0.9,
        categorySlug, texts, List.of(subject), evidence, null, List.of());
  }

  /** Náhodný platný GTIN-13 (prefix 859, kontrolní číslice GS1). */
  static String randomEan() {
    StringBuilder digits = new StringBuilder("859");
    for (int i = 0; i < 9; i++) {
      digits.append(ThreadLocalRandom.current().nextInt(10));
    }
    int sum = 0;
    for (int i = digits.length() - 1, weight = 3; i >= 0; i--, weight = 4 - weight) {
      sum += (digits.charAt(i) - '0') * weight;
    }
    return digits.append((10 - sum % 10) % 10).toString();
  }

  private UUID persistUser() {
    String unique = UUID.randomUUID().toString();
    return appUserRepository.saveAndFlush(AppUser.builder()
        .publicUid(UUID.randomUUID()).emailHash(unique.getBytes()).emailEnc(unique.getBytes())
        .publicHandle(unique.substring(0, 30)).handleAdjective("blue").handleNoun("stork")
        .handleNumber((short) 1).status(AppUserStatus.ACTIVE).moderator(false).build()).getPublicUid();
  }

  private void persistMatchedReceiptLine(Long ownerId, Product product) {
    Long receiptId = jdbcTemplate.queryForObject("""
        INSERT INTO core.receipt (owner_user_id, consent_version, purchased_at)
        VALUES (?, 1, CURRENT_TIMESTAMP) RETURNING id
        """, Long.class, ownerId);
    jdbcTemplate.update("""
        INSERT INTO core.receipt_line (receipt_id, line_no, label_raw, product_id, status)
        VALUES (?, 1, 'PASZTET', ?, 'MATCHED')
        """, receiptId, product.getId());
  }

  private Category persistCategory() {
    return categoryRepository.saveAndFlush(Category.builder()
        .name("Nálezy kategorie " + UUID.randomUUID())
        .slug("finding-" + UUID.randomUUID())
        .path("finding-" + UUID.randomUUID())
        .build());
  }

  private Product persistProduct(String name, String ean) {
    Product product = productRepository.saveAndFlush(Product.builder()
        .name(name)
        .category(persistCategory())
        .unitBase(UnitBase.COUNT)
        .netContentBase(BigDecimal.ONE)
        .catalogScope(ProductScope.GLOBAL)
        .status(ProductStatus.ACTIVE)
        .build());
    if (ean != null) {
      productCodeRepository.saveAndFlush(ProductCode.builder().product(product)
          .code(GtinNormalization.toGtin14(ean)).codeType(CodeType.GTIN).primary(true).build());
    }
    return product;
  }
}
