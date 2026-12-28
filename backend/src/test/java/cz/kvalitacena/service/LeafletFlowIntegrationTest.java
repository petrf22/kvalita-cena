package cz.kvalitacena.service;

import cz.kvalitacena.controller.LeafletDetailView;
import cz.kvalitacena.controller.LeafletGraphQlController;
import cz.kvalitacena.controller.LeafletHeaderInput;
import cz.kvalitacena.controller.LeafletItemInput;
import cz.kvalitacena.controller.LeafletItemView;
import cz.kvalitacena.controller.LeafletSourceInput;
import cz.kvalitacena.controller.PriceAnnouncementView;
import cz.kvalitacena.db.entity.CodeType;
import cz.kvalitacena.db.entity.OffFetchStatus;
import cz.kvalitacena.db.entity.OffProduct;
import cz.kvalitacena.db.entity.ProductCode;
import cz.kvalitacena.db.entity.ProductStatus;
import cz.kvalitacena.db.entity.UnitBase;
import cz.kvalitacena.db.repo.OffProductRepository;
import cz.kvalitacena.db.repo.ProductCodeRepository;
import java.time.OffsetDateTime;
import cz.kvalitacena.db.entity.AppUser;
import cz.kvalitacena.db.entity.AppUserStatus;
import cz.kvalitacena.db.entity.LeafletFetchKind;
import cz.kvalitacena.db.entity.LeafletItemStatus;
import cz.kvalitacena.db.entity.LeafletStatus;
import cz.kvalitacena.db.entity.NetContentUom;
import cz.kvalitacena.db.entity.PriceKind;
import cz.kvalitacena.db.entity.Product;
import cz.kvalitacena.db.entity.ProductCreatedVia;
import cz.kvalitacena.db.entity.ProductScope;
import cz.kvalitacena.db.entity.QuantityBasis;
import cz.kvalitacena.db.repo.AppUserRepository;
import cz.kvalitacena.db.repo.ProductRepository;
import cz.kvalitacena.exception.AppException;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.UnauthorizedException;
import cz.kvalitacena.service.LeafletService.LeaseJob;
import cz.kvalitacena.service.LeafletService.RegisterResult;
import cz.kvalitacena.service.LeafletService.ResultItem;
import cz.kvalitacena.service.LeafletService.ResultRequest;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Akční letáky end-to-end nad reálným PostgreSQL (docs/letaky.md): agent vrací jen návrh,
 * zboží a oznámení vznikají až schválením moderátora v jedné transakci, oznámení nevstupuje
 * do agregátů, zdroje spravuje jen admin.
 */
@Testcontainers
@SpringBootTest
class LeafletFlowIntegrationTest {

  @Container
  static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:17");

  static Path mediaRoot;

  @DynamicPropertySource
  static void registerProperties(DynamicPropertyRegistry registry) throws IOException {
    mediaRoot = Files.createTempDirectory("leaflet-test");
    registry.add("spring.datasource.url", postgres::getJdbcUrl);
    registry.add("spring.datasource.username", postgres::getUsername);
    registry.add("spring.datasource.password", postgres::getPassword);
    registry.add("spring.docker.compose.enabled", () -> false);
    registry.add("app.media.root", () -> mediaRoot.toString());
  }

  @Autowired private LeafletService leafletService;
  @Autowired private LeafletGraphQlController api;
  @Autowired private PriceAnnouncementService announcementService;
  @Autowired private ProductMergeService productMergeService;
  @Autowired private AppUserRepository appUserRepository;
  @Autowired private ProductRepository productRepository;
  @Autowired private JdbcTemplate jdbcTemplate;
  @Autowired private OffProductRepository offProductRepository;
  @Autowired private ProductCodeRepository productCodeRepository;

  private final LocalDate today = LocalDate.now(ZoneId.of("Europe/Prague"));

  @BeforeEach
  void bindRequest() {
    RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(new MockHttpServletRequest()));
  }

  @AfterEach
  void unbindRequest() {
    RequestContextHolder.resetRequestAttributes();
  }

  @Test
  void agentProposesModeratorApprovesAndAnnouncementStaysOutOfAggregates() throws IOException {
    Authentication moderator = persist(b -> b.moderator(true));
    Long chainId = czChainId();
    Long leafletId = recognized(chainId, "jogurt-" + UUID.randomUUID(), List.of(
        item(1, "Jogurt bílý selský", "150", "G", "12.90", "PROMO", null, null, 0.95),
        item(1, "Pivo světlé výčepní", "500", "ML", null, "MULTIBUY", 3, "45.00", 0.9),
        item(2, "Nečitelná položka", null, null, "9.90", "PROMO", null, null, 0.2)));

    LeafletDetailView detail = api.moderationLeaflet(leafletId, moderator);
    assertThat(detail.status()).isEqualTo(LeafletStatus.RECOGNIZED);
    assertThat(detail.pages()).hasSize(2);
    assertThat(detail.items()).hasSize(3);
    // Model nic nepropojuje — product zůstává prázdný, dokud ho nezvolí moderátor.
    assertThat(detail.items()).allMatch(i -> i.product() == null && !i.createProduct());

    // Schválení s nerozhodnutou položkou neprojde.
    assertError(() -> api.approveLeaflet(leafletId, moderator), ErrorCode.LEAFLET_ITEMS_PENDING);

    LeafletItemView yogurt = detail.items().get(0);
    LeafletItemView beer = detail.items().get(1);
    api.updateLeafletItem(yogurt.id(), newProduct(yogurt, null), moderator);
    api.updateLeafletItem(beer.id(), newProduct(beer, null), moderator);
    api.setLeafletItemsStatus(List.of(yogurt.id(), beer.id()), LeafletItemStatus.APPROVED, moderator);
    api.setLeafletItemsStatus(List.of(detail.items().get(2).id()), LeafletItemStatus.SKIPPED, moderator);

    LeafletDetailView approved = api.approveLeaflet(leafletId, moderator);
    assertThat(approved.status()).isEqualTo(LeafletStatus.APPROVED);
    LeafletItemView approvedYogurt = approved.items().get(0);
    assertThat(approvedYogurt.announcementId()).isNotNull();
    assertThat(approved.items().get(2).announcementId()).isNull();

    Product created = productRepository.findById(approvedYogurt.product().getId()).orElseThrow();
    assertThat(created.getCreatedVia()).isEqualTo(ProductCreatedVia.LEAFLET);
    assertThat(created.getCatalogScope()).isEqualTo(ProductScope.CHAIN);
    assertThat(created.getScopeChain().getId()).isEqualTo(chainId);

    Map<Long, List<PriceAnnouncementView>> byProduct = announcementService
        .currentForProducts(List.of(created.getId(), approved.items().get(1).product().getId()));
    PriceAnnouncementView yogurtOffer = byProduct.get(created.getId()).getFirst();
    assertThat(yogurtOffer.priceAmount()).isEqualByComparingTo("12.90");
    assertThat(yogurtOffer.unitPrice()).isEqualByComparingTo("86.0000"); // 12,90 Kč / 0,15 kg
    assertThat(yogurtOffer.validFrom()).isEqualTo(today);
    PriceAnnouncementView beerOffer = byProduct.get(approved.items().get(1).product().getId()).getFirst();
    // MULTIBUY: součet za 3 kusy a gramáž × 3 → 45 / 1,5 l = 30 Kč/l (konvence observace).
    assertThat(beerOffer.priceAmount()).isEqualByComparingTo("45.00");
    assertThat(beerOffer.unitPrice()).isEqualByComparingTo("30.0000");

    // Oznámení nikdy nevstupuje do agregátů ani do observací (docs/letaky.md, „Zásady").
    assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM agg.price_current WHERE product_id = ?",
        Integer.class, created.getId())).isZero();
    assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM core.price_observation WHERE product_id = ?",
        Integer.class, created.getId())).isZero();

    // Stažení akci skryje.
    api.withdrawPriceAnnouncement(yogurtOffer.id(), "chybná cena", moderator);
    assertThat(announcementService.currentForProducts(List.of(created.getId()))).isEmpty();
  }

  @Test
  void duplicateOfferRollsBackWholeApproval() throws IOException {
    Authentication moderator = persist(b -> b.moderator(true));
    Long chainId = czChainId();
    String name = "Máslo " + UUID.randomUUID().toString().substring(0, 8);
    Long first = recognized(chainId, "a-" + UUID.randomUUID(), List.of(item(1, name, "250", "G", "39.90", "PROMO", null, null, 0.9)));
    approveAllAsNew(first, moderator);

    // Druhý leták: nová položka + táž akce od stejného dne → kolize vrátí i založení nového zboží.
    String fresh = "Sýr " + UUID.randomUUID().toString().substring(0, 8);
    Long second = recognized(chainId, "b-" + UUID.randomUUID(), List.of(
        item(1, fresh, "100", "G", "29.90", "PROMO", null, null, 0.9),
        item(1, name, "250", "G", "39.90", "PROMO", null, null, 0.9)));
    assertError(() -> approveAllAsNew(second, moderator), ErrorCode.LEAFLET_ANNOUNCEMENT_DUPLICATE);
    assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM core.product WHERE name = ?", Integer.class, fresh)).isZero();
    assertThat(api.moderationLeaflet(second, moderator).status()).isEqualTo(LeafletStatus.RECOGNIZED);
  }

  @Test
  void mergeMovesOffersToTargetAndListFiltersByStatus() throws IOException {
    Authentication moderator = persist(b -> b.moderator(true));
    Long chainId = czChainId();
    String suffix = UUID.randomUUID().toString().substring(0, 8);
    Long leafletId = recognized(chainId, "m-" + suffix, List.of(
        item(1, "Rohlík tukový " + suffix, "43", "G", "2.90", "PROMO", null, null, 0.9),
        item(1, "Rohlík máslový " + suffix, "43", "G", "2.90", "CLUB_CARD", null, null, 0.9)));
    assertThat(api.moderationLeaflets(LeafletStatus.RECOGNIZED, 100, 0, moderator).items())
        .anyMatch(l -> l.id().equals(leafletId) && l.pendingCount() == 2);
    assertThat(api.moderationLeaflets(null, 100, 0, moderator).totalCount()).isPositive();
    approveAllAsNew(leafletId, moderator);
    assertThat(api.moderationLeaflets(LeafletStatus.RECOGNIZED, 100, 0, moderator).items())
        .noneMatch(l -> l.id().equals(leafletId));

    List<LeafletItemView> items = api.moderationLeaflet(leafletId, moderator).items();
    Long source = items.get(1).product().getId();
    Long target = items.get(0).product().getId();
    productMergeService.merge(source, target, appUserRepository.findByPublicUid((java.util.UUID) moderator.getPrincipal())
        .orElseThrow().getId());
    assertThat(announcementService.currentForProducts(List.of(target)).get(target)).hasSize(2);
    assertThat(api.moderationLeaflet(leafletId, moderator).items())
        .allMatch(i -> i.product().getId().equals(target));
  }

  @Test
  void sameFileIsDeduplicatedAndStaleLeaseResultIgnored() throws IOException {
    Long chainId = czChainId();
    byte[] pdf = ("%PDF-1.4 test " + UUID.randomUUID()).getBytes();
    RegisterResult created = leafletService.register(pdf, "letak.pdf", null, null, chainId, null, null);
    RegisterResult again = leafletService.register(pdf, "letak.pdf", null, null, chainId, null, null);
    assertThat(created.created()).isTrue();
    assertThat(again.created()).isFalse();
    assertThat(again.id()).isEqualTo(created.id());

    LeaseJob job = leaseUntil(created.id());
    leafletService.submitResult(created.id(), new ResultRequest(job.leaseUntil().minusMinutes(1), null, null,
        today, today.plusDays(6), List.of(item(1, "Cokoli", null, null, "1.00", "PROMO", null, null, 0.5)), null));
    Authentication moderator = persist(b -> b.moderator(true));
    assertThat(api.moderationLeaflet(created.id(), moderator).status()).isEqualTo(LeafletStatus.PROCESSING);
  }

  @Test
  void offeredOpenFoodFactsProductUsesItsPublicNetContent() throws IOException {
    Authentication moderator = persist(b -> b.moderator(true));
    String gtin = GtinNormalization.toGtin14(NoticeFindingsIntegrationTest.randomEan());
    offProductRepository.saveAndFlush(OffProduct.builder().gtin(gtin).fetchStatus(OffFetchStatus.FOUND)
        .productName("Jogurt OFF").productQuantity(new BigDecimal("150")).productQuantityUnit("G")
        .fetchedAt(OffsetDateTime.now()).build());
    // Zboží z OFF má v core.product gramáž NULL — hodnoty OFF se do core nekopírují.
    Product yogurt = productRepository.saveAndFlush(Product.builder().unitBase(UnitBase.COUNT)
        .netContentBase(BigDecimal.ONE).catalogScope(ProductScope.GLOBAL).status(ProductStatus.ACTIVE).build());
    productCodeRepository.saveAndFlush(ProductCode.builder().product(yogurt).code(gtin).codeType(CodeType.GTIN)
        .primary(true).build());
    Long leafletId = recognized(czChainId(), "off-" + UUID.randomUUID(), List.of(
        item(1, "Jogurt", null, null, "15.00", "PROMO", null, null, 0.9)));
    LeafletItemView view = api.moderationLeaflet(leafletId, moderator).items().getFirst();
    api.updateLeafletItem(view.id(), newProduct(view, yogurt.getId()), moderator);
    api.setLeafletItemsStatus(List.of(view.id()), LeafletItemStatus.APPROVED, moderator);
    api.approveLeaflet(leafletId, moderator);

    Map<String, Object> announcement = jdbcTemplate.queryForMap(
        "SELECT net_content_base, unit_price FROM core.price_announcement WHERE product_id = ?", yogurt.getId());
    assertThat((BigDecimal) announcement.get("net_content_base")).isEqualByComparingTo("0.15");
    assertThat((BigDecimal) announcement.get("unit_price")).isEqualByComparingTo("100");
  }

  @Test
  void productOfAnotherChainCannotCarryTheOffer() throws IOException {
    Authentication moderator = persist(b -> b.moderator(true));
    List<Long> chains = jdbcTemplate.queryForList(
        "SELECT id FROM core.retail_chain WHERE country = 'CZ' ORDER BY id LIMIT 2", Long.class);
    String suffix = UUID.randomUUID().toString().substring(0, 8);
    Long other = recognized(chains.get(1), "jiny-" + suffix, List.of(
        item(1, "Klobása " + suffix, "300", "G", "59.90", "PROMO", null, null, 0.9)));
    approveAllAsNew(other, moderator);
    Long foreignProduct = api.moderationLeaflet(other, moderator).items().getFirst().product().getId();

    Long leafletId = recognized(chains.get(0), "vlastni-" + suffix, List.of(
        item(1, "Klobása " + suffix, "300", "G", "49.90", "PROMO", null, null, 0.9)));
    LeafletItemView view = api.moderationLeaflet(leafletId, moderator).items().getFirst();
    // Hned při výběru…
    assertError(() -> api.updateLeafletItem(view.id(), newProduct(view, foreignProduct), moderator),
        ErrorCode.LEAFLET_ITEM_PRODUCT_SCOPE);

    // …i při schválení, když se řetězec v hlavičce změní až po výběru zboží.
    Long ownLeaflet = recognized(chains.get(1), "zmena-" + suffix, List.of(
        item(1, "Klobása " + suffix, "300", "G", "45.90", "CLUB_CARD", null, null, 0.9)));
    LeafletItemView own = api.moderationLeaflet(ownLeaflet, moderator).items().getFirst();
    api.updateLeafletItem(own.id(), newProduct(own, foreignProduct), moderator);
    api.setLeafletItemsStatus(List.of(own.id()), LeafletItemStatus.APPROVED, moderator);
    api.updateLeafletHeader(ownLeaflet, new LeafletHeaderInput(chains.get(0), "Týden", today, today.plusDays(6)),
        moderator);
    assertError(() -> api.approveLeaflet(ownLeaflet, moderator), ErrorCode.LEAFLET_ITEM_PRODUCT_SCOPE);
  }

  @Test
  void samePackageReusesProductDifferentPackageNeedsModerator() throws IOException {
    Authentication moderator = persist(b -> b.moderator(true));
    Long chainId = czChainId();
    String name = "Máslo " + UUID.randomUUID().toString().substring(0, 8);
    Long first = recognized(chainId, "m1-" + UUID.randomUUID(), List.of(item(1, name, "250", "G", "49.90", "PROMO", null, null, 0.9)));
    approveAllAsNew(first, moderator);
    Long product = api.moderationLeaflet(first, moderator).items().getFirst().product().getId();

    Long same = recognized(chainId, "m2-" + UUID.randomUUID(), List.of(item(1, name, "0.25", "KG", "45.90", "CLUB_CARD", null, null, 0.9)));
    approveAllAsNew(same, moderator);
    assertThat(api.moderationLeaflet(same, moderator).items().getFirst().product().getId()).isEqualTo(product);

    Long smaller = recognized(chainId, "m3-" + UUID.randomUUID(), List.of(item(1, name, "125", "G", "29.90", "PROMO", null, null, 0.9)));
    assertError(() -> approveAllAsNew(smaller, moderator), ErrorCode.LEAFLET_ITEM_PRODUCT_CONFLICT);
  }

  @Test
  void variableWeightPerLitreCreatesVolumeProduct() throws IOException {
    Authentication moderator = persist(b -> b.moderator(true));
    String name = "Mléko čerstvé z automatu " + UUID.randomUUID().toString().substring(0, 8);
    ResultItem draft = item(1, name, null, null, "24.90", "PROMO", null, null, 0.9);
    ResultItem perLitre = new ResultItem(draft.page(), draft.x(), draft.y(), draft.w(), draft.h(), draft.rawText(),
        draft.name(), null, new BigDecimal("1"), "L", true, draft.price(), null, "PROMO", null, null, null, null, 0.9,
        "PER_L");
    Long leafletId = recognized(czChainId(), "litr-" + UUID.randomUUID(), List.of(perLitre));
    LeafletItemView view = api.moderationLeaflet(leafletId, moderator).items().getFirst();
    assertThat(view.quantityBasis()).isEqualTo(QuantityBasis.PER_L);
    // Váhové zboží gramáž nemá, i když ji model pošle.
    assertThat(view.netContentUom()).isNull();
    assertThat(view.netContentValue()).isNull();
    approveAllAsNew(leafletId, moderator);

    Product product = productRepository.findById(api.moderationLeaflet(leafletId, moderator).items().getFirst()
        .product().getId()).orElseThrow();
    assertThat(product.getUnitBase()).isEqualTo(UnitBase.VOLUME);
    assertThat(jdbcTemplate.queryForObject("SELECT quantity_basis FROM core.price_announcement WHERE product_id = ?",
        String.class, product.getId())).isEqualTo("PER_L");
  }

  @Test
  void mergeChecksScopeAndUnitOfOffersWithoutObservations() throws IOException {
    Authentication moderator = persist(b -> b.moderator(true));
    Long moderatorId = appUserRepository.findByPublicUid((UUID) moderator.getPrincipal()).orElseThrow().getId();
    List<Long> chains = jdbcTemplate.queryForList(
        "SELECT id FROM core.retail_chain WHERE country = 'CZ' ORDER BY id LIMIT 2", Long.class);
    String suffix = UUID.randomUUID().toString().substring(0, 8);
    Long a = recognized(chains.get(0), "sa-" + suffix, List.of(
        item(1, "Šunka " + suffix, "100", "G", "29.90", "PROMO", null, null, 0.9),
        new ResultItem(1, 0.1, 0.2, 0.3, 0.25, "Mléko", "Mléko čepované " + suffix, null, null, null, true,
            new BigDecimal("24.90"), null, "PROMO", null, null, null, null, 0.9, "PER_L")));
    Long b = recognized(chains.get(1), "sb-" + suffix, List.of(
        item(1, "Šunka B " + suffix, "100", "G", "27.90", "PROMO", null, null, 0.9)));
    approveAllAsNew(a, moderator);
    approveAllAsNew(b, moderator);
    List<LeafletItemView> itemsA = api.moderationLeaflet(a, moderator).items();
    Long hamA = itemsA.get(0).product().getId();
    Long milkA = itemsA.get(1).product().getId();
    Long hamB = api.moderationLeaflet(b, moderator).items().getFirst().product().getId();

    // Akce řetězce A by po sloučení visela na zboží řetězce B.
    assertError(() -> productMergeService.merge(hamA, hamB, moderatorId), ErrorCode.MODERATION_PRODUCT_MERGE_SCOPE_MISMATCH);
    // Cena za litr by se u zboží s gramáží 100 g četla jako cena za kg.
    assertError(() -> productMergeService.merge(milkA, hamA, moderatorId),
        ErrorCode.MODERATION_PRODUCT_MERGE_UNIT_MISMATCH);
  }

  @Test
  void netContentFromAgentKeepsThreeDecimals() throws IOException {
    Authentication moderator = persist(b -> b.moderator(true));
    Long leafletId = recognized(czChainId(), "maslo-" + UUID.randomUUID(), List.of(
        item(1, "Máslo", "0.125", "KG", "39.90", "PROMO", null, null, 0.9)));
    LeafletItemView butter = api.moderationLeaflet(leafletId, moderator).items().getFirst();
    assertThat(butter.netContentValue()).isEqualByComparingTo("0.125");
  }

  @Test
  void pagesArriveInBatchesAndFailedBatchKeepsPreviousFiles() throws IOException {
    RegisterResult registered = leafletService.register(png("davky-" + UUID.randomUUID()), "letak.png", null, null,
        czChainId(), null, null);
    LeaseJob job = leaseUntil(registered.id());
    String seed = UUID.randomUUID().toString();
    assertThat(leafletService.storePages(registered.id(), job.leaseUntil(), 0, List.of(png(seed + 1), png(seed + 2))))
        .isEqualTo(2);
    assertThat(leafletService.storePages(registered.id(), job.leaseUntil(), 2, List.of(png(seed + 3)))).isEqualTo(3);
    // Dávka, která nenavazuje, se odmítne — agent začne znovu od nuly.
    byte[] fourth = png(seed + 4);
    assertError(() -> leafletService.storePages(registered.id(), job.leaseUntil(), 5, List.of(fourth)),
        ErrorCode.LEAFLET_STATE_INVALID);
    List<String> keys = pageKeys(registered.id());
    assertThat(keys).hasSize(3);
    long filesBefore = fileCount();

    // Nový pokus: první stránka se zapíše, druhá je rozbitý PNG → rollback. Staré stránky musí
    // zůstat i se soubory a nově zapsaný soubor nesmí zůstat bez řádku.
    byte[] broken = new byte[] {(byte) 0x89, 'P', 'N', 'G', 13, 10, 26, 10, 0, 0, 0, 0};
    byte[] fifth = png(seed + 5);
    assertError(() -> leafletService.storePages(registered.id(), job.leaseUntil(), 0, List.of(fifth, broken)),
        ErrorCode.LEAFLET_FILE_INVALID);
    assertThat(pageKeys(registered.id())).isEqualTo(keys);
    assertThat(fileCount()).isEqualTo(filesBefore);
    for (String key : keys) {
      assertThat(Files.exists(mediaRoot.resolve(key))).as(key).isTrue();
    }

    // Úspěšné nahrazení smaže staré soubory až po commitu.
    leafletService.storePages(registered.id(), job.leaseUntil(), 0, List.of(png(seed + 6)));
    for (String key : keys) {
      assertThat(Files.exists(mediaRoot.resolve(key))).as(key).isFalse();
    }
  }

  @Test
  void uploadedCountryDecidesChainAndCurrencyWithoutChosenChain() throws IOException {
    Authentication moderator = persist(b -> b.moderator(true));
    for (String billa : List.of("CZ", "SK")) {
      Long chainId = jdbcTemplate.queryForObject(
          "SELECT id FROM core.retail_chain WHERE country = ? AND name = 'Billa'", Long.class, billa);
      RegisterResult registered = leafletService.register(png("zeme-" + UUID.randomUUID()), "letak.png", null, null,
          null, "SK", null);
      LeaseJob job = leaseUntil(registered.id());
      assertThat(job.country()).isEqualTo("SK");
      leafletService.submitResult(registered.id(), new ResultRequest(job.leaseUntil(), chainId, null, today,
          today.plusDays(6), List.of(), null));

      LeafletDetailView detail = api.moderationLeaflet(registered.id(), moderator);
      assertThat(detail.currency()).isEqualTo("EUR");
      // Českou Billu (starší agent páruje jen podle názvu) slovenský leták nepřevezme.
      if (billa.equals("SK")) assertThat(detail.chain().getId()).isEqualTo(chainId);
      else assertThat(detail.chain()).isNull();
    }
    assertError(() -> leafletService.register("x".getBytes(), "x.png", null, null, null, "XX", null),
        ErrorCode.UNSUPPORTED_COUNTRY);
  }

  /** docs/letaky.md, „Co se čte jen jednou". */
  @Test
  void pageReadIsReusedUntilModeratorAsksForNewRecognition() throws IOException {
    Authentication moderator = persist(b -> b.moderator(true));
    String seed = "cteni-" + UUID.randomUUID();
    Map<String, Object> data = Map.of("polozky", List.of(Map.of("nazev", "Máslo")));
    byte[] first = png(seed + 1);
    byte[] second = png(seed + 2);

    Long id = leafletService.register(png(seed), "a.png", null, null, czChainId(), null, null).id();
    LeaseJob job = leaseUntil(id);
    leafletService.storePages(id, job.leaseUntil(), List.of(first, second));
    assertThat(leafletService.readings(id, job.leaseUntil())).isEmpty();
    leafletService.saveReading(id, job.leaseUntil(), 1, "m1", data, false);
    leafletService.saveReading(id, job.leaseUntil(), 1, "m2", Map.of("polozky", List.of()), false);
    assertError(() -> leafletService.saveReading(id, job.leaseUntil().minusMinutes(1), 2, "m1", data, false),
        ErrorCode.LEAFLET_STATE_INVALID);
    assertError(() -> leafletService.readings(id, job.leaseUntil().minusMinutes(1)), ErrorCode.LEAFLET_STATE_INVALID);
    leafletService.fail(id, "stránka 2", job.leaseUntil(), false);

    // Další pokus nahraje stránky znovu, přečtení první stránky zůstává.
    LeaseJob retry = leaseUntil(id);
    leafletService.storePages(id, retry.leaseUntil(), List.of(first, second));
    assertThat(leafletService.readings(id, retry.leaseUntil())).singleElement().satisfies(r -> {
      assertThat(r.page()).isEqualTo(1);
      assertThat(r.model()).isEqualTo("m1");
      assertThat(r.data()).isEqualTo(data);
    });
    jdbcTemplate.update("UPDATE ai.leaflet SET status = 'FAILED' WHERE id = ?", id);
    api.requeueLeaflet(id, moderator);
    assertThat(readingCount(id)).isEqualTo(1);

    // Jiný soubor se stejnou stránkou (přegenerované PDF), tady na druhém místě.
    Long other = leafletService.register(png(seed + "b"), "b.png", null, null, czChainId(), null, null).id();
    LeaseJob otherJob = leaseUntil(other);
    leafletService.storePages(other, otherJob.leaseUntil(), List.of(png(seed + 3), first));
    assertThat(leafletService.readings(other, otherJob.leaseUntil())).singleElement()
        .satisfies(r -> assertThat(r.page()).isEqualTo(2));

    leafletService.submitResult(other, new ResultRequest(otherJob.leaseUntil(), null, null, today, today.plusDays(6),
        List.of(), null));
    api.requeueLeaflet(other, moderator);
    assertThat(readingCount(other)).isZero();
  }

  @Test
  void unusableReadingIsReplacedAndRejectedResultAllowsNewReading() throws IOException {
    Authentication moderator = persist(b -> b.moderator(true));
    String seed = "odmitnuto-" + UUID.randomUUID();
    Long id = leafletService.register(png(seed), "a.png", null, null, czChainId(), null, null).id();
    LeaseJob job = leaseUntil(id);
    leafletService.storePages(id, job.leaseUntil(), List.of(png(seed + 1)));
    leafletService.saveReading(id, job.leaseUntil(), 1, "m1", Map.of("spatne", 1), false);
    leafletService.saveReading(id, job.leaseUntil(), 1, "m2", Map.of("polozky", List.of()), true);
    assertThat(leafletService.readings(id, job.leaseUntil())).singleElement()
        .satisfies(r -> assertThat(r.model()).isEqualTo("m2"));

    List<ResultItem> tooMany = java.util.Collections.nCopies(601,
        item(1, "Máslo", null, null, "10.00", "PROMO", null, null, 0.5));
    assertError(() -> leafletService.submitResult(id, new ResultRequest(job.leaseUntil(), null, null, today,
        today.plusDays(6), tooMany, null)), ErrorCode.LEAFLET_FILE_INVALID);
    leafletService.fail(id, "HTTP 400", job.leaseUntil(), true);
    // Bez dalších automatických pokusů; nové čtení spustí až moderátor.
    assertThat(api.moderationLeaflet(id, moderator).status()).isEqualTo(LeafletStatus.FAILED);
    assertThat(readingCount(id)).isZero();
    assertThat(api.requeueLeaflet(id, moderator).status()).isEqualTo(LeafletStatus.QUEUED);
  }

  @Test
  void unusedPageReadingsArePurged() {
    String sha = UUID.randomUUID().toString();
    jdbcTemplate.update("INSERT INTO ai.leaflet_page_reading (image_sha256, data, last_used_at) VALUES "
        + "(?, '{}', now() - interval '31 days'), (?, '{}', now() - interval '29 days')", sha + "-old", sha + "-new");
    leafletService.purgeFiles();
    assertThat(jdbcTemplate.queryForList("SELECT image_sha256 FROM ai.leaflet_page_reading WHERE image_sha256 LIKE ?",
        String.class, sha + "%")).containsExactly(sha + "-new");
  }

  private int readingCount(Long leafletId) {
    return jdbcTemplate.queryForObject("SELECT count(*) FROM ai.leaflet_page_reading r JOIN ai.leaflet_page p "
        + "ON p.image_sha256 = r.image_sha256 WHERE p.leaflet_id = ?", Integer.class, leafletId);
  }

  private List<String> pageKeys(Long leafletId) {
    return jdbcTemplate.queryForList("SELECT storage_key FROM ai.leaflet_page WHERE leaflet_id = ? ORDER BY page_no",
        String.class, leafletId);
  }

  private static long fileCount() throws IOException {
    try (var files = Files.walk(mediaRoot)) {
      return files.filter(Files::isRegularFile).count();
    }
  }

  @Test
  void onlyModeratorReadsLeafletsAndOnlyAdminManagesSources() {
    Authentication user = persist(b -> { });
    Authentication moderator = persist(b -> b.moderator(true));
    Authentication admin = persist(b -> b.admin(true));
    assertThatThrownBy(() -> api.moderationLeaflets(null, 20, 0, user)).isInstanceOf(UnauthorizedException.class);
    assertThatThrownBy(() -> api.leafletSources(moderator))
        .isInstanceOf(UnauthorizedException.class)
        .extracting("code").isEqualTo(ErrorCode.LEAFLET_REQUIRES_ADMIN);

    Long chainId = czChainId();
    assertError(() -> api.createLeafletSource(new LeafletSourceInput(chainId, "Leták", LeafletFetchKind.DIRECT_PDF,
        "http://example.com/a.pdf", null, true, 24, null, null), admin), ErrorCode.LEAFLET_SOURCE_INVALID);
    assertError(() -> api.createLeafletSource(new LeafletSourceInput(chainId, "Leták", LeafletFetchKind.INDEX_PAGE,
        "https://example.com/letaky", "([", true, 24, null, null), admin), ErrorCode.LEAFLET_SOURCE_INVALID);
    assertError(() -> api.createLeafletSource(new LeafletSourceInput(chainId, "Leták", LeafletFetchKind.DIRECT_PDF,
        "https://example.com/a.pdf", null, true, 24, null, List.of("http://cdn.example.net/x")), admin),
        ErrorCode.LEAFLET_SOURCE_INVALID);
    assertError(() -> api.createLeafletSource(new LeafletSourceInput(chainId, "Leták", LeafletFetchKind.DIRECT_PDF,
        "https://example.com/a.pdf", null, true, 24, null, List.of("localhost")), admin),
        ErrorCode.LEAFLET_SOURCE_INVALID);
    var source = api.createLeafletSource(new LeafletSourceInput(chainId, "Týdenní leták", LeafletFetchKind.INDEX_PAGE,
        "https://example.com/letaky", "\\.pdf$", true, 24, null, List.of(" CDN.Example.net. ", "")), admin);
    assertThat(source.allowedHosts()).containsExactly("cdn.example.net");
    assertThat(leafletService.sourcesDue()).anyMatch(s -> s.id().equals(source.id())
        && s.allowedHosts().equals(List.of("cdn.example.net")));
    leafletService.sourceChecked(source.id(), null);
    assertThat(leafletService.sourcesDue()).noneMatch(s -> s.id().equals(source.id()));
    api.checkLeafletSourceNow(source.id(), admin);
    assertThat(leafletService.sourcesDue()).anyMatch(s -> s.id().equals(source.id()));
  }

  // --- pomocné

  private void approveAllAsNew(Long leafletId, Authentication moderator) {
    LeafletDetailView detail = api.moderationLeaflet(leafletId, moderator);
    for (LeafletItemView item : detail.items()) {
      api.updateLeafletItem(item.id(), newProduct(item, null), moderator);
    }
    api.setLeafletItemsStatus(detail.items().stream().map(LeafletItemView::id).toList(), LeafletItemStatus.APPROVED,
        moderator);
    api.approveLeaflet(leafletId, moderator);
  }

  private Long recognized(Long chainId, String seed, List<ResultItem> items) throws IOException {
    RegisterResult registered = leafletService.register(png(seed), "letak.png", null, null, chainId, null, null);
    LeaseJob job = leaseUntil(registered.id());
    leafletService.storePages(registered.id(), job.leaseUntil(), List.of(png(seed + "1"), png(seed + "2")));
    leafletService.submitResult(registered.id(), new ResultRequest(job.leaseUntil(), null, "Týden", today,
        today.plusDays(6), items, Map.of("vision", "test")));
    return registered.id();
  }

  /** Lease vrací nejstarší letáky — vyzvedává se, dokud nepřijde ten náš. */
  private LeaseJob leaseUntil(Long id) {
    for (int i = 0; i < 50; i++) {
      for (LeaseJob job : leafletService.lease(3)) {
        if (job.id().equals(id)) return job;
      }
    }
    throw new AssertionError("leták " + id + " se nevyzvedl");
  }

  private static LeafletItemInput newProduct(LeafletItemView i, Long productId) {
    return new LeafletItemInput(i.name(), i.brand(), i.netContentValue(), i.netContentUom(), i.variableWeight(),
        i.priceAmount(), i.regularPrice(), i.priceKind(), i.multibuyQty(), i.multibuyTotal(), null, null,
        productId, productId == null, null, null, null, i.quantityBasis());
  }

  private static ResultItem item(int page, String name, String content, String uom, String price, String kind,
      Integer qty, String total, double confidence) {
    return new ResultItem(page, 0.1, 0.2, 0.3, 0.25, name, name, null,
        content == null ? null : new BigDecimal(content), uom, false, price == null ? null : new BigDecimal(price),
        null, kind, qty, total == null ? null : new BigDecimal(total), null, null, confidence, null);
  }

  private static byte[] png(String seed) throws IOException {
    BufferedImage image = new BufferedImage(60, 90, BufferedImage.TYPE_INT_RGB);
    image.setRGB(1, 1, seed.hashCode());
    ByteArrayOutputStream out = new ByteArrayOutputStream();
    ImageIO.write(image, "png", out);
    return out.toByteArray();
  }

  private Long czChainId() {
    return jdbcTemplate.queryForObject("SELECT id FROM core.retail_chain WHERE country = 'CZ' ORDER BY id LIMIT 1",
        Long.class);
  }

  private static void assertError(Runnable call, ErrorCode code) {
    assertThatThrownBy(call::run).isInstanceOf(AppException.class).extracting("code").isEqualTo(code);
  }

  private Authentication persist(Consumer<AppUser.AppUserBuilder> customizer) {
    String unique = UUID.randomUUID().toString();
    AppUser.AppUserBuilder builder = AppUser.builder()
        .publicUid(UUID.randomUUID()).emailHash(unique.getBytes()).emailEnc(unique.getBytes())
        .publicHandle(unique.substring(0, 30)).handleAdjective("blue").handleNoun("stork")
        .handleNumber((short) 1).status(AppUserStatus.ACTIVE);
    customizer.accept(builder);
    UUID publicUid = appUserRepository.saveAndFlush(builder.build()).getPublicUid();
    return new UsernamePasswordAuthenticationToken(publicUid, null, List.of());
  }
}
