package cz.kvalitacena.service;

import cz.kvalitacena.controller.worker.WorkerReceiptJob;
import cz.kvalitacena.controller.worker.WorkerReceiptResult;
import cz.kvalitacena.db.entity.AppUser;
import cz.kvalitacena.db.entity.AppUserStatus;
import cz.kvalitacena.db.entity.Category;
import cz.kvalitacena.db.entity.EvidenceKind;
import cz.kvalitacena.db.entity.LabelDisplaySource;
import cz.kvalitacena.db.entity.NetContentUom;
import cz.kvalitacena.db.entity.ObservationSource;
import cz.kvalitacena.db.entity.PriceKind;
import cz.kvalitacena.db.entity.Product;
import cz.kvalitacena.db.entity.ProductCreatedVia;
import cz.kvalitacena.db.entity.ProductScope;
import cz.kvalitacena.db.entity.ProductStatus;
import cz.kvalitacena.db.entity.QuantityUnit;
import cz.kvalitacena.db.entity.Receipt;
import cz.kvalitacena.db.entity.ReceiptLine;
import cz.kvalitacena.db.entity.ReceiptLineStatus;
import cz.kvalitacena.db.entity.ReceiptListFilter;
import cz.kvalitacena.db.entity.ReceiptReviewStatus;
import cz.kvalitacena.db.entity.ReceiptMatchSource;
import cz.kvalitacena.db.entity.ReceiptProcessingStatus;
import cz.kvalitacena.db.entity.ReceiptSumStatus;
import cz.kvalitacena.db.entity.RetailChain;
import cz.kvalitacena.db.entity.Store;
import cz.kvalitacena.db.entity.StoreStatus;
import cz.kvalitacena.db.entity.UnitBase;
import cz.kvalitacena.db.repo.AppUserRepository;
import cz.kvalitacena.db.repo.CategoryRepository;
import cz.kvalitacena.db.repo.ProductRepository;
import cz.kvalitacena.db.repo.ReceiptLineRepository;
import cz.kvalitacena.db.repo.ReceiptRepository;
import cz.kvalitacena.db.repo.RetailChainRepository;
import cz.kvalitacena.db.repo.StoreRepository;
import cz.kvalitacena.exception.NotFoundException;
import cz.kvalitacena.exception.ValidationException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.graphql.test.tester.ExecutionGraphQlServiceTester;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.nio.file.Path;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Celý tok účtenky nad skutečným PostgreSQL (docs/datovy-model.md, „Účtenky"): nahrání →
 * lease workerem → výsledek → strojové párování → potvrzení → cena s RECEIPT_OCR, učení
 * označení a pozdější návrh u cizí účtenky. Generované sloupce (label_norm), výrazové unikátní
 * indexy a savepointy po řádcích Mockito neověří.
 */
@Testcontainers
@SpringBootTest
class ReceiptFlowIntegrationTest {

  @Container
  static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:17");

  @TempDir
  static Path mediaRoot;

  @DynamicPropertySource
  static void registerProperties(DynamicPropertyRegistry registry) {
    registry.add("spring.datasource.url", postgres::getJdbcUrl);
    registry.add("spring.datasource.username", postgres::getUsername);
    registry.add("spring.datasource.password", postgres::getPassword);
    registry.add("spring.docker.compose.enabled", () -> false);
    registry.add("app.media.root", () -> mediaRoot.toString());
    // Testy nesmí volat skutečné Open Food Facts — snapshot si zakládají samy (offSnapshot).
    registry.add("app.external.open-food-facts.enabled", () -> false);
  }

  @Autowired private ReceiptService receiptService;
  @Autowired private ReceiptWorkerService workerService;
  @Autowired private ElectronicReceiptService electronicService;
  @Autowired private ReceiptReviewService reviewService;
  @Autowired private ReceiptImageRetentionService retentionService;
  @Autowired private ReceiptMatchingService matchingService;
  @Autowired private LabelCurationService curationService;
  @Autowired private PseudonymizationService pseudonymizationService;
  @Autowired private ReceiptRepository receiptRepository;
  @Autowired private ReceiptLineRepository lineRepository;
  @Autowired private cz.kvalitacena.db.repo.ReceiptJobRepository jobRepository;
  @Autowired private AppUserRepository appUserRepository;
  @Autowired private StoreRepository storeRepository;
  @Autowired private RetailChainRepository chainRepository;
  @Autowired private ProductRepository productRepository;
  @Autowired private CategoryRepository categoryRepository;
  @Autowired private JdbcTemplate jdbcTemplate;
  @Autowired private org.springframework.transaction.PlatformTransactionManager transactionManager;
  @Autowired private cz.kvalitacena.db.repo.OffProductRepository offProductRepository;
  @Autowired private NewProductDefaultsService productDefaultsService;
  @Autowired private ProductCatalogService catalogService;
  @Autowired private ReceiptItemRematchService rematchService;
  @Autowired private cz.kvalitacena.controller.worker.WorkerReceiptController workerController;
  @Autowired private org.springframework.graphql.ExecutionGraphQlService graphQlService;
  @Autowired private cz.kvalitacena.config.OpenFoodFactsProperties offProperties;
  @Autowired private cz.kvalitacena.config.ReceiptProperties receiptProperties;
  @Autowired @org.springframework.beans.factory.annotation.Qualifier("receiptTaskExecutor")
  private org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor receiptTaskExecutor;
  // Skutečné Open Food Facts se nevolá nikdy — test obnovy cache si odpověď nastaví sám.
  @org.springframework.test.context.bean.override.mockito.MockitoBean
  private cz.kvalitacena.service.OpenFoodFactsApiClient offApiClient;

  @Test
  void fullFlowFromUploadToConfirmedPriceAndLearnedLabel() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        line("TUK.ROHLIK", "3", QuantityUnit.PCS, "2.90", "8.70", null, PriceKind.REGULAR),
        line("BANANY", "0.432", QuantityUnit.KG, "29.90", "12.92", null, PriceKind.REGULAR),
        line("MLEKO POLOTUC.", "1", QuantityUnit.PCS, "24.90", "24.90", "5.00", PriceKind.CLUB_CARD)));

    Receipt receipt = receiptRepository.findById(receiptId).orElseThrow();
    assertThat(receipt.getProcessingStatus()).isEqualTo(ReceiptProcessingStatus.PROCESSED);
    assertThat(receipt.getSuggestedStoreId()).isEqualTo(f.store().getId());
    // Žádné označení se zatím nikdo neučil. Rohlík a banány mají v katalogu řetězce jediného
    // podobného kandidáta, takže dostanou jen odhad (FUZZY), mléko nic.
    assertThat(lines(receiptId)).extracting(ReceiptLine::getMatchSource)
        .containsExactly(ReceiptMatchSource.FUZZY, ReceiptMatchSource.FUZZY, null);
    assertThat(lines(receiptId)).extracting(ReceiptLine::getProductId)
        .containsExactly(f.rohlik().getId(), f.banany().getId(), null);

    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    List<ReceiptLine> lines = lines(receiptId);
    reviewService.matchLine(owner.getPublicUid(), lines.get(0).getId(), f.rohlik().getId(), false);
    reviewService.matchLine(owner.getPublicUid(), lines.get(1).getId(), f.banany().getId(), false);
    reviewService.ignoreLine(owner.getPublicUid(), lines.get(2).getId());

    var result = reviewService.confirmLines(owner.getPublicUid(), receiptId,
        lines.stream().map(ReceiptLine::getId).toList(), ObservationSource.MOBILE);

    assertThat(result.confirmed()).isEqualTo(2);
    assertThat(result.skipped()).isEmpty();
    Map<String, Object> rohlik = jdbcTemplate.queryForMap(
        "SELECT price_amount, quantity_basis, evidence_kind, observed_at FROM core.price_observation WHERE product_id = ?",
        f.rohlik().getId());
    assertThat((BigDecimal) rohlik.get("price_amount")).isEqualByComparingTo("2.90");
    assertThat(rohlik.get("evidence_kind")).isEqualTo(EvidenceKind.RECEIPT_OCR.name());
    // Váhové zboží: cena za kg, nikdy zaplacená částka (docs/rozvoj.md).
    Map<String, Object> banany = jdbcTemplate.queryForMap(
        "SELECT price_amount, quantity_basis FROM core.price_observation WHERE product_id = ?", f.banany().getId());
    assertThat((BigDecimal) banany.get("price_amount")).isEqualByComparingTo("29.90");
    assertThat(banany.get("quantity_basis")).isEqualTo("PER_KG");
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getReviewStatus().name()).isEqualTo("DONE");

    // Naučené označení (práh 1) — druhá účtenka jiného uživatele ze stejného řetězce se spáruje sama.
    assertThat(jdbcTemplate.queryForObject(
        "SELECT status FROM core.product_store_label WHERE product_id = ? AND chain_id = ?",
        String.class, f.rohlik().getId(), f.chain().getId())).isEqualTo("ACTIVE");
    AppUser other = persistUser();
    Long second = uploadAndProcess(other, f, List.of(
        line("TUK. ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR)));
    ReceiptLine auto = lines(second).getFirst();
    assertThat(auto.getStatus()).isEqualTo(ReceiptLineStatus.SUGGESTED);
    assertThat(auto.getMatchSource()).isEqualTo(ReceiptMatchSource.LABEL);
    assertThat(auto.getProductId()).isEqualTo(f.rohlik().getId());
  }

  @Test
  void priceCurrencyFollowsStoreNotWorkerAssumption() {
    // Měna, která na účtence není vytištěná, je jen předpoklad workeru (CZK). Cena ze slovenského
    // obchodu se přesto musí zapsat v eurech, ne jako stejné číslo v Kč.
    Fixture f = fixture();
    Store slovak = storeRepository.saveAndFlush(Store.builder()
        .name("Predajňa " + f.ico()).street("Hlavná 1").city("Bratislava").country("SK").chain(f.chain())
        .status(StoreStatus.ACTIVE).build());
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "0.15", "0.15", null, PriceKind.REGULAR)));
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getCurrency()).isEqualTo("CZK");

    updateHeader(owner.getPublicUid(), receiptId, slovak.getId(), null);
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getCurrency()).isEqualTo("EUR");
    ReceiptLine line = lines(receiptId).getFirst();
    reviewService.matchLine(owner.getPublicUid(), line.getId(), f.rohlik().getId(), false);
    reviewService.confirmLines(owner.getPublicUid(), receiptId, List.of(line.getId()), ObservationSource.WEB);

    assertThat(jdbcTemplate.queryForObject(
        "SELECT currency FROM core.price_observation WHERE product_id = ? AND store_id = ?",
        String.class, f.rohlik().getId(), slovak.getId())).isEqualTo("EUR");

    // Nové rozpoznání měnu potvrzeného obchodu nepřepíše.
    workerService.requeue(List.of(receiptId), null);
    workerService.lease(10);
    workerService.submitResult(receiptId, new WorkerReceiptResult(ReceiptProcessingStatus.PROCESSED,
        "test-model-2", "raw2", null, null, null, null, null, new BigDecimal("0.15"), "CZK", List.of(
            line("ROHLIK", "1", QuantityUnit.PCS, "0.15", "0.15", null, PriceKind.REGULAR))));
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getCurrency()).isEqualTo("EUR");
  }

  @Test
  void printedEuroIsNeverPublishedInCzechStore() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long receiptId = uploadPrinted(owner, f, "SK", "EUR");
    // Český obchod se stejným názvem i IČO se nenabídne — účtenka je ze Slovenska.
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getSuggestedStoreId()).isNull();
    // Bez známé země rozhodne samotná měna.
    assertThat(receiptRepository.findById(uploadPrinted(owner, f, null, "EUR")).orElseThrow()
        .getSuggestedStoreId()).isNull();

    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getCurrency()).isEqualTo("EUR");
    ReceiptLine line = lines(receiptId).getFirst();
    reviewService.matchLine(owner.getPublicUid(), line.getId(), f.rohlik().getId(), false);
    assertThatThrownBy(() -> reviewService.confirmLines(owner.getPublicUid(), receiptId, List.of(line.getId()),
        ObservationSource.WEB)).isInstanceOfSatisfying(ValidationException.class,
            e -> assertThat(e.getCode()).isEqualTo(cz.kvalitacena.exception.ErrorCode.RECEIPT_CURRENCY_MISMATCH));

    Store slovak = storeRepository.saveAndFlush(Store.builder()
        .name(f.store().getName()).street("Hlavná 1").city("Bratislava").country("SK").chain(f.chain())
        .status(StoreStatus.ACTIVE).build());
    updateHeader(owner.getPublicUid(), receiptId, slovak.getId(), null);
    reviewService.matchLine(owner.getPublicUid(), line.getId(), f.rohlik().getId(), false);
    assertThat(reviewService.confirmLines(owner.getPublicUid(), receiptId, List.of(line.getId()),
        ObservationSource.WEB).confirmed()).isEqualTo(1);
    assertThat(jdbcTemplate.queryForObject(
        "SELECT currency FROM core.price_observation WHERE product_id = ? AND store_id = ?",
        String.class, f.rohlik().getId(), slovak.getId())).isEqualTo("EUR");
  }

  @Test
  void reprocessingCorrectsAssumedCurrencyEvenWithConfirmedStore() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "0.15", "0.15", null, PriceKind.REGULAR)));
    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    workerService.requeue(List.of(receiptId), null);
    workerService.lease(10);
    workerService.submitResult(receiptId, printed(f, "SK", "EUR"));
    Receipt receipt = receiptRepository.findById(receiptId).orElseThrow();
    assertThat(receipt.getCurrency()).isEqualTo("EUR");
    assertThat(receipt.getPrintedCurrency()).isEqualTo("EUR");
    assertThat(receipt.getStoreCountryRaw()).isEqualTo("SK");
  }

  @Test
  void reprocessingWithoutFooterKeepsCurrencyOfKnownCountry() {
    // Stát z DIČ v patičce, kterou uložený text už nemá: nový rozbor vrátí jen výchozí CZK.
    Fixture f = fixture();
    AppUser owner = persistUser();
    Receipt uploaded = receiptService.upload(owner.getPublicUid(), List.of(jpeg()), 1, false, OffsetDateTime.now(), null);
    workerService.lease(10);
    List<WorkerReceiptResult.Line> lines = List.of(
        line("BROT", "1", QuantityUnit.PCS, "1.99", "1.99", null, PriceKind.REGULAR));
    workerService.submitResult(uploaded.getId(), new WorkerReceiptResult(ReceiptProcessingStatus.PROCESSED,
        "test-model", "raw", null, f.store().getName(), null, null, OffsetDateTime.now().minusHours(2),
        new BigDecimal("1.99"), "EUR", lines, "DE", false, null));
    reprocess(uploaded.getId(), f, lines);
    Receipt receipt = receiptRepository.findById(uploaded.getId()).orElseThrow();
    assertThat(receipt.getStoreCountryRaw()).isEqualTo("DE");
    assertThat(receipt.getCurrency()).isEqualTo("EUR");
  }

  @Test
  void storesWithOtherCurrencyDoNotCrowdOutMatchingBranch() {
    Fixture f = fixture();
    // Víc českých poboček, než kolik kandidátů dotaz vrací, všechny s lepší shodou adresy.
    for (int i = 2; i <= 7; i++) {
      storeRepository.saveAndFlush(Store.builder().name(f.store().getName()).street("Hlavní 1").city("Praha " + i)
          .country("CZ").chain(f.chain()).ico(f.ico()).status(StoreStatus.ACTIVE).build());
    }
    // Stejná adresa jako na účtence, aby o návrhu rozhodla jen měna.
    Store slovak = storeRepository.saveAndFlush(Store.builder()
        .name(f.store().getName()).street("Hlavná 1").city("Praha").country("SK").chain(f.chain())
        .status(StoreStatus.ACTIVE).build());
    assertThat(receiptRepository.findById(uploadPrinted(persistUser(), f, null, "EUR")).orElseThrow()
        .getSuggestedStoreId()).isEqualTo(slovak.getId());
  }

  @Test
  void laterConfirmationInOtherCurrencyDoesNotHideMatchingOne() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    // Jiný název než na účtence — najde ho jen vlastní dřívější potvrzení, ne textová shoda.
    Store slovak = storeRepository.saveAndFlush(Store.builder()
        .name("Úplne iný obchod " + f.ico()).street("Dlhá 9").city("Košice").country("SK")
        .status(StoreStatus.ACTIVE).build());
    updateHeader(owner.getPublicUid(), uploadPrinted(owner, f, null, "EUR"), slovak.getId(), null);
    updateHeader(owner.getPublicUid(), uploadPrinted(owner, f, null, "EUR"), f.store().getId(), null);
    assertThat(receiptRepository.findById(uploadPrinted(owner, f, null, "EUR")).orElseThrow()
        .getSuggestedStoreId()).isEqualTo(slovak.getId());
  }

  @Test
  void storeConfirmedOnOneReceiptIsSuggestedForOtherOpenReceipts() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    String suffix = UUID.randomUUID().toString().substring(0, 8);
    String name = "Obchudek " + suffix;
    String address = "Lipova 7, 100 00 Vzorov " + suffix;
    // Obě účtenky se rozpoznají dřív, než obchod v katalogu existuje — návrh nemají.
    Long first = uploadWithHeader(owner, name, address, null, List.of(
        line("TUK.ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR)));
    Product coded = packaged(f, "S kódem");
    String ean = randomEan13();
    jdbcTemplate.update("INSERT INTO core.product_code (product_id, code, code_type, is_primary) VALUES (?, ?, 'GTIN', true)",
        coded.getId(), "0" + ean);
    Long second = uploadWithHeader(owner, name, address, null, List.of(
        line("TUK.ROHLIK", "2", QuantityUnit.PCS, "2.90", "5.80", null, PriceKind.REGULAR),
        line("BANANY", "1", QuantityUnit.KG, "29.90", "29.90", null, PriceKind.REGULAR),
        lineWithCode("CIZI ZBOZI", ean)));
    Long done = uploadWithHeader(owner, name, address, null, List.of(
        line("TUK.ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR)));
    jdbcTemplate.update("UPDATE core.receipt SET review_status = 'DONE' WHERE id = ?", done);
    assertThat(receiptRepository.findById(second).orElseThrow().getSuggestedStoreId()).isNull();
    assertThat(lines(second).getFirst().getMatchSource()).isNull();
    // Ruční volba na druhé účtence přepočet návrhu přežije.
    reviewService.matchLine(owner.getPublicUid(), lines(second).get(1).getId(), f.banany().getId(), false);
    // Zrušený návrh podle EAN taky — přepočet ho nesmí vrátit.
    assertThat(lines(second).get(2).getMatchSource()).isEqualTo(ReceiptMatchSource.CODE);
    reviewService.unmatchLine(owner.getPublicUid(), lines(second).get(2).getId());

    // Uživatel u první účtenky založí obchod z hlavičky a potvrdí ho.
    Store created = storeRepository.saveAndFlush(Store.builder()
        .name(name).street("Lipova 7").city("Vzorov " + suffix).country("CZ").chain(f.chain())
        .status(StoreStatus.PENDING).build());
    updateHeader(owner.getPublicUid(), first, created.getId(), null);

    Receipt other = receiptRepository.findById(second).orElseThrow();
    assertThat(other.getStoreId()).isNull();
    assertThat(other.getSuggestedStoreId()).isEqualTo(created.getId());
    // S obchodem (řetězcem) se strojové návrhy řádků spárovaly znovu, ruční volba i zrušený
    // návrh zůstaly.
    assertThat(lines(second)).extracting(ReceiptLine::getMatchSource)
        .containsExactly(ReceiptMatchSource.FUZZY, ReceiptMatchSource.USER, null);
    assertThat(lines(second)).extracting(ReceiptLine::getProductId)
        .containsExactly(f.rohlik().getId(), f.banany().getId(), null);
    assertThat(lines(second).get(2).getStatus()).isEqualTo(ReceiptLineStatus.UNMATCHED);
    // Uzavřená účtenka se nemění.
    assertThat(receiptRepository.findById(done).orElseThrow().getSuggestedStoreId()).isNull();
  }

  @Test
  void receiptLockedDuringStoreConfirmationStillGetsSuggestion() throws Exception {
    AppUser owner = persistUser();
    String suffix = UUID.randomUUID().toString().substring(0, 8);
    String name = "Obchudek " + suffix;
    String address = "Lipova 9, 100 00 Vzorov " + suffix;
    Long first = uploadWithHeader(owner, name, address, null, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR)));
    Long second = uploadWithHeader(owner, name, address, null, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR)));
    Store created = storeRepository.saveAndFlush(Store.builder()
        .name(name).street("Lipova 9").city("Vzorov " + suffix).country("CZ").status(StoreStatus.PENDING).build());

    // Druhou účtenku právě zamyká jiná úprava vlastníka (třeba párování řádku) — přepočet ji
    // nesmí přeskočit, jinak by zůstala bez návrhu natrvalo.
    var locked = new java.util.concurrent.CountDownLatch(1);
    var otherEdit = java.util.concurrent.CompletableFuture.runAsync(() ->
        new org.springframework.transaction.support.TransactionTemplate(transactionManager).executeWithoutResult(tx -> {
          receiptRepository.findForUpdateById(second).orElseThrow();
          locked.countDown();
          try {
            Thread.sleep(2000);
          } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
          }
        }));
    assertThat(locked.await(10, java.util.concurrent.TimeUnit.SECONDS)).isTrue();

    reviewService.updateHeader(owner.getPublicUid(), first, created.getId(), null);
    // Potvrzení na zamčenou účtenku nečeká — přepočet běží na pozadí, odpověď klientovi ne.
    assertThat(otherEdit).isNotDone();

    otherEdit.get(30, java.util.concurrent.TimeUnit.SECONDS);
    awaitResuggest();
    assertThat(receiptRepository.findById(second).orElseThrow().getSuggestedStoreId()).isEqualTo(created.getId());
  }

  @Test
  void workerFinishingAfterStoreConfirmationStillGetsSuggestion() throws Exception {
    AppUser owner = persistUser();
    String suffix = UUID.randomUUID().toString().substring(0, 8);
    String name = "Obchudek " + suffix;
    String address = "Lipova 11, 100 00 Vzorov " + suffix;
    Long first = uploadWithHeader(owner, name, address, null, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR)));
    Receipt pending = receiptService.upload(owner.getPublicUid(), List.of(jpeg(), jpeg()), 1, false,
        OffsetDateTime.now(), null);
    workerService.lease(10);

    // Worker spočítá návrh dřív, než obchod existuje, ale commitne až po jeho potvrzení u první
    // účtenky — do té doby je druhá účtenka pro ostatní transakce PROCESSING.
    var computed = new java.util.concurrent.CountDownLatch(1);
    var worker = java.util.concurrent.CompletableFuture.runAsync(() ->
        new org.springframework.transaction.support.TransactionTemplate(transactionManager).executeWithoutResult(tx -> {
          workerService.submitResult(pending.getId(), new WorkerReceiptResult(ReceiptProcessingStatus.PROCESSED,
              "test-model", "raw", null, name, address, null, OffsetDateTime.now().minusHours(2),
              new BigDecimal("2.90"), "CZK", List.of(
                  line("ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR))));
          computed.countDown();
          try {
            Thread.sleep(1500);
          } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
          }
        }));
    assertThat(computed.await(30, java.util.concurrent.TimeUnit.SECONDS)).isTrue();
    Store created = storeRepository.saveAndFlush(Store.builder()
        .name(name).street("Lipova 11").city("Vzorov " + suffix).country("CZ").status(StoreStatus.PENDING).build());
    reviewService.updateHeader(owner.getPublicUid(), first, created.getId(), null);

    worker.get(30, java.util.concurrent.TimeUnit.SECONDS);
    awaitResuggest();
    Receipt processed = receiptRepository.findById(pending.getId()).orElseThrow();
    assertThat(processed.getProcessingStatus()).isEqualTo(ReceiptProcessingStatus.PROCESSED);
    assertThat(processed.getSuggestedStoreId()).isEqualTo(created.getId());
  }

  @Test
  void laterStoreCorrectionOnOlderReceiptWinsOverNewerUpload() {
    AppUser owner = persistUser();
    String suffix = UUID.randomUUID().toString().substring(0, 8);
    String name = "XYZ TRADE S.R.O. " + suffix;
    String address = "Kratka 5, 602 00 Brno " + suffix;
    Long older = uploadWithHeader(owner, name, address, null, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR)));
    Long newer = uploadWithHeader(owner, name, address, null, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR)));
    Long open = uploadWithHeader(owner, name, address, null, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR)));
    // Názvy obchodů s hlavičkou nesouvisí — návrh dává jen dřívější potvrzení vlastníka.
    Store wrong = storeRepository.saveAndFlush(Store.builder()
        .name("Krámek na rohu " + suffix).street("Krátká 7").city("Brno").country("CZ")
        .status(StoreStatus.PENDING).build());
    Store right = storeRepository.saveAndFlush(Store.builder()
        .name("Krámek u nádraží " + suffix).street("Krátká 5").city("Brno").country("CZ")
        .status(StoreStatus.PENDING).build());
    updateHeader(owner.getPublicUid(), older, wrong.getId(), null);
    updateHeader(owner.getPublicUid(), newer, wrong.getId(), null);
    assertThat(receiptRepository.findById(open).orElseThrow().getSuggestedStoreId()).isEqualTo(wrong.getId());

    // Vlastník chybu opraví u STARŠÍ účtenky — platí poslední potvrzení, ne poslední nahrání.
    updateHeader(owner.getPublicUid(), older, right.getId(), null);

    assertThat(receiptRepository.findById(open).orElseThrow().getSuggestedStoreId()).isEqualTo(right.getId());
    Long fresh = uploadWithHeader(owner, name, address, null, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR)));
    assertThat(receiptRepository.findById(fresh).orElseThrow().getSuggestedStoreId()).isEqualTo(right.getId());
  }

  @Test
  void storeNamedDifferentlyThanReceiptIsSuggestedFromOwnersConfirmedHeader() {
    AppUser owner = persistUser();
    AppUser stranger = persistUser();
    String suffix = UUID.randomUUID().toString().substring(0, 8);
    String name = "XYZ TRADE S.R.O. " + suffix;
    String address = "Kratka 3, 602 00 Brno " + suffix;
    Long first = uploadWithHeader(owner, name, address, null, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR)));
    Long second = uploadWithHeader(owner, name, address, null, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR)));
    Long foreign = uploadWithHeader(stranger, name, address, null, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR)));

    // Název obchodu nemá s názvem na účtence nic společného — textová shoda ho nenajde.
    Store created = storeRepository.saveAndFlush(Store.builder()
        .name("Krámek u nádraží " + suffix).street("Krátká 3").city("Brno").country("CZ")
        .status(StoreStatus.PENDING).build());
    updateHeader(owner.getPublicUid(), first, created.getId(), null);

    assertThat(receiptRepository.findById(second).orElseThrow().getSuggestedStoreId()).isEqualTo(created.getId());
    // Další účtenka s toutéž hlavičkou dostane návrh rovnou při rozpoznání.
    Long third = uploadWithHeader(owner, name, address, null, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR)));
    assertThat(receiptRepository.findById(third).orElseThrow().getSuggestedStoreId()).isEqualTo(created.getId());
    // Cizí potvrzení se nepoužívají.
    assertThat(receiptRepository.findById(foreign).orElseThrow().getSuggestedStoreId()).isNull();
  }

  @Test
  void confirmedStoreIsSuggestedDespiteSmallOcrDifferencesInHeader() {
    AppUser owner = persistUser();
    String ico = String.valueOf(java.util.concurrent.ThreadLocalRandom.current().nextInt(10_000_000, 100_000_000));
    String name = "XYZ TRADE " + UUID.randomUUID();
    List<WorkerReceiptResult.Line> lines = List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR));
    Long first = uploadWithHeader(owner, name, "Smolník 477, 05566 Smolník", ico, lines);
    Long spaced = uploadWithHeader(owner, name, "Smolnik 477 055 66 Smolník", ico, lines);
    Long typo = uploadWithHeader(owner, "XYZ TRAOE", "Smolnfk 477, 05566 Smolník", ico, lines);
    Long withoutIco = uploadWithHeader(owner, name, "Smolník 477, 05566 Smolník", null, lines);
    Long otherBranch = uploadWithHeader(owner, name, "Smolník 47, 05566 Smolník", ico, lines);
    // Obchod bez IČO a s jiným názvem — textová shoda s katalogem ho nenajde.
    Store created = storeRepository.saveAndFlush(Store.builder()
        .name("Potraviny u mostu").street("Smolník 477").city("Smolník").country("CZ")
        .status(StoreStatus.PENDING).build());

    updateHeader(owner.getPublicUid(), first, created.getId(), null);

    assertThat(List.of(spaced, typo, withoutIco)).allSatisfy(id ->
        assertThat(receiptRepository.findById(id).orElseThrow().getSuggestedStoreId()).isEqualTo(created.getId()));
    // Jiné číslo domu = jiná provozovna téhož provozovatele.
    assertThat(receiptRepository.findById(otherBranch).orElseThrow().getSuggestedStoreId()).isNull();
  }

  @Test
  void branchWithSameStreetElsewhereOrOtherStreetInSameCityIsNotSuggested() {
    Fixture f = fixture();
    branch(f, "Plzeňská 1100", "Rokycany", "337 01");
    assertThat(suggestedFor(f, "Nádražní 5, 251 01 Říčany")).isNull();
    // Stejná ulice v jiném městě a jiná ulice ve stejném městě.
    assertThat(suggestedFor(f, "Plzeňská 1100, 301 00 Plzeň")).isNull();
    assertThat(suggestedFor(f, "Krátká 9, 337 01 Rokycany")).isNull();
  }

  @Test
  void singleBranchInCatalogIsStillCheckedAgainstAddress() {
    Fixture f = fixture();
    // V katalogu je z řetězce jen „Hlavní 1, Praha" (účtenky 54 a 55).
    assertThat(suggestedFor(f, "Nádražní 5, 251 01 Říčany")).isNull();
    assertThat(suggestedFor(f, "251 01 Říčany")).isNull();
    // Bez adresy se nedá poznat, jestli je to tahle pobočka.
    assertThat(suggestedFor(f, null)).isNull();
    assertThat(suggestedFor(f, "Hlavni 1, 110 00 Praha 1")).isEqualTo(f.store().getId());
    assertThat(suggestedFor(f, "110 00 PRAHA")).isEqualTo(f.store().getId());
  }

  @Test
  void matchingBranchIsSuggestedDespiteOcrTypoAndManyOtherBranches() {
    Fixture f = fixture();
    for (int i = 1; i <= 7; i++) {
      branch(f, "Nádražní 5", "Brno " + i, null);
    }
    Store right = branch(f, "Nádražní 5", "Říčany", "251 01");
    assertThat(suggestedFor(f, "Nadrazni 5, 251 01 Ricany")).isEqualTo(right.getId());
    assertThat(suggestedFor(f, "Nádražnf 5, 251 01 Rícary")).isEqualTo(right.getId());
  }

  @Test
  void branchWithoutComparableAddressPartIsNotSuggested() {
    Fixture f = fixture();
    Store brno = branch(f, null, "Brno", null);
    // Účtenka má jen ulici a brněnská pobočka ulici nemá — není co porovnat.
    assertThat(suggestedFor(f, "Nádražní 5")).isNull();
    // Město v textu bez PSČ i samotné město s PSČ ale stačí.
    assertThat(suggestedFor(f, "Nádražní 5, Brno")).isEqualTo(brno.getId());
    assertThat(suggestedFor(f, "Nádražní 5, 602 00 Brno")).isEqualTo(brno.getId());
  }

  @Test
  void branchWithDifferentHouseNumberIsNotSuggested() {
    Fixture f = fixture();
    branch(f, "Nádražní 5", "Plzeň", null);
    assertThat(suggestedFor(f, "Hlavní 89")).isNull();
    assertThat(suggestedFor(f, "Hlavní 89, 110 00 Praha")).isNull();
    assertThat(suggestedFor(f, "Hlavní 1, Praha 5")).isEqualTo(f.store().getId());
  }

  @Test
  void houseNumberMatchesByEitherPartAndIgnoresNumberInStreetName() {
    Fixture f = fixture();
    Store slash = branch(f, "Dlouhá 1520/3a", "Kolín", null);
    Store dated = branch(f, "28. října 12", "Ostrava", null);
    assertThat(suggestedFor(f, "Dlouhá 3, 280 02 Kolín")).isEqualTo(slash.getId());
    assertThat(suggestedFor(f, "Dlouhá 1520, 280 02 Kolín")).isEqualTo(slash.getId());
    assertThat(suggestedFor(f, "Dlouhá, 280 02 Kolín")).isEqualTo(slash.getId());
    assertThat(suggestedFor(f, "Dlouhá 15, 280 02 Kolín")).isNull();
    assertThat(suggestedFor(f, "28. října 12, 702 00 Ostrava")).isEqualTo(dated.getId());
    assertThat(suggestedFor(f, "28. října 99, 702 00 Ostrava")).isNull();
  }

  @Test
  void confirmationWithHeadquartersAddressDoesNotLeakToOtherBranch() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    List<WorkerReceiptResult.Line> lines = List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR));
    // Dřívější účtenka nese sídlo firmy, vlastník u ní potvrdil Rokycany (účtenka 54, Billa).
    Store rokycany = branch(f, "Plzeňská 1100", "Rokycany", null);
    Long old = uploadWithHeader(owner, f.store().getName(), "251 01 Říčany u Prahy", f.ico(), lines);
    updateHeader(owner.getPublicUid(), old, rokycany.getId(), null);
    // Nově worker posílá prodejnu, bez PSČ.
    Long other = uploadWithHeader(owner, f.store().getName(), "HUSOVA 1058, JIČIN", f.ico(), lines);
    assertThat(receiptRepository.findById(other).orElseThrow().getSuggestedStoreId()).isNull();
    Store jicin = branch(f, "Husova 1058", "Jičín", "506 01");
    Long next = uploadWithHeader(owner, f.store().getName(), "HUSOVA 1058, JIČIN", f.ico(), lines);
    assertThat(receiptRepository.findById(next).orElseThrow().getSuggestedStoreId()).isEqualTo(jicin.getId());
  }

  @Test
  void sameStreetAndNumberInOtherCityIsNotSuggestedWithoutPostalCode() {
    Fixture f = fixture();
    branch(f, "Husova 1058", "Rokycany", null);
    assertThat(suggestedFor(f, "HUSOVA 1058, JIČIN")).isNull();
    Store jicin = branch(f, "Husova 1058", "Jičín", "506 01");
    assertThat(suggestedFor(f, "HUSOVA 1058, JIČIN")).isEqualTo(jicin.getId());
    assertThat(suggestedFor(f, "HLAVNÍ 1, PRAHA 4, NUSLE")).isEqualTo(f.store().getId());
  }

  @Test
  void reprocessingDropsStoredHeadquartersAddress() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    String headquarters = "251 01 Říčany u Prahy";
    List<WorkerReceiptResult.Line> lines = List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR));
    // Bez IČO: hlavičky se dřív lišily názvem z řádku „FIL", nový profil je sjednotí.
    Long other = uploadWithHeader(owner, "BILLA", headquarters, null, lines);
    updateHeader(owner.getPublicUid(), other, branch(f, "Plzeňská 1100", "Rokycany", null).getId(), null);
    Long receiptId = uploadWithHeader(owner, "FIL JIČÍN HUSOVA 1058", headquarters, null, lines);

    // Starší worker PSČ sídla neposílá — chybějící adresa pak znamená jen „nepřečteno".
    reprocessWithoutAddress(receiptId, "FIL JIČÍN HUSOVA 1058", null, lines);
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getStoreAddressRaw()).isEqualTo(headquarters);

    reprocessWithoutAddress(receiptId, "BILLA", "25101", lines);
    Receipt receipt = receiptRepository.findById(receiptId).orElseThrow();
    assertThat(receipt.getStoreAddressRaw()).isNull();
    assertThat(receipt.getSuggestedStoreId()).isNull();
  }

  @Test
  void knownLabelsIgnoreStoredHeadquartersAddressLikeResult() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    String headquarters = "251 01 Říčany u Prahy";
    List<WorkerReceiptResult.Line> lines = List.of(
        displayLine("TATRA MASLO 250G", "Tatra maslo 250g", null, null, null));
    Long other = uploadWithHeader(owner, "BILLA", headquarters, null, lines);
    updateHeader(owner.getPublicUid(), other, branch(f, "Plzeňská 1100", "Rokycany", null).getId(), null);
    Long lineId = lines(other).getFirst().getId();
    Product butter = chainProduct(f, "Tatra máslo", new BigDecimal("250"), NetContentUom.G);
    reviewService.matchLine(owner.getPublicUid(), lineId, butter.getId(), false);
    reviewService.confirmLines(owner.getPublicUid(), other, List.of(lineId), ObservationSource.WEB);
    Long receiptId = uploadWithHeader(owner, "FIL JIČÍN HUSOVA 1058", headquarters, null, lines);

    workerService.requeue(List.of(receiptId), null);
    workerService.lease(10);
    assertThat(knownWithoutAddress(receiptId, null)).containsExactly(0);
    // Uložené sídlo se zahodí už tady — jinak by se obchod určil jinak než z výsledku.
    assertThat(knownWithoutAddress(receiptId, "25101")).isEmpty();
    workerService.submitResult(receiptId, new WorkerReceiptResult(ReceiptProcessingStatus.PROCESSED,
        "test-model-2", "raw2", null, "BILLA", null, null, null, null, "CZK", lines, null, null, "25101"));
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getSuggestedStoreId()).isNull();
  }

  private List<Integer> knownWithoutAddress(Long receiptId, String headquartersPostalCode) {
    return workerService.knownLabels(receiptId, new cz.kvalitacena.controller.worker.WorkerKnownLabelsRequest(
        "BILLA", null, null, null, "CZK", false, headquartersPostalCode,
        List.of(new cz.kvalitacena.controller.worker.WorkerKnownLabelsRequest.Line("TATRA MASLO 250G", null))));
  }

  @Test
  void reprocessingKeepsStoredBranchAddressWhenBranchLineIsUnreadable() {
    List<WorkerReceiptResult.Line> lines = List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR));
    Long receiptId = uploadWithHeader(persistUser(), "BILLA", "HUSOVA 1058, JIČÍN", null, lines);
    reprocessWithoutAddress(receiptId, "BILLA", "251 01", lines);
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getStoreAddressRaw())
        .isEqualTo("HUSOVA 1058, JIČÍN");
  }

  private void reprocessWithoutAddress(Long receiptId, String storeName, String headquartersPostalCode,
      List<WorkerReceiptResult.Line> lines) {
    assertThat(workerService.requeue(List.of(receiptId), null).requeued()).containsExactly(receiptId);
    workerService.lease(10);
    workerService.submitResult(receiptId, new WorkerReceiptResult(ReceiptProcessingStatus.PROCESSED,
        "test-model-2", "raw2", null, storeName, null, null, null, null, "CZK", lines, null, null,
        headquartersPostalCode));
  }

  @Test
  void storeWithoutChainIsSuggestedEvenWithoutAddress() {
    String name = "Krámek " + UUID.randomUUID();
    Store store = storeRepository.saveAndFlush(Store.builder().name(name).street("Dlouhá 3").city("Brno")
        .country("CZ").status(StoreStatus.ACTIVE).build());
    Long receiptId = uploadWithHeader(persistUser(), name, null, null, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR)));
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getSuggestedStoreId()).isEqualTo(store.getId());
  }

  private Store branch(Fixture f, String street, String city, String postalCode) {
    return storeRepository.saveAndFlush(Store.builder().name(f.store().getName()).street(street).city(city)
        .postalCode(postalCode).country("CZ").chain(f.chain()).ico(f.ico()).status(StoreStatus.ACTIVE).build());
  }

  /** Návrh obchodu pro účtenku řetězce s danou adresou v hlavičce, od nového uživatele. */
  private Long suggestedFor(Fixture f, String address) {
    Long receiptId = uploadWithHeader(persistUser(), f.store().getName(), address, f.ico(), List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR)));
    return receiptRepository.findById(receiptId).orElseThrow().getSuggestedStoreId();
  }

  @Test
  void duplicateSameDayIsSkippedWithoutFailingOtherLines() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long first = uploadAndProcess(owner, f, List.of(
        line("ROHLIK A", "1", QuantityUnit.PCS, "3.00", "3.00", null, PriceKind.REGULAR)));
    updateHeader(owner.getPublicUid(), first, f.store().getId(), null);
    ReceiptLine l1 = lines(first).getFirst();
    reviewService.matchLine(owner.getPublicUid(), l1.getId(), f.rohlik().getId(), false);
    reviewService.confirmLines(owner.getPublicUid(), first, List.of(l1.getId()), ObservationSource.WEB);

    Long second = uploadAndProcess(owner, f, List.of(
        line("ROHLIK B", "1", QuantityUnit.PCS, "3.00", "3.00", null, PriceKind.REGULAR),
        line("BANAN", "1", QuantityUnit.KG, "29.90", "29.90", null, PriceKind.REGULAR)));
    updateHeader(owner.getPublicUid(), second, f.store().getId(), null);
    List<ReceiptLine> lines = lines(second);
    reviewService.matchLine(owner.getPublicUid(), lines.get(0).getId(), f.rohlik().getId(), false);
    reviewService.matchLine(owner.getPublicUid(), lines.get(1).getId(), f.banany().getId(), false);

    var result = reviewService.confirmLines(owner.getPublicUid(), second,
        lines.stream().map(ReceiptLine::getId).toList(), ObservationSource.WEB);

    assertThat(result.confirmed()).isEqualTo(1);
    assertThat(result.skipped()).singleElement()
        .satisfies(l -> assertThat(l.getSkipReason()).isEqualTo(ReceiptReviewService.SKIP_DUPLICATE));
  }

  @Test
  void notAReceiptEndsWithoutLinesAndForeignOwnerSeesNothing() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Receipt receipt = receiptService.upload(owner.getPublicUid(), List.of(jpeg()), 1, false, null, null);
    workerService.lease(10);
    workerService.submitResult(receipt.getId(), new WorkerReceiptResult(ReceiptProcessingStatus.NOT_A_RECEIPT,
        "test", "kočka", null, null, null, null, null, null, null, List.of()));

    assertThat(receiptRepository.findById(receipt.getId()).orElseThrow().getProcessingStatus())
        .isEqualTo(ReceiptProcessingStatus.NOT_A_RECEIPT);
    AppUser stranger = persistUser();
    assertThat(receiptService.ownerImage(stranger.getPublicUid(), receipt.getId(), 0)).isEmpty();
    assertThat(receiptService.ownerImage(owner.getPublicUid(), receipt.getId(), 0)).isPresent();
    assertThat(f).isNotNull();
  }

  @Test
  void uploadRequiresCurrentConsentVersion() {
    AppUser owner = persistUser();
    assertThatThrownBy(() -> receiptService.upload(owner.getPublicUid(), List.of(jpeg()), 0, false, null, null))
        .isInstanceOf(ValidationException.class);
  }

  @Test
  void retentionDeletesImagesButKeepsLines() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "3.00", "3.00", null, PriceKind.REGULAR)));
    jdbcTemplate.update("UPDATE core.receipt SET processed_at = now() - interval '40 days' WHERE id = ?", receiptId);

    retentionService.deleteExpiredImages();

    assertThat(receiptRepository.findById(receiptId).orElseThrow().getImagesDeletedAt()).isNotNull();
    assertThat(receiptService.ownerImage(owner.getPublicUid(), receiptId, 0)).isEmpty();
    assertThat(lines(receiptId)).hasSize(1);
  }

  @Test
  void ownMatchingDoesNotMarkReceiptAsUnseen() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "3.00", "3.00", null, PriceKind.REGULAR)));
    receiptService.markSeen(owner.getPublicUid(), receiptId);

    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    reviewService.matchLine(owner.getPublicUid(), lines(receiptId).getFirst().getId(), f.rohlik().getId(), false);

    // Novinka je jen návrh od jiných lidí — vlastní úprava odznak ani notifikaci nespouští.
    assertThat(receiptRepository.countUnseen(owner.getId())).isZero();
  }

  @Test
  void discountedLineRecordsPromoEvenWhenRegularWasRecordedToday() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long first = uploadAndProcess(owner, f, List.of(
        line("MLEKO", "1", QuantityUnit.PCS, "24.90", "24.90", null, PriceKind.REGULAR)));
    confirmSingle(owner, f, first, f.rohlik());

    Long second = uploadAndProcess(owner, f, List.of(
        line("MLEKO", "1", QuantityUnit.PCS, "24.90", "24.90", "5.00", PriceKind.CLUB_CARD)));
    var result = confirmSingle(owner, f, second, f.rohlik());

    // Běžná cena už dnes zapsaná je — vynechá se, klubová cena po slevě se ale zapsat musí.
    assertThat(result.confirmed()).isEqualTo(1);
    assertThat(result.skipped()).isEmpty();
    assertThat(jdbcTemplate.queryForList(
        "SELECT price_kind FROM core.price_observation WHERE product_id = ? ORDER BY price_kind",
        String.class, f.rohlik().getId())).containsExactly("CLUB_CARD", "REGULAR");
    assertThat(lines(second).getFirst().isConfirmed()).isTrue();
  }

  @Test
  void loyaltyCardTicksPlainDiscountAsClubPrice() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    // „SLEVA -5,00" bez slova klub/karta — worker ji odhadne jako běžnou slevu.
    Long receiptId = uploadAndProcess(owner, f, List.of(
        line("MLEKO", "1", QuantityUnit.PCS, "24.90", "24.90", "5.00", PriceKind.REGULAR)));
    reviewService.setLoyaltyCard(owner.getPublicUid(), receiptId, true);
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getLoyaltyCardUsed()).isTrue();

    confirmSingle(owner, f, receiptId, f.rohlik());

    assertThat(jdbcTemplate.queryForList(
        "SELECT price_kind FROM core.price_observation WHERE product_id = ? ORDER BY price_kind",
        String.class, f.rohlik().getId())).containsExactly("CLUB_CARD", "REGULAR");
  }

  @Test
  void loyaltyCardOfForeignReceiptCannotBeSet() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    AppUser other = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        line("MLEKO", "1", QuantityUnit.PCS, "24.90", "24.90", "5.00", PriceKind.REGULAR)));

    assertThatThrownBy(() -> reviewService.setLoyaltyCard(other.getPublicUid(), receiptId, true))
        .isInstanceOf(NotFoundException.class);
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getLoyaltyCardUsed()).isNull();
  }

  @Test
  void unknownLineIdFailsBeforeAnyPriceIsRecorded() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "3.00", "3.00", null, PriceKind.REGULAR)));
    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    ReceiptLine line = lines(receiptId).getFirst();
    reviewService.matchLine(owner.getPublicUid(), line.getId(), f.rohlik().getId(), false);

    assertThatThrownBy(() -> reviewService.confirmLines(owner.getPublicUid(), receiptId,
        List.of(line.getId(), Long.MAX_VALUE), ObservationSource.WEB))
        .isInstanceOf(NotFoundException.class);
    assertThat(jdbcTemplate.queryForObject(
        "SELECT count(*) FROM core.price_observation WHERE product_id = ?", Long.class, f.rohlik().getId())).isZero();
  }

  @Test
  void jobWhoseLeaseExpiredTooOftenEndsAsFailed() {
    AppUser owner = persistUser();
    Receipt receipt = receiptService.upload(owner.getPublicUid(), List.of(jpeg()), 1, false, null, null);
    // Worker na ní třikrát spadl bez /fail — lease vypršel, pokusy jsou vyčerpané.
    jdbcTemplate.update("UPDATE ai.receipt_job SET attempts = 3, lease_until = now() - interval '1 minute' "
        + "WHERE receipt_id = ?", receipt.getId());

    List<WorkerReceiptJob> leased = workerService.lease(10);

    assertThat(leased).noneMatch(j -> j.receiptId().equals(receipt.getId()));
    assertThat(receiptRepository.findById(receipt.getId()).orElseThrow().getProcessingStatus())
        .isEqualTo(ReceiptProcessingStatus.FAILED);
  }

  @Test
  void lateResultOrFailureDoesNotTouchProcessedReceipt() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "3.00", "3.00", null, PriceKind.REGULAR)));
    Long lineId = lines(receiptId).getFirst().getId();

    // Worker nedostal odpověď na /result: nahlásí chybu a pak výsledek pošle znovu.
    workerService.fail(receiptId, "timeout", null);
    workerService.submitResult(receiptId, new WorkerReceiptResult(ReceiptProcessingStatus.PROCESSED,
        "test-model", "raw", null, null, null, null, null, null, "CZK", List.of(
            line("JINY", "1", QuantityUnit.PCS, "9.00", "9.00", null, PriceKind.REGULAR),
            line("DALSI", "1", QuantityUnit.PCS, "1.00", "1.00", null, PriceKind.REGULAR))));

    assertThat(receiptRepository.findById(receiptId).orElseThrow().getProcessingStatus())
        .isEqualTo(ReceiptProcessingStatus.PROCESSED);
    assertThat(lines(receiptId)).singleElement().satisfies(l -> assertThat(l.getId()).isEqualTo(lineId));
  }

  @Test
  void failFromExpiredLeaseIsIgnoredButCurrentLeaseFails() {
    AppUser owner = persistUser();
    Receipt receipt = receiptService.upload(owner.getPublicUid(), List.of(jpeg()), 1, false, null, null);
    WorkerReceiptJob job = workerService.lease(10).stream()
        .filter(j -> j.receiptId().equals(receipt.getId())).findFirst().orElseThrow();

    // Opožděné hlášení z dřívějšího pronájmu nesmí shodit ten, na kterém se právě pracuje.
    workerService.fail(receipt.getId(), "z dřívějšího pronájmu", job.leaseUntil().minusMinutes(15));
    assertThat(receiptRepository.findById(receipt.getId()).orElseThrow().getProcessingStatus())
        .isEqualTo(ReceiptProcessingStatus.PROCESSING);

    // Lease prošel JSONem do workeru a zpět — porovnává se okamžik, ne zápis s offsetem.
    workerService.fail(receipt.getId(), "OCR spadlo", job.leaseUntil().withOffsetSameInstant(ZoneOffset.UTC));
    assertThat(receiptRepository.findById(receipt.getId()).orElseThrow().getProcessingStatus())
        .isEqualTo(ReceiptProcessingStatus.QUEUED);
  }

  @Test
  void pseudonymizationCutsReceiptLinkButLineStaysLocked() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "3.00", "3.00", null, PriceKind.REGULAR)));
    confirmSingle(owner, f, receiptId, f.rohlik());
    jdbcTemplate.update("UPDATE core.price_observation SET observed_at = now() - interval '200 days' "
        + "WHERE product_id = ?", f.rohlik().getId());

    pseudonymizationService.pseudonymizeOldObservations();

    // Účtenka drží vlastníka po celý život účtu — vazba cena ↔ řádek musí zmizet v obou směrech.
    assertThat(jdbcTemplate.queryForObject(
        "SELECT count(*) FROM core.price_observation WHERE product_id = ? AND receipt_line_id IS NOT NULL",
        Long.class, f.rohlik().getId())).isZero();
    ReceiptLine line = lines(receiptId).getFirst();
    assertThat(line.getObservationId()).isNull();
    assertThat(line.isConfirmed()).isTrue();
    assertThatThrownBy(() -> reviewService.unmatchLine(owner.getPublicUid(), line.getId()))
        .isInstanceOf(ValidationException.class);
    assertThat(reviewService.confirmLines(owner.getPublicUid(), receiptId, List.of(line.getId()),
        ObservationSource.WEB).confirmed()).isZero();
  }

  @Test
  void myReceiptsFiltersByStatusGroupAndCountsEveryGroup() {
    AppUser owner = persistUser();
    Long queued = uploadWithStatus(owner, "QUEUED", "PENDING", 60);
    Long processing = uploadWithStatus(owner, "PROCESSING", "PENDING", 50);
    Long fresh = uploadWithStatus(owner, "PROCESSED", "PENDING", 40);
    Long started = uploadWithStatus(owner, "PROCESSED", "IN_PROGRESS", 30);
    Long done = uploadWithStatus(owner, "PROCESSED", "DONE", 20);
    Long unreadable = uploadWithStatus(owner, "UNREADABLE", "PENDING", 10);
    // Cizí účtenka se nesmí započítat do žádné skupiny.
    uploadWithStatus(persistUser(), "PROCESSED", "PENDING", 5);

    ReceiptService.ReceiptPage all = receiptService.myReceipts(owner.getPublicUid(), 20, 0, null);
    assertThat(all.filterCounts()).isEqualTo(new ReceiptService.ReceiptFilterCounts(6, 2, 2, 1, 1));
    assertThat(all.totalCount()).isEqualTo(6);
    assertThat(ids(all)).containsExactly(unreadable, done, started, fresh, processing, queued);

    assertThat(ids(receiptService.myReceipts(owner.getPublicUid(), 20, 0, ReceiptListFilter.TO_REVIEW)))
        .containsExactly(started, fresh);
    assertThat(ids(receiptService.myReceipts(owner.getPublicUid(), 20, 0, ReceiptListFilter.PROCESSING)))
        .containsExactly(processing, queued);
    assertThat(ids(receiptService.myReceipts(owner.getPublicUid(), 20, 0, ReceiptListFilter.DONE)))
        .containsExactly(done);
    assertThat(ids(receiptService.myReceipts(owner.getPublicUid(), 20, 0, ReceiptListFilter.FAILED)))
        .containsExactly(unreadable);

    // Stránkování uvnitř filtru: totalCount a hasMore platí pro filtr, ne pro všechny účtenky.
    ReceiptService.ReceiptPage firstPage =
        receiptService.myReceipts(owner.getPublicUid(), 1, 0, ReceiptListFilter.TO_REVIEW);
    assertThat(ids(firstPage)).containsExactly(started);
    assertThat(firstPage.totalCount()).isEqualTo(2);
    assertThat(firstPage.hasMore()).isTrue();
    ReceiptService.ReceiptPage lastPage =
        receiptService.myReceipts(owner.getPublicUid(), 1, 1, ReceiptListFilter.TO_REVIEW);
    assertThat(ids(lastPage)).containsExactly(fresh);
    assertThat(lastPage.hasMore()).isFalse();
  }

  /**
   * Účtenka v daném stavu bez workeru. Job se maže, ať ji nevezme {@code lease} jiného testu;
   * {@code minutesAgo} dává jednoznačné pořadí podle created_at.
   */
  private Long uploadWithStatus(AppUser owner, String processingStatus, String reviewStatus, int minutesAgo) {
    Long id = receiptService.upload(owner.getPublicUid(), List.of(jpeg()), 1, false, null, null).getId();
    jdbcTemplate.update("DELETE FROM ai.receipt_job WHERE receipt_id = ?", id);
    jdbcTemplate.update("UPDATE core.receipt SET processing_status = ?, review_status = ?, "
        + "processed_at = CASE WHEN ? = 'PROCESSED' THEN now() END, "
        + "created_at = now() - make_interval(mins => ?) WHERE id = ?",
        processingStatus, reviewStatus, processingStatus, minutesAgo, id);
    return id;
  }

  private static List<Long> ids(ReceiptService.ReceiptPage page) {
    return page.items().stream().map(Receipt::getId).toList();
  }

  @Test
  void repeatedUploadWithSameClientIdReturnsSameReceipt() {
    AppUser owner = persistUser();
    UUID clientUploadId = UUID.randomUUID();

    Receipt first = receiptService.upload(owner.getPublicUid(), List.of(jpeg()), 1, false, null, clientUploadId);
    Receipt again = receiptService.upload(owner.getPublicUid(), List.of(jpeg()), 1, false, null, clientUploadId);

    assertThat(again.getId()).isEqualTo(first.getId());
    assertThat(receiptRepository.countByOwnerUserId(owner.getId())).isEqualTo(1);
  }

  @Test
  void typedQueryWinsOverSuggestionsFromReceiptLabel() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long first = uploadAndProcess(owner, f, List.of(
        line("TUK.ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR)));
    confirmSingle(owner, f, first, f.rohlik());
    AppUser other = persistUser();
    Long second = uploadAndProcess(other, f, List.of(
        line("TUK.ROHLIK", "1", QuantityUnit.PCS, "2.90", "2.90", null, PriceKind.REGULAR)));

    List<Product> found = matchingService.suggestions(lines(second).getFirst(), f.store(),
        f.banany().getName(), null, 1);

    assertThat(found).extracting(Product::getId).containsExactly(f.banany().getId());
  }

  @Test
  void reprocessingKeepsConfirmedLineAndReplacesTheRest() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "3.00", "3.00", null, PriceKind.REGULAR),
        line("XYZ 5OOG", "1", QuantityUnit.PCS, "9.00", "9.00", null, PriceKind.REGULAR)));
    OffsetDateTime purchasedAt = receiptRepository.findById(receiptId).orElseThrow().getPurchasedAt();
    confirmSingle(owner, f, receiptId, f.rohlik());
    ReceiptLine confirmed = lines(receiptId).getFirst();
    Long replacedId = lines(receiptId).get(1).getId();
    assertThat(confirmed.isConfirmed()).isTrue();

    var requeued = workerService.requeue(List.of(receiptId), null);

    assertThat(requeued.requeued()).containsExactly(receiptId);
    // Vlastník s účtenkou pracuje dál, worker na obrázky dosáhne.
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getProcessingStatus())
        .isEqualTo(ReceiptProcessingStatus.PROCESSED);
    assertThat(workerService.image(receiptId, 0)).isPresent();
    assertThat(workerService.lease(10)).anySatisfy(j -> {
      assertThat(j.receiptId()).isEqualTo(receiptId);
      assertThat(j.imagePaths()).hasSize(2);
      assertThat(j.rawText()).isNull();
    });
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getProcessingStatus())
        .isEqualTo(ReceiptProcessingStatus.PROCESSED);

    workerService.submitResult(receiptId, new WorkerReceiptResult(ReceiptProcessingStatus.PROCESSED,
        "test-model-2", "raw2", null, f.store().getName(), null, null, null, new BigDecimal("12.00"), "CZK", List.of(
            line("ROHLIK", "1", QuantityUnit.PCS, "3.00", "3.00", null, PriceKind.REGULAR),
            line("XYZ 500G", "1", QuantityUnit.PCS, "9.00", "9.00", null, PriceKind.REGULAR),
            line("NOVA POLOZKA", "1", QuantityUnit.PCS, "4.00", "4.00", null, PriceKind.REGULAR))));

    List<ReceiptLine> after = lines(receiptId);
    assertThat(after).extracting(ReceiptLine::getLabelRaw).containsExactly("ROHLIK", "XYZ 500G", "NOVA POLOZKA");
    assertThat(after.getFirst().getId()).isEqualTo(confirmed.getId());
    assertThat(after.getFirst().getObservationId()).isEqualTo(confirmed.getObservationId());
    assertThat(after).extracting(ReceiptLine::getId).doesNotContain(replacedId);
    Receipt receipt = receiptRepository.findById(receiptId).orElseThrow();
    // Datum nákupu (patička) v novém výsledku chybí — zůstává původní, obchod potvrzený uživatelem taky.
    assertThat(receipt.getPurchasedAt()).isEqualTo(purchasedAt);
    assertThat(receipt.getStoreId()).isEqualTo(f.store().getId());
    assertThat(receipt.getStoreAddressRaw()).isEqualTo("Hlavní 1, Praha");
    assertThat(receipt.getTotalAmount()).isEqualByComparingTo("12.00");
    assertThat(receipt.getReviewStatus().name()).isEqualTo("IN_PROGRESS");
    assertThat(receipt.getSeenAt()).isNull();
    assertThat(workerService.image(receiptId, 0)).isEmpty();
  }

  @Test
  void reprocessingAfterRetentionUsesStoredTextAndWorseResultChangesNothing() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "3.00", "3.00", null, PriceKind.REGULAR)));
    Long lineId = lines(receiptId).getFirst().getId();
    jdbcTemplate.update("UPDATE core.receipt SET processed_at = now() - interval '40 days' WHERE id = ?", receiptId);
    // Patička s DIČ v uloženém textu není — stát, měnu a jazyk z prvního rozpoznání dodá server.
    jdbcTemplate.update("UPDATE core.receipt SET store_country_raw = 'CZ', printed_currency = 'CZK' WHERE id = ?",
        receiptId);
    jdbcTemplate.update("UPDATE ai.receipt_job SET extraction = CAST(? AS JSONB) WHERE receipt_id = ?",
        "{\"locale\": {\"language\": \"cs\"}}", receiptId);
    retentionService.deleteExpiredImages();

    assertThat(workerService.requeue(List.of(receiptId), null).requeued()).containsExactly(receiptId);
    assertThat(workerService.lease(10)).anySatisfy(j -> {
      assertThat(j.receiptId()).isEqualTo(receiptId);
      assertThat(j.imagePaths()).isEmpty();
      assertThat(j.rawText()).isEqualTo("raw");
      assertThat(j.storeCountry()).isEqualTo("CZ");
      assertThat(j.printedCurrency()).isEqualTo("CZK");
      assertThat(j.language()).isEqualTo("cs");
    });
    workerService.submitResult(receiptId, new WorkerReceiptResult(ReceiptProcessingStatus.UNREADABLE,
        null, null, null, null, null, null, null, null, null, List.of()));

    assertThat(receiptRepository.findById(receiptId).orElseThrow().getProcessingStatus())
        .isEqualTo(ReceiptProcessingStatus.PROCESSED);
    assertThat(lines(receiptId)).extracting(ReceiptLine::getId).containsExactly(lineId);
    assertThat(jdbcTemplate.queryForObject("SELECT last_error FROM ai.receipt_job WHERE receipt_id = ?",
        String.class, receiptId)).contains("UNREADABLE");

    // Stejný výsledek podruhé: řádky se nemění a účtenka se vlastníkovi nerozsvítí.
    receiptService.markSeen(owner.getPublicUid(), receiptId);
    workerService.requeue(List.of(receiptId), null);
    workerService.lease(10);
    workerService.submitResult(receiptId, new WorkerReceiptResult(ReceiptProcessingStatus.PROCESSED,
        null, null, null, null, null, null, null, null, null, List.of(
            line("ROHLIK", "1", QuantityUnit.PCS, "3.00", "3.00", null, PriceKind.REGULAR))));

    assertThat(lines(receiptId)).extracting(ReceiptLine::getId).containsExactly(lineId);
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getSeenAt()).isNotNull();
    assertThat(jdbcTemplate.queryForObject("SELECT raw_text FROM ai.receipt_job WHERE receipt_id = ?",
        String.class, receiptId)).isEqualTo("raw");
  }

  @Test
  void reprocessingWithSameLinesRefreshesNetContentAndModelHints() {
    Fixture f = fixture();
    String slug = f.rohlik().getCategory().getSlug();
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(hinted("TESTOV.", "Těstoviny", null, null, null, null)));
    Long lineId = lines(receiptId).getFirst().getId();
    receiptService.markSeen(owner.getPublicUid(), receiptId);
    OffsetDateTime lineUpdatedAt = lineUpdatedAt(lineId);

    // Nová verze přečte gramáž z tisku a model navrhne kategorii — řádky jinak stejné.
    reprocess(receiptId, f, List.of(hinted("TESTOV.", "Těstoviny", "500", "G", slug, null)));

    ReceiptLine line = lines(receiptId).getFirst();
    assertThat(line.getId()).isEqualTo(lineId);
    // Vlastníkovi se nic viditelného nezměnilo: účtenka se nerozsvítí (seen_at ani updated_at řádku).
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getSeenAt()).isNotNull();
    assertThat(lineUpdatedAt(lineId)).isEqualTo(lineUpdatedAt);
    var refreshed = productDefaultsService.forLine(line, f.store().getId(), owner.getId());
    assertThat(refreshed.netContentValue()).isEqualByComparingTo("500");
    assertThat(refreshed.netContentUom()).isEqualTo(NetContentUom.G);
    assertThat(refreshed.netContentSource()).isEqualTo(NewProductDefaultsService.Source.RECEIPT);
    assertThat(refreshed.category().getSlug()).isEqualTo(slug);
    assertThat(refreshed.categorySource()).isEqualTo(NewProductDefaultsService.Source.AI);

    // Další verze gramáž z tisku nepřečte a model navrhne jen jednotku — stará vodítka neplatí.
    reprocess(receiptId, f, List.of(hinted("TESTOV.", "Těstoviny", null, null, null, "KG")));

    var unitOnly = productDefaultsService.forLine(lines(receiptId).getFirst(), f.store().getId(), owner.getId());
    assertThat(unitOnly.netContentValue()).isNull();
    assertThat(unitOnly.netContentUom()).isEqualTo(NetContentUom.KG);
    assertThat(unitOnly.netContentSource()).isEqualTo(NewProductDefaultsService.Source.AI);
    assertThat(unitOnly.category()).isNull();

    // Bez vodítek zmizí i návrh modelu.
    reprocess(receiptId, f, List.of(hinted("TESTOV.", "Těstoviny", null, null, null, null)));

    assertThat(lines(receiptId)).extracting(ReceiptLine::getId).containsExactly(lineId);
    assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM ai.receipt_line_hint WHERE line_id = ?",
        Long.class, lineId)).isZero();
    assertThat(lineUpdatedAt(lineId)).isEqualTo(lineUpdatedAt);
  }

  @Test
  void workerResultDoesNotOverwriteHeaderSavedByOwnerMeanwhile() throws Exception {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        line("ROHLIK", "1", QuantityUnit.PCS, "3.00", "3.00", null, PriceKind.REGULAR)));
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getStoreId()).isNull();
    assertThat(workerService.requeue(List.of(receiptId), null).requeued()).containsExactly(receiptId);
    assertThat(workerService.lease(10)).anySatisfy(j -> assertThat(j.receiptId()).isEqualTo(receiptId));
    OffsetDateTime ownersTime = OffsetDateTime.now().minusDays(1).truncatedTo(java.time.temporal.ChronoUnit.SECONDS);

    // Vlastník opravuje obchod a datum ve chvíli, kdy worker odevzdává nové rozpoznání.
    var worker = new org.springframework.transaction.support.TransactionTemplate(transactionManager).execute(tx -> {
      updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), ownersTime);
      var submit = java.util.concurrent.CompletableFuture.runAsync(() -> workerService.submitResult(receiptId,
          new WorkerReceiptResult(ReceiptProcessingStatus.PROCESSED, "test-model-2", "raw2", null,
              f.store().getName(), "Nová 2, Brno", null, null, null, "EUR", List.of(
                  line("ROHLIK", "1", QuantityUnit.PCS, "3.00", "3.00", null, PriceKind.REGULAR),
                  line("NOVA POLOZKA", "1", QuantityUnit.PCS, "4.00", "4.00", null, PriceKind.REGULAR)))));
      try {
        Thread.sleep(500);
      } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
      }
      // Worker čeká na zámek účtenky, dokud úprava vlastníka nedoběhne.
      assertThat(submit.isDone()).isFalse();
      return submit;
    });
    worker.get(30, java.util.concurrent.TimeUnit.SECONDS);

    Receipt receipt = receiptRepository.findById(receiptId).orElseThrow();
    assertThat(receipt.getStoreId()).isEqualTo(f.store().getId());
    assertThat(receipt.getPurchasedAt()).isAtSameInstantAs(ownersTime);
    assertThat(receipt.getCurrency()).isEqualTo("CZK");
    // Zápis workeru po úpravě vlastníka platí taky — nová syrová hlavička i řádky.
    assertThat(receipt.getStoreAddressRaw()).isEqualTo("Nová 2, Brno");
    assertThat(lines(receiptId)).extracting(ReceiptLine::getLabelRaw).containsExactly("ROHLIK", "NOVA POLOZKA");
  }

  @Test
  void requeuedFailedReceiptIsProcessedFromScratch() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Receipt receipt = receiptService.upload(owner.getPublicUid(), List.of(jpeg()), 1, false, null, null);
    jdbcTemplate.update("UPDATE ai.receipt_job SET attempts = 3, lease_until = now() - interval '1 minute' "
        + "WHERE receipt_id = ?", receipt.getId());
    workerService.lease(10);
    assertThat(receiptRepository.findById(receipt.getId()).orElseThrow().getProcessingStatus())
        .isEqualTo(ReceiptProcessingStatus.FAILED);

    var first = workerService.requeue(List.of(receipt.getId(), Long.MAX_VALUE), null);
    var second = workerService.requeue(List.of(receipt.getId()), null);

    assertThat(first.requeued()).containsExactly(receipt.getId());
    assertThat(first.skipped()).extracting(ReceiptWorkerService.RequeueResult.Skipped::reason).containsExactly("not found");
    assertThat(second.skipped()).extracting(ReceiptWorkerService.RequeueResult.Skipped::reason)
        .containsExactly("already queued (attempts 0/3)");
    assertThat(receiptRepository.findById(receipt.getId()).orElseThrow().getProcessingStatus())
        .isEqualTo(ReceiptProcessingStatus.QUEUED);

    assertThat(workerService.lease(10)).anySatisfy(j -> assertThat(j.receiptId()).isEqualTo(receipt.getId()));
    assertThat(receiptRepository.findById(receipt.getId()).orElseThrow().getProcessingStatus())
        .isEqualTo(ReceiptProcessingStatus.PROCESSING);
    workerService.submitResult(receipt.getId(), new WorkerReceiptResult(ReceiptProcessingStatus.PROCESSED,
        "test-model", "raw", null, f.store().getName(), null, "CZ" + f.ico(), null, null, "CZK", List.of(
            line("ROHLIK", "1", QuantityUnit.PCS, "3.00", "3.00", null, PriceKind.REGULAR))));

    assertThat(receiptRepository.findById(receipt.getId()).orElseThrow().getProcessingStatus())
        .isEqualTo(ReceiptProcessingStatus.PROCESSED);
    assertThat(lines(receipt.getId())).hasSize(1);
    assertThat(jobRepository.findFinishedReceiptIdsSince(OffsetDateTime.now().minusMinutes(5), 500))
        .contains(receipt.getId());
  }

  @Test
  void requeueOfLeasedReceiptReportsLeaseAndResetsAttempts() {
    AppUser owner = persistUser();
    Receipt receipt = receiptService.upload(owner.getPublicUid(), List.of(jpeg()), 1, false, null, null);
    // Worker účtenku vyzvedl a byl přerušen bez /fail — lease visí, pokusy jsou vyčerpané.
    assertThat(workerService.lease(10)).anySatisfy(j -> assertThat(j.receiptId()).isEqualTo(receipt.getId()));
    jdbcTemplate.update("UPDATE ai.receipt_job SET attempts = 3 WHERE receipt_id = ?", receipt.getId());

    var held = workerService.requeue(List.of(receipt.getId()), null);

    assertThat(held.requeued()).isEmpty();
    assertThat(held.skipped()).extracting(ReceiptWorkerService.RequeueResult.Skipped::reason)
        .singleElement().asString().startsWith("already queued, leased until ").endsWith("(attempts 3/3)");
    // Dokud lease platí, worker účtenku nedostane.
    assertThat(workerService.lease(10)).noneSatisfy(j -> assertThat(j.receiptId()).isEqualTo(receipt.getId()));

    // Po vypršení lease ji worker vyzvedne — bez nového rozpoznání by ji lease() tiše ukončil
    // jako „lease expired after 3 attempts".
    jdbcTemplate.update("UPDATE ai.receipt_job SET lease_until = now() - interval '1 minute' WHERE receipt_id = ?",
        receipt.getId());
    assertThat(workerService.lease(10)).anySatisfy(j -> assertThat(j.receiptId()).isEqualTo(receipt.getId()));
    assertThat(jobRepository.findByReceiptId(receipt.getId()).orElseThrow().getAttempts()).isEqualTo((short) 1);
  }

  private ReceiptReviewService.ConfirmResult confirmSingle(AppUser owner, Fixture f, Long receiptId, Product product) {
    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    ReceiptLine line = lines(receiptId).getFirst();
    reviewService.matchLine(owner.getPublicUid(), line.getId(), product.getId(), false);
    return reviewService.confirmLines(owner.getPublicUid(), receiptId, List.of(line.getId()), ObservationSource.WEB);
  }

  @Test
  void confirmedLineTeachesEanToProductWithoutCodeAndNextReceiptMatchesByCode() {
    Fixture f = fixture();
    Product okurky = packaged(f, "Okurky");
    String ean = randomEan13();
    AppUser owner = persistUser();
    Long first = uploadAndProcess(owner, f, List.of(lineWithCode("NAKL. OKURKY", ean)));
    updateHeader(owner.getPublicUid(), first, f.store().getId(), null);
    ReceiptLine line = lines(first).getFirst();
    reviewService.matchLine(owner.getPublicUid(), line.getId(), okurky.getId(), false);
    reviewService.confirmLines(owner.getPublicUid(), first, List.of(line.getId()), ObservationSource.WEB);

    assertThat(gtinsOf(okurky)).containsExactly("0" + ean);

    // Jiný uživatel, jiný text řádku — spáruje se podle EAN, ne podle naučeného označení.
    AppUser other = persistUser();
    Long second = uploadAndProcess(other, f, List.of(lineWithCode("OKURKY STERIL.", ean)));
    updateHeader(other.getPublicUid(), second, f.store().getId(), null);
    ReceiptLine auto = lines(second).getFirst();
    assertThat(auto.getMatchSource()).isEqualTo(ReceiptMatchSource.CODE);
    assertThat(auto.getProductId()).isEqualTo(okurky.getId());
  }

  @Test
  void eanIsNotLearnedWhenProductHasOneOrCodeIsInvalidOrTaken() {
    Fixture f = fixture();
    Product withEan = packaged(f, "S kódem");
    String existing = randomEan13();
    jdbcTemplate.update("INSERT INTO core.product_code (product_id, code, code_type, is_primary) VALUES (?, ?, 'GTIN', true)",
        withEan.getId(), "0" + existing);
    Product withoutEan = packaged(f, "Bez kódu");
    String misread = randomEan13();
    misread = misread.substring(0, 12) + (char) ('0' + (misread.charAt(12) - '0' + 1) % 10);
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        lineWithCode("JINY EAN", randomEan13()),     // zboží už EAN má
        lineWithCode("SPATNE PRECTENY", misread),     // kontrolní číslice nesedí
        lineWithCode("CIZI EAN", existing),           // EAN patří jinému zboží
        lineWithCode("ROHLIK", randomEan13())));      // bezkódová položka
    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    List<ReceiptLine> lines = lines(receiptId);
    reviewService.matchLine(owner.getPublicUid(), lines.get(0).getId(), withEan.getId(), false);
    reviewService.matchLine(owner.getPublicUid(), lines.get(1).getId(), withoutEan.getId(), false);
    reviewService.matchLine(owner.getPublicUid(), lines.get(2).getId(), withoutEan.getId(), false);
    reviewService.matchLine(owner.getPublicUid(), lines.get(3).getId(), f.rohlik().getId(), false);

    var result = reviewService.confirmLines(owner.getPublicUid(), receiptId,
        lines.stream().map(ReceiptLine::getId).toList(), ObservationSource.WEB);

    // Ceny se zapsaly všechny — nenaučený EAN potvrzení neshodí (druhý řádek k témuž zboží
    // je denní duplicita, ne chyba).
    assertThat(result.confirmed() + result.skipped().size()).isEqualTo(4);
    assertThat(result.skipped()).allSatisfy(l -> assertThat(l.getSkipReason()).isEqualTo(ReceiptReviewService.SKIP_DUPLICATE));
    assertThat(gtinsOf(withEan)).containsExactly("0" + existing);
    assertThat(gtinsOf(withoutEan)).isEmpty();
    assertThat(gtinsOf(f.rohlik())).isEmpty();
  }

  private List<String> gtinsOf(Product product) {
    return jdbcTemplate.queryForList(
        "SELECT code FROM core.product_code WHERE product_id = ? AND code_type = 'GTIN'", String.class, product.getId());
  }

  private Product packaged(Fixture f, String name) {
    return productRepository.saveAndFlush(Product.builder()
        .name(name + " " + UUID.randomUUID().toString().substring(0, 8)).category(f.rohlik().getCategory())
        .unitBase(UnitBase.COUNT).netContentBase(BigDecimal.ONE).status(ProductStatus.ACTIVE).build());
  }

  @Test
  void unambiguousNameSuggestsProductAsFuzzyAndStoresDisplayName() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Product nugeta = chainProduct(f, "Nugeta arašídová", new BigDecimal("340"), NetContentUom.G);
    Long receiptId = uploadAndProcess(owner, f, List.of(
        displayLine("NUGETA ARASÍDOVÁ340G", "Nugeta arašídová 340g", "340", "G", null),
        displayLine("NUGETA ARASÍDOVÁ400G", "Nugeta arašídová 400g", "400", "G", null)));

    List<ReceiptLine> lines = lines(receiptId);
    assertThat(lines.get(0).getLabelDisplay()).isEqualTo("Nugeta arašídová 340g");
    assertThat(lines.get(0).getLabelDisplaySource()).isEqualTo(LabelDisplaySource.RULES);
    assertThat(lines.get(0).getNetContentHintUom()).isEqualTo(NetContentUom.G);
    assertThat(lines.get(0).getStatus()).isEqualTo(ReceiptLineStatus.SUGGESTED);
    assertThat(lines.get(0).getMatchSource()).isEqualTo(ReceiptMatchSource.FUZZY);
    assertThat(lines.get(0).getProductId()).isEqualTo(nugeta.getId());
    // Jiná gramáž = jiné zboží (jiné balení), odhad by tiše zapsal cenu ke špatnému.
    assertThat(lines.get(1).getStatus()).isEqualTo(ReceiptLineStatus.UNMATCHED);
  }

  @Test
  void twoSimilarProductsGiveNoFuzzySuggestion() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    chainProduct(f, "Arašídy solené pražené", new BigDecimal("200"), NetContentUom.G);
    chainProduct(f, "Arašídy solené pražené", new BigDecimal("200"), NetContentUom.G);
    Long receiptId = uploadAndProcess(owner, f, List.of(
        displayLine("ARAŠ.SOL.PRAŽ.200G", "Arašídy solené pražené 200g", "200", "G", null)));

    assertThat(lines(receiptId).getFirst().getStatus()).isEqualTo(ReceiptLineStatus.UNMATCHED);
  }

  @Test
  void fuzzyWithEanTeachesCodeOnlyAfterConfirmationAndConflictingEanBlocksIt() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Product kesu = chainProduct(f, "Kešu ořechy natural", new BigDecimal("150"), NetContentUom.G);
    Product mandle = chainProduct(f, "Mandle loupané natural", new BigDecimal("100"), NetContentUom.G);
    jdbcTemplate.update("INSERT INTO core.product_code (product_id, code, code_type, is_primary) VALUES (?, ?, 'GTIN', true)",
        mandle.getId(), GtinNormalization.toGtin14(randomEan13()));
    String kesuEan = randomEan13();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        displayLine("KEŠU OŘ.NAT.150G", "Kešu ořechy natural 150g", "150", "G", kesuEan),
        displayLine("MANDLE LOUP.NAT.100G", "Mandle loupané natural 100g", "100", "G", randomEan13())));

    List<ReceiptLine> lines = lines(receiptId);
    assertThat(lines.get(0).getMatchSource()).isEqualTo(ReceiptMatchSource.FUZZY);
    // Zboží už EAN má a řádek nese jiný — rozpor, ne odhad.
    assertThat(lines.get(1).getStatus()).isEqualTo(ReceiptLineStatus.UNMATCHED);
    assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM core.product_code WHERE product_id = ?",
        Integer.class, kesu.getId())).isZero();

    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    assertThat(lines(receiptId).get(0).getMatchSource()).isEqualTo(ReceiptMatchSource.FUZZY);
    var result = reviewService.confirmLines(owner.getPublicUid(), receiptId, List.of(lines.get(0).getId()),
        ObservationSource.WEB);
    assertThat(result.confirmed()).isEqualTo(1);
    assertThat(jdbcTemplate.queryForObject("SELECT code FROM core.product_code WHERE product_id = ?",
        String.class, kesu.getId())).isEqualTo(GtinNormalization.toGtin14(kesuEan));
  }

  @Test
  void learnedLabelReplacesFuzzyGuessOnOtherReceipts() {
    Fixture f = fixture();
    AppUser first = persistUser();
    AppUser second = persistUser();
    Product guess = chainProduct(f, "Olma Selské mléko", new BigDecimal("1"), NetContentUom.L);
    Long otherReceipt = uploadAndProcess(second, f, List.of(
        displayLine("OLMA SELS.MLÉ.3,9%1L", "Olma Selské mléko 3,9% 1l", "1", "L", null)));
    assertThat(lines(otherReceipt).getFirst().getMatchSource()).isEqualTo(ReceiptMatchSource.FUZZY);

    Product right = chainProduct(f, "Plnotučné mléko 3,9 %", new BigDecimal("1"), NetContentUom.L);
    Long receiptId = uploadAndProcess(first, f, List.of(
        displayLine("OLMA SELS.MLÉ.3,9%1L", "Olma Selské mléko 3,9% 1l", "1", "L", null)));
    updateHeader(first.getPublicUid(), receiptId, f.store().getId(), null);
    ReceiptLine line = lines(receiptId).getFirst();
    reviewService.matchLine(first.getPublicUid(), line.getId(), right.getId(), false);
    reviewService.confirmLines(first.getPublicUid(), receiptId, List.of(line.getId()), ObservationSource.WEB);

    ReceiptLine other = lines(otherReceipt).getFirst();
    assertThat(other.getMatchSource()).isEqualTo(ReceiptMatchSource.LABEL);
    assertThat(other.getProductId()).isEqualTo(right.getId()).isNotEqualTo(guess.getId());
  }

  @Test
  void pairedLabelIsKnownToWorkerAndKeepsNameFromReceipt() {
    Fixture f = fixture();
    AppUser first = persistUser();
    Product butter = chainProduct(f, "Tatra máslo", new BigDecimal("250"), NetContentUom.G);
    Long receiptId = uploadAndProcess(first, f, List.of(
        displayLine("TATRA MASLO 250G", "Tatra maslo 250g", null, null, null)));
    updateHeader(first.getPublicUid(), receiptId, f.store().getId(), null);
    Long lineId = lines(receiptId).getFirst().getId();
    reviewService.matchLine(first.getPublicUid(), lineId, butter.getId(), false);
    reviewService.confirmLines(first.getPublicUid(), receiptId, List.of(lineId), ObservationSource.WEB);

    // Účtenka jiného člověka z téhož řetězce: server zná první řádek ještě před výsledkem
    // (bez ohledu na interpunkci a diakritiku), druhý ne.
    AppUser second = persistUser();
    Long other = receiptService.upload(second.getPublicUid(), List.of(jpeg()), 1, false, OffsetDateTime.now(), null)
        .getId();
    workerService.lease(10);
    var lines = List.of(new cz.kvalitacena.controller.worker.WorkerKnownLabelsRequest.Line("Tatra máslo. 250G", null),
        new cz.kvalitacena.controller.worker.WorkerKnownLabelsRequest.Line("NEZNAME ZBOZI", null));
    assertThat(workerService.knownLabels(other, new cz.kvalitacena.controller.worker.WorkerKnownLabelsRequest(
        f.store().getName(), "Hlavní 1, Praha", "CZ" + f.ico(), null, "CZK", false, null, lines))).containsExactly(0);
    // Bez poznaného obchodu se neví, čí označení platí.
    assertThat(workerService.knownLabels(other, new cz.kvalitacena.controller.worker.WorkerKnownLabelsRequest(
        null, null, null, null, null, null, null, lines))).isEmpty();

    workerService.submitResult(other, new WorkerReceiptResult(ReceiptProcessingStatus.PROCESSED, "test-model", "raw",
        null, f.store().getName(), "Hlavní 1, Praha", "CZ" + f.ico(), OffsetDateTime.now().minusHours(2),
        new BigDecimal("46.52"), "CZK", List.of(
            displayLine("TATRA MASLO 250G", "Tatra maslo 250g", null, null, null))));
    ReceiptLine line = lines(other).getFirst();
    assertThat(line.getMatchSource()).isEqualTo(ReceiptMatchSource.LABEL);
    // Vydaní mobilní klienti labelDisplay předvyplňují do nového zboží — název spárovaného zboží
    // v něm být nesmí, ten si klient bere z product.
    assertThat(line.getProductId()).isEqualTo(butter.getId());
    SecurityContextHolder.getContext().setAuthentication(
        new UsernamePasswordAuthenticationToken(second.getPublicUid(), null, List.of()));
    try {
      var response = ExecutionGraphQlServiceTester.create(graphQlService)
          .document("query($id: ID!) { receipt(id: $id) { lines { labelDisplay product { name } } } }")
          .variable("id", other).execute();
      response.path("receipt.lines[0].labelDisplay").entity(String.class).isEqualTo("Tatra maslo 250g");
      response.path("receipt.lines[0].product.name").entity(String.class).isEqualTo("Tatra máslo");
    } finally {
      SecurityContextHolder.clearContext();
    }

    // Hotová účtenka už není ve frontě, worker se na ni ptát nesmí.
    assertThatThrownBy(() -> workerService.knownLabels(other,
        new cz.kvalitacena.controller.worker.WorkerKnownLabelsRequest(null, null, null, null, null, null, null, lines)))
        .isInstanceOf(cz.kvalitacena.exception.NotFoundException.class);
  }

  @Test
  void operatorMappingIsActiveAtOnceSuggestsOtherReceiptsAndNeedsReplaceToOverride() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        displayLine("GRAN MORAV.STR.100G", "Gran Moravia str. 100g", "100", "G", null),
        displayLine("GRAN MORAV.STR.100G", "Gran Moravia str. 100g", "100", "G", null)));
    assertThat(lines(receiptId)).allMatch(l -> l.getStatus() == ReceiptLineStatus.UNMATCHED);

    List<LabelCurationService.UnmatchedLabel> unmatched = curationService.unmatched(f.chain().getId(), 50);
    assertThat(unmatched).singleElement().satisfies(label -> {
      assertThat(label.label()).isEqualTo("GRAN MORAV.STR.100G");
      assertThat(label.labelDisplay()).isEqualTo("Gran Moravia str. 100g");
      assertThat(label.lineCount()).isEqualTo(2);
      assertThat(label.chainId()).isEqualTo(f.chain().getId());
      assertThat(label.sampleStoreId()).isEqualTo(f.store().getId());
    });

    Product gran = chainProduct(f, "Grana Padano strouhaný sýr", new BigDecimal("100"), NetContentUom.G);
    assertThat(curationService.searchProducts("Grana Padano", f.store().getId(), 5))
        .extracting(LabelCurationService.ProductCandidate::id).contains(gran.getId());
    var created = curationService.map(new LabelCurationService.LabelMappingRequest(
        "GRAN MORAV.STR.100G", f.chain().getId(), null, gran.getId(), false));
    assertThat(created.outcome()).isEqualTo(LabelCurationService.Outcome.CREATED);
    assertThat(created.suggestedLines()).isEqualTo(2);
    assertThat(jdbcTemplate.queryForObject(
        "SELECT status || '/' || source FROM core.product_store_label WHERE product_id = ?", String.class, gran.getId()))
        .isEqualTo("ACTIVE/OPERATOR");
    assertThat(lines(receiptId)).allMatch(l -> l.getMatchSource() == ReceiptMatchSource.LABEL
        && gran.getId().equals(l.getProductId()));
    assertThat(curationService.unmatched(f.chain().getId(), 50)).isEmpty();

    // Oprava na jiné zboží — bez replace konflikt, s replace se přesměrují i nepotvrzené návrhy.
    Product moravia = chainProduct(f, "Gran Moravia strouhaný", new BigDecimal("100"), NetContentUom.G);
    var conflict = curationService.map(new LabelCurationService.LabelMappingRequest(
        "GRAN MORAV. STR. 100G", f.chain().getId(), null, moravia.getId(), false));
    assertThat(conflict.outcome()).isEqualTo(LabelCurationService.Outcome.CONFLICT);
    assertThat(conflict.existingProductId()).isEqualTo(gran.getId());
    var replaced = curationService.map(new LabelCurationService.LabelMappingRequest(
        "GRAN MORAV. STR. 100G", f.chain().getId(), null, moravia.getId(), true));
    assertThat(replaced.outcome()).isEqualTo(LabelCurationService.Outcome.UPDATED);
    assertThat(lines(receiptId)).allMatch(l -> moravia.getId().equals(l.getProductId()));

    // Uživatel, který řádek spáruje jinak, mapování provozovatele nepřepíše.
    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    ReceiptLine first = lines(receiptId).getFirst();
    reviewService.matchLine(owner.getPublicUid(), first.getId(), gran.getId(), false);
    reviewService.confirmLines(owner.getPublicUid(), receiptId, List.of(first.getId()), ObservationSource.WEB);
    assertThat(jdbcTemplate.queryForObject(
        "SELECT product_id FROM core.product_store_label WHERE label_norm = core.norm_label('GRAN MORAV.STR.100G') "
            + "AND chain_id = ?", Long.class, f.chain().getId())).isEqualTo(moravia.getId());
  }

  @Test
  void operatorMappingRejectsInvalidScope() {
    Fixture f = fixture();
    var both = curationService.map(new LabelCurationService.LabelMappingRequest(
        "ROHLIK", f.chain().getId(), f.store().getId(), f.rohlik().getId(), false));
    assertThat(both.outcome()).isEqualTo(LabelCurationService.Outcome.INVALID);
    var noProduct = curationService.map(new LabelCurationService.LabelMappingRequest(
        "ROHLIK", f.chain().getId(), null, -5L, false));
    assertThat(noProduct.outcome()).isEqualTo(LabelCurationService.Outcome.INVALID);
  }

  @Test
  void eanMatchesCatalogEvenWithoutKnownStore() {
    Fixture f = fixture();
    Product okurky = packaged(f, "Okurky bez obchodu");
    String ean = randomEan13();
    jdbcTemplate.update("INSERT INTO core.product_code (product_id, code, code_type, is_primary) VALUES (?, ?, 'GTIN', true)",
        okurky.getId(), "0" + ean);
    AppUser owner = persistUser();
    Receipt receipt = receiptService.upload(owner.getPublicUid(), List.of(jpeg()), 1, false, OffsetDateTime.now(), null);
    workerService.lease(10);
    // Hlavička bez obchodu, který by šel navrhnout — EAN je globální a obchod nepotřebuje.
    workerService.submitResult(receipt.getId(), new WorkerReceiptResult(ReceiptProcessingStatus.PROCESSED,
        "test-model", "raw", Map.of("k", "v"), null, null, null, OffsetDateTime.now().minusHours(2),
        new BigDecimal("44.90"), "CZK", List.of(lineWithCode("NAKL. OKURKY", ean))));

    ReceiptLine line = lines(receipt.getId()).getFirst();
    assertThat(line.getMatchSource()).isEqualTo(ReceiptMatchSource.CODE);
    assertThat(line.getProductId()).isEqualTo(okurky.getId());
  }

  @Test
  void eanKnownOnlyToOffIsSuggestedAndConfirmationCreatesProduct() {
    Fixture f = fixture();
    String ean = randomEan13();
    offSnapshot(ean, f.rohlik().getCategory().getSlug(), "500", "G", Map.of("cs", "Těstoviny vřetena"));
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        displayLine("TESTOV.VRETENA 500G", "Těstoviny vřetena 500g", "500", "G", ean)));
    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);

    ReceiptLine line = lines(receiptId).getFirst();
    assertThat(line.getStatus()).isEqualTo(ReceiptLineStatus.SUGGESTED);
    assertThat(line.getMatchSource()).isEqualTo(ReceiptMatchSource.OFF);
    assertThat(line.getProductId()).isNull();
    assertThat(matchingService.offCandidate(line)).isPresent();

    var result = reviewService.confirmLines(owner.getPublicUid(), receiptId, List.of(line.getId()),
        ObservationSource.MOBILE);

    assertThat(result.confirmed()).isEqualTo(1);
    ReceiptLine confirmed = lines(receiptId).getFirst();
    assertThat(confirmed.getStatus()).isEqualTo(ReceiptLineStatus.MATCHED);
    assertThat(confirmed.getProductId()).isNotNull();
    assertThat(gtinsOf(productRepository.findById(confirmed.getProductId()).orElseThrow())).containsExactly("0" + ean);
    // ODbL: OFF hodnoty se do core.product nekopírují — název OFF má česky, takže zůstane NULL.
    Map<String, Object> stored = jdbcTemplate.queryForMap(
        "SELECT name, net_content_value, category_id FROM core.product WHERE id = ?", confirmed.getProductId());
    assertThat(stored.get("name")).isNull();
    assertThat(stored.get("net_content_value")).isNull();
    assertThat(stored.get("category_id")).isNull();
  }

  @Test
  void offProductWithoutCategoryOrNetContentStaysUnmatched() {
    Fixture f = fixture();
    String noCategory = randomEan13();
    offSnapshot(noCategory, null, "500", "G", Map.of("cs", "Bez kategorie"));
    String noContent = randomEan13();
    offSnapshot(noContent, f.rohlik().getCategory().getSlug(), null, null, Map.of("cs", "Bez gramáže"));
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        lineWithCode("BEZ KATEGORIE", noCategory), lineWithCode("BEZ GRAMAZE", noContent)));

    assertThat(lines(receiptId)).extracting(ReceiptLine::getStatus)
        .containsOnly(ReceiptLineStatus.UNMATCHED);
  }

  @Test
  void offSuggestionUsesProductCreatedMeanwhileWithSameEan() {
    Fixture f = fixture();
    String ean = randomEan13();
    offSnapshot(ean, f.rohlik().getCategory().getSlug(), "1", "L", Map.of("de", "Milch"));
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(lineWithCode("MLEKO 1L", ean)));
    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    assertThat(lines(receiptId).getFirst().getMatchSource()).isEqualTo(ReceiptMatchSource.OFF);
    Product meanwhile = packaged(f, "Mléko mezitím");
    jdbcTemplate.update("INSERT INTO core.product_code (product_id, code, code_type, is_primary) VALUES (?, ?, 'GTIN', true)",
        meanwhile.getId(), "0" + ean);

    reviewService.confirmLines(owner.getPublicUid(), receiptId, List.of(lines(receiptId).getFirst().getId()),
        ObservationSource.WEB);

    assertThat(lines(receiptId).getFirst().getProductId()).isEqualTo(meanwhile.getId());
  }

  @Test
  void secondOffLineWithSameEanIsMatchedEvenWhenItsPriceIsDuplicate() {
    Fixture f = fixture();
    String ean = randomEan13();
    offSnapshot(ean, f.rohlik().getCategory().getSlug(), "500", "G", Map.of("cs", "Těstoviny kolínka"));
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        lineWithCode("TESTOV.KOLINKA", ean), lineWithCode("TESTOV.KOLINKA", ean)));
    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    assertThat(lines(receiptId)).extracting(ReceiptLine::getMatchSource).containsOnly(ReceiptMatchSource.OFF);

    var result = reviewService.confirmLines(owner.getPublicUid(), receiptId,
        lines(receiptId).stream().map(ReceiptLine::getId).toList(), ObservationSource.WEB);

    assertThat(result.confirmed()).isEqualTo(1);
    assertThat(result.skipped()).hasSize(1);
    // Druhá cena téhož druhu týž den je duplicita, párování ale platí — jinak by řádek zůstal
    // navždy SUGGESTED (doplněné zboží zmizelo s rollbackem transakce řádku) a účtenka rozpracovaná.
    List<ReceiptLine> after = lines(receiptId);
    assertThat(after).extracting(ReceiptLine::getStatus).containsOnly(ReceiptLineStatus.MATCHED);
    assertThat(after).extracting(ReceiptLine::getProductId).doesNotContainNull().containsOnly(after.getFirst().getProductId());
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getReviewStatus().name()).isEqualTo("DONE");
  }

  @Test
  void offCandidateOutsideTransactionStoresRefreshedSnapshot() {
    Fixture f = fixture();
    String ean = randomEan13();
    offSnapshot(ean, f.rohlik().getCategory().getSlug(), "500", "G", Map.of("cs", "Prošlý snapshot"));
    jdbcTemplate.update("UPDATE off.product SET fetched_at = now() - interval '400 days' WHERE gtin = ?", "0" + ean);
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(lineWithCode("PROSLY", ean)));
    ReceiptLine line = lines(receiptId).getFirst();
    org.mockito.Mockito.when(offApiClient.fetchFrom("off", ean)).thenReturn(java.util.Optional.empty());
    offProperties.setEnabled(true);
    try {
      // Stejně jako resolver ReceiptLine.offCandidate: mimo transakci volajícího.
      assertThat(matchingService.offCandidate(line)).isEmpty();
    } finally {
      offProperties.setEnabled(false);
    }

    assertThat(jdbcTemplate.queryForObject("SELECT fetch_status FROM off.product WHERE gtin = ?", String.class, "0" + ean))
        .isEqualTo("NOT_FOUND");
  }

  @Test
  void modelHintsAreValidatedAndFillNewProductDefaultsAfterReceiptData() {
    Fixture f = fixture();
    String slug = f.rohlik().getCategory().getSlug();
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        // Model: kategorie i objem — vytištěná gramáž (500 g) má přednost a rozporná jednotka se zahodí.
        hinted("TESTOV. 500G", "Těstoviny 500g", "500", "G", slug, "L"),
        // Jen model: kategorie a jednotka bez čísla.
        hinted("MLEKO POL.", "Mléko pol.", null, null, slug, "L"),
        // Neexistující kategorie a nesmyslná jednotka se zahodí.
        hinted("NECO", "Něco", null, null, "neexistuje-" + UUID.randomUUID(), "KUS"),
        // Hodnota jiného typu než text se zahodí a výsledek účtenky neshodí.
        new WorkerReceiptResult.Line("JINE", null, BigDecimal.ONE, QuantityUnit.PCS, new BigDecimal("9.90"),
            new BigDecimal("9.90"), null, PriceKind.REGULAR, "Jiné", "RULES", null, null, List.of(slug),
            Map.of("unit", "L")),
        // Váhové zboží jednotku od modelu nedostane.
        new WorkerReceiptResult.Line("BANANY", null, new BigDecimal("0.4"), QuantityUnit.KG, new BigDecimal("29.90"),
            new BigDecimal("11.96"), null, PriceKind.REGULAR, "Banány", "RULES", null, null, null, "G")));
    List<ReceiptLine> lines = lines(receiptId);

    var pasta = productDefaultsService.forLine(lines.get(0), f.store().getId(), owner.getId());
    assertThat(pasta.netContentValue()).isEqualByComparingTo("500");
    assertThat(pasta.netContentUom()).isEqualTo(NetContentUom.G);
    assertThat(pasta.netContentSource()).isEqualTo(NewProductDefaultsService.Source.RECEIPT);
    assertThat(pasta.name()).isEqualTo("Těstoviny 500g");

    var milk = productDefaultsService.forLine(lines.get(1), f.store().getId(), owner.getId());
    assertThat(milk.netContentValue()).isNull();
    assertThat(milk.netContentUom()).isEqualTo(NetContentUom.L);
    assertThat(milk.netContentSource()).isEqualTo(NewProductDefaultsService.Source.AI);
    assertThat(milk.category().getSlug()).isEqualTo(slug);
    assertThat(milk.categorySource()).isEqualTo(NewProductDefaultsService.Source.AI);

    var nothing = productDefaultsService.forLine(lines.get(2), f.store().getId(), owner.getId());
    assertThat(nothing.category()).isNull();
    assertThat(nothing.netContentUom()).isNull();

    var other = productDefaultsService.forLine(lines.get(3), f.store().getId(), owner.getId());
    assertThat(other.category()).isNull();
    assertThat(other.netContentUom()).isNull();

    var bananas = productDefaultsService.forLine(lines.get(4), f.store().getId(), owner.getId());
    assertThat(bananas.isVariableWeight()).isTrue();
    assertThat(bananas.netContentUom()).isNull();
    assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM ai.receipt_line_hint WHERE line_id = ?",
        Long.class, lines.get(4).getId())).isZero();
  }

  @Test
  void catalogNeighboursAgreeingOnCategoryWinOverModel() {
    Fixture f = fixture();
    String suffix = UUID.randomUUID().toString().substring(0, 8);
    Category sirup = categoryRepository.saveAndFlush(Category.builder()
        .name("Sirupy " + suffix).slug("sirupy-" + suffix).path("sirupy-" + suffix).build());
    for (String flavour : List.of("malinový", "jahodový", "citronový")) {
      productRepository.saveAndFlush(Product.builder().name("Sirup zbrkl " + flavour + " " + suffix).category(sirup)
          .unitBase(UnitBase.COUNT).netContentBase(BigDecimal.ONE).status(ProductStatus.ACTIVE).build());
    }
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        hinted("SIRUP ZBRKL MALIN", "Sirup zbrkl malinový " + suffix, null, null, f.rohlik().getCategory().getSlug(),
            null)));

    var defaults = productDefaultsService.forLine(lines(receiptId).getFirst(), f.store().getId(), owner.getId());
    assertThat(defaults.category().getId()).isEqualTo(sirup.getId());
    assertThat(defaults.categorySource()).isEqualTo(NewProductDefaultsService.Source.CATALOG);
  }

  @Test
  void workerSeesCategoriesWithFullPath() {
    Fixture f = fixture();
    assertThat(workerController.categories())
        .anySatisfy(c -> {
          assertThat(c.slug()).isEqualTo(f.rohlik().getCategory().getSlug());
          assertThat(c.path()).isEqualTo(f.rohlik().getCategory().getName());
        });
  }

  private static WorkerReceiptResult.Line hinted(String label, String display, String hintValue, String hintUom,
      String categoryHint, String unitHint) {
    return new WorkerReceiptResult.Line(label, null, BigDecimal.ONE, QuantityUnit.PCS, new BigDecimal("29.90"),
        new BigDecimal("29.90"), null, PriceKind.REGULAR, display, "RULES",
        hintValue == null ? null : new BigDecimal(hintValue), hintUom, categoryHint, unitHint);
  }

  private void offSnapshot(String ean, String categorySlug, String quantity, String unit, Map<String, String> names) {
    offProductRepository.saveAndFlush(cz.kvalitacena.db.entity.OffProduct.builder()
        .gtin("0" + ean).fetchStatus(cz.kvalitacena.db.entity.OffFetchStatus.FOUND)
        .names(new java.util.LinkedHashMap<>(names)).nameLocales(new java.util.ArrayList<>(List.of("cs", "sk", "en", "pl", "de")))
        .productQuantity(quantity == null ? null : new BigDecimal(quantity)).productQuantityUnit(unit)
        .mappedCategorySlug(categorySlug).fetchedAt(OffsetDateTime.now()).build());
  }

  private Product chainProduct(Fixture f, String name, BigDecimal value, NetContentUom uom) {
    UnitBase unitBase = uom == NetContentUom.G || uom == NetContentUom.KG ? UnitBase.MASS : UnitBase.VOLUME;
    BigDecimal base = uom == NetContentUom.G || uom == NetContentUom.ML
        ? value.divide(BigDecimal.valueOf(1000), 6, java.math.RoundingMode.HALF_UP) : value;
    return productRepository.saveAndFlush(Product.builder()
        .name(name).category(f.rohlik().getCategory()).unitBase(unitBase).netContentValue(value).netContentUom(uom)
        .netContentBase(base).catalogScope(ProductScope.CHAIN).scopeChain(f.chain()).status(ProductStatus.ACTIVE)
        .build());
  }

  private static WorkerReceiptResult.Line displayLine(String label, String display, String hintValue, String hintUom,
      String code) {
    return new WorkerReceiptResult.Line(label, code, BigDecimal.ONE, QuantityUnit.PCS, new BigDecimal("49.90"),
        new BigDecimal("49.90"), null, PriceKind.REGULAR, display, "RULES",
        hintValue == null ? null : new BigDecimal(hintValue), hintUom);
  }

  /** Náhodný EAN-13 s platnou kontrolní číslicí a českým prefixem 859 (globální, ne omezený oběh). */
  private static String randomEan13() {
    String body = "859" + String.format("%09d", java.util.concurrent.ThreadLocalRandom.current().nextInt(1_000_000_000));
    int sum = 0;
    for (int i = body.length() - 1, weight = 3; i >= 0; i--, weight = 4 - weight) {
      sum += (body.charAt(i) - '0') * weight;
    }
    return body + (10 - sum % 10) % 10;
  }

  private static WorkerReceiptResult.Line lineWithCode(String label, String code) {
    return new WorkerReceiptResult.Line(label, code, BigDecimal.ONE, QuantityUnit.PCS, new BigDecimal("44.90"),
        new BigDecimal("44.90"), null, PriceKind.REGULAR, null, null, null, null);
  }

  // --- Zboží z účtenky: zveřejnění bez spárování (docs/datovy-model.md, „Účtenky")

  @Test
  void publishUnmatchedRecordsPriceOnReceiptItemAndSkipsDeposit() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    String label = "KECUP JEMNY " + f.ico();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        line(label, "1", QuantityUnit.PCS, "39.90", "39.90", null, PriceKind.REGULAR),
        line("ZALOHA LAHEV", "1", QuantityUnit.PCS, "3.00", "3.00", null, PriceKind.REGULAR)));
    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    List<ReceiptLine> lines = lines(receiptId);
    assertThat(lines.get(0).getStatus()).isEqualTo(ReceiptLineStatus.UNMATCHED);

    var result = reviewService.confirmLines(owner.getPublicUid(), receiptId,
        lines.stream().map(ReceiptLine::getId).toList(), ObservationSource.WEB, true);

    assertThat(result.confirmed()).isEqualTo(1);
    assertThat(result.skipped()).singleElement()
        .satisfies(l -> assertThat(l.getSkipReason()).isEqualTo("RECEIPT_LINE_NOT_PRODUCT"));
    // Záloha se nezveřejní nikdy — po zveřejnění je ignorovaná a účtenka hotová, ne rozpracovaná.
    assertThat(lineRepository.findById(lines.get(1).getId()).orElseThrow().getStatus())
        .isEqualTo(ReceiptLineStatus.IGNORED);
    assertThat(receiptRepository.findById(receiptId).orElseThrow().getReviewStatus())
        .isEqualTo(ReceiptReviewStatus.DONE);
    ReceiptLine published = lineRepository.findById(lines.get(0).getId()).orElseThrow();
    assertThat(published.getStatus()).isEqualTo(ReceiptLineStatus.MATCHED);
    assertThat(published.getMatchSource()).isEqualTo(ReceiptMatchSource.RECEIPT_ITEM);
    Product item = productRepository.findById(published.getProductId()).orElseThrow();
    assertThat(item.getCreatedVia()).isEqualTo(ProductCreatedVia.RECEIPT);
    assertThat(item.getStatus()).isEqualTo(ProductStatus.DRAFT);
    assertThat(item.isGeneric()).isTrue();
    assertThat(item.getCatalogScope()).isEqualTo(ProductScope.CHAIN);
    assertThat(item.getName()).isEqualTo(label);
    assertThat(item.getCategory()).isNotNull();
    assertThat(jdbcTemplate.queryForObject(
        "SELECT evidence_kind FROM core.price_observation WHERE product_id = ?", String.class, item.getId()))
        .isEqualTo(EvidenceKind.RECEIPT_OCR.name());
  }

  @Test
  void receiptItemIsPublishedImmediatelyWhenItsThresholdIsZero() {
    // Profil beta (application-beta.yml): app.receipt.item-confirmations = 0, ruční zakládání
    // (app.catalog.draft-confirmations) se tím nemění.
    receiptProperties.setItemConfirmations(0);
    try {
      Fixture f = fixture();
      AppUser owner = persistUser();
      String label = "HORCICE PLNOTUCNA " + f.ico();
      Long receiptId = uploadAndProcess(owner, f, List.of(
          line(label, "1", QuantityUnit.PCS, "24.90", "24.90", null, PriceKind.REGULAR)));
      updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
      List<ReceiptLine> lines = lines(receiptId);

      reviewService.confirmLines(owner.getPublicUid(), receiptId,
          lines.stream().map(ReceiptLine::getId).toList(), ObservationSource.WEB, true);

      Product item = productRepository.findById(
          lineRepository.findById(lines.getFirst().getId()).orElseThrow().getProductId()).orElseThrow();
      assertThat(item.getCreatedVia()).isEqualTo(ProductCreatedVia.RECEIPT);
      assertThat(item.getStatus()).isEqualTo(ProductStatus.ACTIVE);
    } finally {
      receiptProperties.setItemConfirmations(3);
    }
  }

  @Test
  void publishedLineWithUnknownEanBecomesGlobalProductWithThatCode() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    String ean = randomEan13();
    Long receiptId = uploadAndProcess(owner, f, List.of(lineWithCode("NUDLE RYZOVE " + f.ico(), ean)));
    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    ReceiptLine line = lines(receiptId).getFirst();
    assertThat(line.getStatus()).isEqualTo(ReceiptLineStatus.UNMATCHED);

    reviewService.confirmLines(owner.getPublicUid(), receiptId, List.of(line.getId()), ObservationSource.WEB, true);

    // Zboží z účtenky s EAN je globální jako po skenu čárového kódu — ne druhová položka
    // jednoho řetězce, kterou by pozdější sken stejného kódu nenašel.
    ReceiptLine published = lineRepository.findById(line.getId()).orElseThrow();
    assertThat(published.getMatchSource()).isEqualTo(ReceiptMatchSource.RECEIPT_ITEM);
    Product item = productRepository.findById(published.getProductId()).orElseThrow();
    assertThat(item.getCreatedVia()).isEqualTo(ProductCreatedVia.RECEIPT);
    assertThat(item.getStatus()).isEqualTo(ProductStatus.DRAFT);
    assertThat(item.isGeneric()).isFalse();
    assertThat(item.getCatalogScope()).isEqualTo(ProductScope.GLOBAL);
    assertThat(jdbcTemplate.queryForList("SELECT code FROM core.product_code WHERE product_id = ? AND code_type = 'GTIN'",
        String.class, item.getId())).containsExactly(GtinNormalization.toGtin14(ean));

    // Účtenka jiného řetězce se stejným EAN se na totéž zboží spáruje podle kódu sama.
    Fixture other = fixture();
    AppUser buyer = persistUser();
    Long second = uploadAndProcess(buyer, other, List.of(lineWithCode("RICE NOODLES " + other.ico(), ean)));
    ReceiptLine auto = lines(second).getFirst();
    assertThat(auto.getMatchSource()).isEqualTo(ReceiptMatchSource.CODE);
    assertThat(auto.getProductId()).isEqualTo(item.getId());
  }

  @Test
  void lineWithStoreInternalCodeStaysGenericReceiptItem() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    // 27160840 je EAN-8 s prefixem 2 — vnitroobchodní kód, ne globální identifikátor.
    Long receiptId = uploadAndProcess(owner, f, List.of(lineWithCode("SALAM VLASTNI " + f.ico(), "27160840")));
    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    ReceiptLine line = lines(receiptId).getFirst();

    reviewService.confirmLines(owner.getPublicUid(), receiptId, List.of(line.getId()), ObservationSource.WEB, true);

    Product item = productRepository.findById(lineRepository.findById(line.getId()).orElseThrow().getProductId())
        .orElseThrow();
    assertThat(item.isGeneric()).isTrue();
    assertThat(item.getCatalogScope()).isEqualTo(ProductScope.CHAIN);
    assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM core.product_code WHERE product_id = ?",
        Integer.class, item.getId())).isZero();
  }

  @Test
  void receiptItemCollectsConfirmationsFromOtherReceiptsOfTheSameChain() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    String label = "HORCICE PLNOTUCNA " + f.ico();
    Long first = uploadAndProcess(owner, f, List.of(
        line(label, "1", QuantityUnit.PCS, "19.90", "19.90", null, PriceKind.REGULAR)));
    updateHeader(owner.getPublicUid(), first, f.store().getId(), null);
    reviewService.confirmLines(owner.getPublicUid(), first, List.of(lines(first).getFirst().getId()),
        ObservationSource.WEB, true);
    Long itemId = lines(first).getFirst().getProductId();

    // Naučené označení: stejná položka na účtence jiného člověka se spáruje sama na totéž zboží
    // — nevznikne duplicita a jeho cena je potvrzení zboží z účtenky (docs/reputace.md).
    for (int i = 0; i < 3; i++) {
      AppUser other = persistUser();
      Long receiptId = uploadAndProcess(other, f, List.of(
          line(label, "1", QuantityUnit.PCS, "21.90", "21.90", null, PriceKind.REGULAR)));
      ReceiptLine auto = lines(receiptId).getFirst();
      assertThat(auto.getMatchSource()).isEqualTo(ReceiptMatchSource.LABEL);
      assertThat(auto.getProductId()).isEqualTo(itemId);
      updateHeader(other.getPublicUid(), receiptId, f.store().getId(), null);
      reviewService.confirmLines(other.getPublicUid(), receiptId, List.of(auto.getId()), ObservationSource.WEB, true);
    }
    assertThat(productRepository.findById(itemId).orElseThrow().getStatus()).isEqualTo(ProductStatus.ACTIVE);
  }

  @Test
  void withoutPublishUnmatchedUnmatchedLineIsSkippedAsBefore() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(
        line("OCET KVASNY " + f.ico(), "1", QuantityUnit.PCS, "12.90", "12.90", null, PriceKind.REGULAR)));
    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    ReceiptLine line = lines(receiptId).getFirst();

    var result = reviewService.confirmLines(owner.getPublicUid(), receiptId, List.of(line.getId()), ObservationSource.WEB);

    assertThat(result.confirmed()).isZero();
    assertThat(result.skipped()).singleElement()
        .satisfies(l -> assertThat(l.getSkipReason()).isEqualTo("RECEIPT_LINE_NOT_MATCHED"));
    assertThat(lineRepository.findById(line.getId()).orElseThrow().getProductId()).isNull();
  }

  @Test
  void receiptItemsHaveOwnCapAndReuseSameNameInScope() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Category category = f.rohlik().getCategory();
    var first = catalogService.receiptItem("Sýr eidam " + f.ico(), null, category, null, null, false, f.store(), owner, 1);
    assertThat(first.created()).isTrue();
    // Stejný název v rozsahu řetězce = stejné zboží, i když se strop už vyčerpal.
    var again = catalogService.receiptItem("SÝR EIDAM " + f.ico(), null, category, null, null, false, f.store(), owner, 1);
    assertThat(again.created()).isFalse();
    assertThat(again.product().getId()).isEqualTo(first.product().getId());
    assertThatThrownBy(() -> catalogService.receiptItem("Sýr gouda " + f.ico(), null, category, null, null, false,
        f.store(), owner, 1))
        .isInstanceOfSatisfying(cz.kvalitacena.exception.AppException.class,
            e -> assertThat(e.getCode()).isEqualTo(cz.kvalitacena.exception.ErrorCode.RECEIPT_ITEM_LIMIT));
    // Ruční strop nepotvrzených položek zboží z účtenek nepočítá.
    assertThat(productRepository.countByCreatedByUserIdAndGenericAndStatusAndCreatedVia(owner.getId(), true,
        ProductStatus.DRAFT, ProductCreatedVia.USER)).isZero();
  }

  @Test
  void receiptItemNameIsStoredInLanguageOfStoreCountry() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Store slovak = storeRepository.saveAndFlush(Store.builder().name("Predajňa " + UUID.randomUUID())
        .street("Hlavná 1").city("Smolník").country("SK").status(StoreStatus.ACTIVE).build());
    Category category = f.rohlik().getCategory();

    var item = catalogService.receiptItem("Mlieko " + f.ico(), null, category, null, null, false, slovak, owner, 5);
    var czech = catalogService.receiptItem("Mléko " + f.ico(), null, category, null, null, false, f.store(), owner, 5);

    assertThat(item.product().getNameLang()).isEqualTo("sk");
    assertThat(czech.product().getNameLang()).isEqualTo("cs");
  }

  @Test
  void rematchOfOwnOnlyReceiptItemMergesItRightAway() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long itemId = publishedItem(owner, f, "ROHL.TUK.SPEC " + f.ico());
    Long lineId = lineRepository.findAll().stream().filter(l -> itemId.equals(l.getProductId())).findFirst()
        .orElseThrow().getId();

    var result = rematchService.rematch(owner.getPublicUid(), itemId, f.rohlik().getId());

    assertThat(result.merged()).isTrue();
    assertThat(productRepository.findById(itemId).orElseThrow().getStatus()).isEqualTo(ProductStatus.MERGED);
    assertThat(jdbcTemplate.queryForObject("SELECT count(*) FROM core.price_observation WHERE product_id = ?",
        Long.class, f.rohlik().getId())).isEqualTo(1L);
    ReceiptLine line = lineRepository.findById(lineId).orElseThrow();
    assertThat(line.getProductId()).isEqualTo(f.rohlik().getId());
    assertThat(line.getMatchSource()).isEqualTo(ReceiptMatchSource.LABEL);
    // Označení z účtenky jde se sloučením — příští účtenka se spáruje rovnou na rohlík.
    assertThat(jdbcTemplate.queryForObject("SELECT product_id FROM core.product_store_label WHERE chain_id = ? "
        + "AND label = ?", Long.class, f.chain().getId(), "ROHL.TUK.SPEC " + f.ico())).isEqualTo(f.rohlik().getId());
  }

  @Test
  void othersSuggestedLineDoesNotBlockImmediateMergeAndFollowsTarget() {
    Fixture f = fixture();
    AppUser other = persistUser();
    String label = "SYR GOUDA PLATKY " + f.ico();
    // Cizí starší účtenka se stejným řádkem — zatím nespárovaná, obchod bez návrhu.
    Long otherReceipt = uploadAndProcess(other, f, List.of(
        line(label, "1", QuantityUnit.PCS, "45.90", "45.90", null, PriceKind.REGULAR)));
    updateHeader(other.getPublicUid(), otherReceipt, f.store().getId(), null);
    AppUser owner = persistUser();
    Long itemId = publishedItem(owner, f, label);
    // Naučené označení dalo cizímu řádku návrh na zboží z účtenky — cena z něj nevznikla.
    ReceiptLine suggested = lines(otherReceipt).getFirst();
    assertThat(suggested.getStatus()).isEqualTo(ReceiptLineStatus.SUGGESTED);
    assertThat(suggested.getProductId()).isEqualTo(itemId);

    var result = rematchService.rematch(owner.getPublicUid(), itemId, f.rohlik().getId());

    assertThat(result.merged()).isTrue();
    assertThat(lineRepository.findById(suggested.getId()).orElseThrow().getProductId()).isEqualTo(f.rohlik().getId());
  }

  @Test
  void rematchWithOthersPricesMovesOwnDataAndMergesOnlyAfterAgreeingVote() {
    Fixture f = fixture();
    AppUser a = persistUser();
    String label = "MED KVETOVY " + f.ico();
    Long itemId = publishedItem(a, f, label);
    AppUser b = persistUser();
    Long receiptB = uploadAndProcess(b, f, List.of(line(label, "1", QuantityUnit.PCS, "99.90", "99.90", null,
        PriceKind.REGULAR)));
    updateHeader(b.getPublicUid(), receiptB, f.store().getId(), null);
    reviewService.confirmLines(b.getPublicUid(), receiptB, List.of(lines(receiptB).getFirst().getId()),
        ObservationSource.WEB, true);
    AppUser c = persistUser();
    Long receiptC = uploadAndProcess(c, f, List.of(line(label, "1", QuantityUnit.PCS, "98.90", "98.90", null,
        PriceKind.REGULAR)));
    updateHeader(c.getPublicUid(), receiptC, f.store().getId(), null);
    reviewService.confirmLines(c.getPublicUid(), receiptC, List.of(lines(receiptC).getFirst().getId()),
        ObservationSource.WEB, true);

    var voteA = rematchService.rematch(a.getPublicUid(), itemId, f.rohlik().getId());
    assertThat(voteA.merged()).isFalse();
    assertThat(voteA.votes()).isEqualTo(1);
    assertThat(submittersOf(f.rohlik().getId())).containsExactly(a.getId());
    assertThat(submittersOf(itemId)).containsExactlyInAnyOrder(b.getId(), c.getId());

    // Neshoda: B hlasuje pro jiné zboží — přesune jen svoje, nesloučí nic.
    Product chleb = chainProduct(f, "Chléb " + f.ico());
    var voteB = rematchService.rematch(b.getPublicUid(), itemId, chleb.getId());
    assertThat(voteB.merged()).isFalse();
    assertThat(productRepository.findById(itemId).orElseThrow().getStatus()).isNotEqualTo(ProductStatus.MERGED);

    // Shoda: C hlasuje se A pro rohlík — druhý hlas pro stejný cíl sloučí všechno, co zbylo.
    var voteC = rematchService.rematch(c.getPublicUid(), itemId, f.rohlik().getId());
    assertThat(voteC.merged()).isTrue();
    assertThat(voteC.votes()).isEqualTo(2);
    assertThat(productRepository.findById(itemId).orElseThrow().getStatus()).isEqualTo(ProductStatus.MERGED);
    assertThat(submittersOf(f.rohlik().getId())).containsExactlyInAnyOrder(a.getId(), c.getId());
    assertThat(submittersOf(chleb.getId())).containsExactly(b.getId());
  }

  @Test
  void changedVoteTakesAlongOwnDataMovedByThePreviousVote() {
    Fixture f = fixture();
    AppUser a = persistUser();
    String label = "SUSENKY MASLOVE " + f.ico();
    Long itemId = publishedItem(a, f, label);
    Long lineA = lineRepository.findAll().stream().filter(l -> itemId.equals(l.getProductId())).findFirst()
        .orElseThrow().getId();
    AppUser b = persistUser();
    Long receiptB = uploadAndProcess(b, f, List.of(line(label, "1", QuantityUnit.PCS, "31.90", "31.90", null,
        PriceKind.REGULAR)));
    updateHeader(b.getPublicUid(), receiptB, f.store().getId(), null);
    reviewService.confirmLines(b.getPublicUid(), receiptB, List.of(lines(receiptB).getFirst().getId()),
        ObservationSource.WEB, true);
    Product chleb = chainProduct(f, "Chléb " + f.ico());

    rematchService.rematch(a.getPublicUid(), itemId, f.rohlik().getId());
    assertThat(submittersOf(f.rohlik().getId())).containsExactly(a.getId());

    // A si to rozmyslí: jeho cena i řádek účtenky jdou za novým hlasem, u rohlíku nic nezůstane.
    var changed = rematchService.rematch(a.getPublicUid(), itemId, chleb.getId());

    assertThat(changed.merged()).isFalse();
    assertThat(changed.votes()).isEqualTo(1);
    assertThat(submittersOf(f.rohlik().getId())).isEmpty();
    assertThat(submittersOf(chleb.getId())).containsExactly(a.getId());
    assertThat(lineRepository.findById(lineA).orElseThrow().getProductId()).isEqualTo(chleb.getId());
    assertThat(submittersOf(itemId)).containsExactly(b.getId());
    assertThat(jdbcTemplate.queryForObject("SELECT target_product_id FROM core.product_merge_vote "
        + "WHERE source_product_id = ? AND user_id = ?", Long.class, itemId, a.getId())).isEqualTo(chleb.getId());
  }

  @Test
  void rematchOfPackagePriceIntoProductWithNetContentAdoptsTargetNetContent() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long itemId = publishedItem(owner, f, "JOGURT JAHODA " + f.ico());
    Product jogurt = productRepository.saveAndFlush(Product.builder()
        .name("Jogurt jahodový " + f.ico()).category(f.rohlik().getCategory()).unitBase(UnitBase.MASS)
        .netContentValue(new BigDecimal("150")).netContentUom(NetContentUom.G).netContentBase(new BigDecimal("0.150000"))
        .status(ProductStatus.ACTIVE).build());

    assertThat(rematchService.rematch(owner.getPublicUid(), itemId, jogurt.getId()).merged()).isTrue();

    // 29,90 Kč za kelímek je u 150g jogurtu 199,33 Kč/kg — ne 29,90 Kč/kg.
    assertThat(jdbcTemplate.queryForObject("SELECT unit_price FROM core.price_observation WHERE product_id = ?",
        BigDecimal.class, jogurt.getId())).isEqualByComparingTo("199.3333");
  }

  @Test
  void rematchIntoOffProductReadsTargetNetContentFromOff() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long itemId = publishedItem(owner, f, "JOGURT BILY " + f.ico());
    // Zboží z Open Food Facts: gramáž je jen v off.product, v core.product je NULL (ODbL).
    String ean = randomEan13();
    offSnapshot(ean, f.rohlik().getCategory().getSlug(), "150", "G", Map.of("cs", "Jogurt bílý"));
    Product offJogurt = productRepository.saveAndFlush(Product.builder()
        .catalogScope(ProductScope.GLOBAL).status(ProductStatus.ACTIVE).build());
    jdbcTemplate.update("INSERT INTO core.product_code (product_id, code, code_type, is_primary) VALUES (?, ?, 'GTIN', true)",
        offJogurt.getId(), "0" + ean);

    assertThat(rematchService.rematch(owner.getPublicUid(), itemId, offJogurt.getId()).merged()).isTrue();

    assertThat(jdbcTemplate.queryForObject("SELECT unit_price FROM core.price_observation WHERE product_id = ?",
        BigDecimal.class, offJogurt.getId())).isEqualByComparingTo("199.3333");
  }

  @Test
  void knownNetContentFromSubmittersPatchSurvivesRematchAndChangedVote() {
    Fixture f = fixture();
    AppUser a = persistUser();
    String label = "MED KVETOVY " + f.ico();
    Long itemId = publishedItem(a, f, label);
    // A si u zboží z účtenky doplnil gramáž osobním patchem a jeho cena má snapshot 0,5 kg —
    // tak ji zapisuje PriceObservationService pro zboží s patchem autora.
    jdbcTemplate.update("""
        INSERT INTO core.product_user_edit(product_id, user_id, unit_base, net_content_value, net_content_uom,
                                           net_content_base)
        VALUES (?, ?, 'MASS', 500, 'G', 0.5)
        """, itemId, a.getId());
    jdbcTemplate.update("UPDATE core.price_observation SET net_content_base = 0.5 WHERE product_id = ? AND submitter_id = ?",
        itemId, a.getId());
    // Cizí cena za balení bez gramáže drží zboží z účtenky před okamžitým sloučením.
    AppUser b = persistUser();
    Long receiptB = uploadAndProcess(b, f, List.of(line(label, "1", QuantityUnit.PCS, "31.90", "31.90", null,
        PriceKind.REGULAR)));
    updateHeader(b.getPublicUid(), receiptB, f.store().getId(), null);
    reviewService.confirmLines(b.getPublicUid(), receiptB, List.of(lines(receiptB).getFirst().getId()),
        ObservationSource.WEB, true);
    Product med250 = chainProduct(f, "Med 250 g " + f.ico(), new BigDecimal("250"), NetContentUom.G);
    Product med1kg = chainProduct(f, "Med 1 kg " + f.ico(), BigDecimal.ONE, NetContentUom.KG);

    rematchService.rematch(a.getPublicUid(), itemId, med250.getId());
    assertThat(netContentBasesOf(med250.getId())).containsExactly(new BigDecimal("0.500000"));

    // Změna hlasu cenu vrátí a přesune dál — známý snapshot se nepřepíše ani nevynuluje.
    rematchService.rematch(a.getPublicUid(), itemId, med1kg.getId());
    assertThat(netContentBasesOf(med1kg.getId())).containsExactly(new BigDecimal("0.500000"));
    // Cena B (balení neznámé velikosti) zůstala na zboží z účtenky beze změny.
    assertThat(netContentBasesOf(itemId)).containsExactly(new BigDecimal("1.000000"));
  }

  private List<BigDecimal> netContentBasesOf(Long productId) {
    return jdbcTemplate.queryForList("SELECT net_content_base FROM core.price_observation WHERE product_id = ?",
        BigDecimal.class, productId);
  }

  @Test
  void rematchIntoIncomparableUnitIsRejectedBeforeAnythingMoves() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long packageItem = publishedItem(owner, f, "SALAT LEDOVY " + f.ico());
    // Cena za balení neznámé velikosti na váhové zboží převést nejde.
    assertThatThrownBy(() -> rematchService.rematch(owner.getPublicUid(), packageItem, f.banany().getId()))
        .isInstanceOfSatisfying(ValidationException.class, e -> assertThat(e.getCode())
            .isEqualTo(cz.kvalitacena.exception.ErrorCode.RECEIPT_ITEM_REMATCH_UNIT_MISMATCH));
    assertThat(submittersOf(packageItem)).containsExactly(owner.getId());

    // A cena za kg na zboží, které se prodává za kus, taky ne.
    Long receiptId = uploadAndProcess(owner, f, List.of(
        line("SUNKA VAZENA " + f.ico(), "0.250", QuantityUnit.KG, "320.00", "80.00", null, PriceKind.REGULAR)));
    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    reviewService.confirmLines(owner.getPublicUid(), receiptId, List.of(lines(receiptId).getFirst().getId()),
        ObservationSource.WEB, true);
    Long weighedItem = lines(receiptId).getFirst().getProductId();
    assertThatThrownBy(() -> rematchService.rematch(owner.getPublicUid(), weighedItem, f.rohlik().getId()))
        .isInstanceOfSatisfying(ValidationException.class, e -> assertThat(e.getCode())
            .isEqualTo(cz.kvalitacena.exception.ErrorCode.RECEIPT_ITEM_REMATCH_UNIT_MISMATCH));
    // Na váhové zboží stejného řetězce (cena za kg ↔ cena za kg) dopárovat jde.
    assertThat(rematchService.rematch(owner.getPublicUid(), weighedItem, f.banany().getId()).merged()).isTrue();
  }

  @Test
  void cancelledLabelSuggestionIsNotRestoredWhenPublishing() {
    Fixture f = fixture();
    String label = "ROHL.SPEC " + f.ico();
    // Někdo spároval označení s rohlíkem — naučí se a další účtenky ho dostanou jako návrh.
    AppUser teacher = persistUser();
    Long first = uploadAndProcess(teacher, f, List.of(line(label, "1", QuantityUnit.PCS, "3.90", "3.90", null,
        PriceKind.REGULAR)));
    updateHeader(teacher.getPublicUid(), first, f.store().getId(), null);
    reviewService.matchLine(teacher.getPublicUid(), lines(first).getFirst().getId(), f.rohlik().getId(), false);
    reviewService.confirmLines(teacher.getPublicUid(), first, List.of(lines(first).getFirst().getId()),
        ObservationSource.WEB);

    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(line(label, "1", QuantityUnit.PCS, "4.90", "4.90", null,
        PriceKind.REGULAR)));
    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    ReceiptLine suggested = lines(receiptId).getFirst();
    assertThat(suggested.getProductId()).isEqualTo(f.rohlik().getId());

    // Vlastník návrh zruší — zveřejnění ho nesmí potichu vrátit, cena patří na zboží z účtenky.
    reviewService.unmatchLine(owner.getPublicUid(), suggested.getId());
    reviewService.confirmLines(owner.getPublicUid(), receiptId, List.of(suggested.getId()), ObservationSource.WEB, true);

    ReceiptLine published = lineRepository.findById(suggested.getId()).orElseThrow();
    assertThat(published.getStatus()).isEqualTo(ReceiptLineStatus.MATCHED);
    assertThat(published.getMatchSource()).isEqualTo(ReceiptMatchSource.RECEIPT_ITEM);
    assertThat(published.getProductId()).isNotEqualTo(f.rohlik().getId());
    assertThat(submittersOf(f.rohlik().getId())).containsExactly(teacher.getId());
  }

  @Test
  void cancelledSuggestionOfSameNameReceiptItemIsSkippedNotPublishedThere() {
    Fixture f = fixture();
    String label = "PAPRIKA CERV " + f.ico();
    AppUser first = persistUser();
    Long itemId = publishedItem(first, f, label);

    AppUser owner = persistUser();
    Long receiptId = uploadAndProcess(owner, f, List.of(line(label, "1", QuantityUnit.PCS, "24.90", "24.90", null,
        PriceKind.REGULAR)));
    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    ReceiptLine suggested = lines(receiptId).getFirst();
    assertThat(suggested.getProductId()).isEqualTo(itemId);
    reviewService.unmatchLine(owner.getPublicUid(), suggested.getId());

    var result = reviewService.confirmLines(owner.getPublicUid(), receiptId, List.of(suggested.getId()),
        ObservationSource.WEB, true);

    // Stejnojmenné zboží z účtenky je právě to odmítnuté — druhé vzniknout nemůže, takže se
    // řádek přeskočí s vysvětlením, místo aby cena tiše skončila u odmítnutého.
    assertThat(result.skipped()).singleElement()
        .satisfies(l -> assertThat(l.getSkipReason()).isEqualTo("RECEIPT_LINE_MATCH_REJECTED"));
    assertThat(submittersOf(itemId)).containsExactly(first.getId());
  }

  @Test
  void rematchIntoProductOfAnotherChainIsRejected() {
    Fixture f = fixture();
    Fixture other = fixture();
    AppUser owner = persistUser();
    Long itemId = publishedItem(owner, f, "CHLEB KMIN " + f.ico());
    assertThatThrownBy(() -> rematchService.rematch(owner.getPublicUid(), itemId, other.rohlik().getId()))
        .isInstanceOfSatisfying(ValidationException.class,
            e -> assertThat(e.getCode()).isEqualTo(cz.kvalitacena.exception.ErrorCode.RECEIPT_ITEM_REMATCH_INVALID));
    // Ručně založené zboží „dopárovat" nejde — sloučení bez moderátora je jen pro zboží z účtenky.
    assertThatThrownBy(() -> rematchService.rematch(owner.getPublicUid(), f.banany().getId(), f.rohlik().getId()))
        .isInstanceOf(ValidationException.class);
  }

  @Test
  void rematchOfReceiptItemWithEanTakesTheCodeToGlobalTarget() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    String ean = randomEan13();
    Long receiptId = uploadAndProcess(owner, f, List.of(lineWithCode("CAJ ZELENY " + f.ico(), ean)));
    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    reviewService.confirmLines(owner.getPublicUid(), receiptId, List.of(lines(receiptId).getFirst().getId()),
        ObservationSource.WEB, true);
    Long itemId = lines(receiptId).getFirst().getProductId();
    // Globální zboží z účtenky se smí dopárovat jen na globální zboží — prodává se všude, kde
    // ho kdo s tím EAN koupil, ne jen v řetězci rohlíku.
    assertThatThrownBy(() -> rematchService.rematch(owner.getPublicUid(), itemId, f.rohlik().getId()))
        .isInstanceOf(ValidationException.class);
    Product tea = productRepository.saveAndFlush(Product.builder()
        .name("Zelený čaj " + f.ico()).category(f.rohlik().getCategory()).unitBase(UnitBase.COUNT)
        .netContentBase(BigDecimal.ONE).status(ProductStatus.ACTIVE).build());

    assertThat(rematchService.rematch(owner.getPublicUid(), itemId, tea.getId()).merged()).isTrue();

    assertThat(jdbcTemplate.queryForList("SELECT code FROM core.product_code WHERE product_id = ? AND code_type = 'GTIN'",
        String.class, tea.getId())).containsExactly(GtinNormalization.toGtin14(ean));
  }

  @Test
  void workerSumCheckIsStoredOnReceipt() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Long matched = uploadAndProcess(owner, f, List.of(
        line("JOGURT BILY " + f.ico(), "1", QuantityUnit.PCS, "9.90", "9.90", null, PriceKind.REGULAR)),
        Map.of("printedTotal", "9.90", "computedTotal", "9.90", "totalMatches", true));
    Long mismatched = uploadAndProcess(owner, f, List.of(
        line("JOGURT BILY " + f.ico(), "1", QuantityUnit.PCS, "9.90", "9.90", null, PriceKind.REGULAR)),
        Map.of("printedTotal", "19.90", "computedTotal", "9.90", "totalMatches", false));
    Long unknown = uploadAndProcess(owner, f, List.of(
        line("JOGURT BILY " + f.ico(), "1", QuantityUnit.PCS, "9.90", "9.90", null, PriceKind.REGULAR)));

    assertThat(receiptRepository.findById(matched).orElseThrow().getSumStatus()).isEqualTo(ReceiptSumStatus.MATCH);
    Receipt mis = receiptRepository.findById(mismatched).orElseThrow();
    assertThat(mis.getSumStatus()).isEqualTo(ReceiptSumStatus.MISMATCH);
    assertThat(mis.getComputedTotal()).isEqualByComparingTo("9.90");
    assertThat(receiptRepository.findById(unknown).orElseThrow().getSumStatus()).isEqualTo(ReceiptSumStatus.UNKNOWN);
  }

  @Test
  void electronicReceiptIsReadyAtOnceSuggestsEshopAndPublishesWithClientEvidence() {
    AppUser owner = persistUser();
    var input = electronic(UUID.randomUUID(), new BigDecimal("56.19"), List.of(
        electronicLine("Lučina cca 0.1 kg " + UUID.randomUUID(), "1", QuantityUnit.PCS, "29.90", "29.90"),
        electronicLine("Kuře polévková směs " + UUID.randomUUID(), "0.4541", QuantityUnit.KG, "57.89", "26.29")));

    Receipt receipt = electronicService.submit(owner.getPublicUid(), input);

    Long id = receipt.getId();
    assertThat(receipt.getProcessingStatus()).isEqualTo(ReceiptProcessingStatus.PROCESSED);
    assertThat(receipt.getSumStatus()).isEqualTo(ReceiptSumStatus.MATCH);
    assertThat(jobRepository.findByReceiptId(id)).isEmpty();
    // Obchod Rohlík.cz z migrace — e-shop se navrhne i bez adresy, podle IČO.
    Store eshop = storeRepository.findById(receipt.getSuggestedStoreId()).orElseThrow();
    assertThat(eshop.getName()).isEqualTo("Rohlík.cz");
    assertThat(eshop.getCity()).isEqualTo("Online");
    assertThat(receipt.getStoreId()).isNull();

    // Tentýž soubor podruhé je tatáž účtenka, u jiného uživatele jeho vlastní.
    assertThat(electronicService.submit(owner.getPublicUid(), input).getId()).isEqualTo(id);
    AppUser stranger = persistUser();
    assertThatThrownBy(() -> receiptService.get(stranger.getPublicUid(), id)).isInstanceOf(NotFoundException.class);
    assertThat(electronicService.submit(stranger.getPublicUid(), input).getId()).isNotEqualTo(id);

    updateHeader(owner.getPublicUid(), id, eshop.getId(), null);
    var result = reviewService.confirmLines(owner.getPublicUid(), id,
        lines(id).stream().map(ReceiptLine::getId).toList(), ObservationSource.WEB, true);
    assertThat(result.skipped()).isEmpty();
    assertThat(result.confirmed()).isEqualTo(2);
    List<Map<String, Object>> prices = jdbcTemplate.queryForList("""
        SELECT o.price_amount, o.quantity_basis, o.evidence_kind FROM core.price_observation o
        JOIN core.receipt_line l ON l.id = o.receipt_line_id WHERE l.receipt_id = ? ORDER BY l.line_no""", id);
    assertThat(prices).extracting(p -> p.get("evidence_kind")).containsOnly(EvidenceKind.RECEIPT_CLIENT.name());
    assertThat(prices).extracting(p -> p.get("quantity_basis")).containsExactly("PACKAGE", "PER_KG");
    assertThat((BigDecimal) prices.get(1).get("price_amount")).isEqualByComparingTo("57.89");

    // Retence obrázků se e-účtenky netýká — jinak by detail tvrdil, že se obrázky smazaly.
    jdbcTemplate.update("UPDATE core.receipt SET processed_at = now() - interval '400 days', "
        + "created_at = now() - interval '400 days' WHERE id = ?", id);
    retentionService.deleteExpiredImages();
    assertThat(receiptRepository.findById(id).orElseThrow().getImagesDeletedAt()).isNull();
  }

  @Test
  void electronicReceiptSumIsCheckedByServerAndUnknownWithoutTotal() {
    AppUser owner = persistUser();
    var lines = List.of(electronicLine("Lučina", "2", QuantityUnit.PCS, "31.90", "63.80"));
    assertThat(electronicService.submit(owner.getPublicUid(), electronic(UUID.randomUUID(), null, lines))
        .getSumStatus()).isEqualTo(ReceiptSumStatus.UNKNOWN);
    assertThat(electronicService.submit(owner.getPublicUid(), electronic(UUID.randomUUID(), new BigDecimal("99"), lines))
        .getSumStatus()).isEqualTo(ReceiptSumStatus.MISMATCH);
  }

  @Test
  void electronicReceiptRequiresLoginAndLinesAndSharesDailyLimit() {
    var lines = List.of(electronicLine("Lučina", "1", QuantityUnit.PCS, "31.90", "31.90"));
    assertThatThrownBy(() -> electronicService.submit(null, electronic(UUID.randomUUID(), null, lines)))
        .isInstanceOf(cz.kvalitacena.exception.UnauthorizedException.class);
    AppUser owner = persistUser();
    assertThatThrownBy(() -> electronicService.submit(owner.getPublicUid(), electronic(UUID.randomUUID(), null, List.of())))
        .isInstanceOf(ValidationException.class);
    for (int i = 0; i < receiptProperties.getMaxReceiptsPerDay(); i++) {
      electronicService.submit(owner.getPublicUid(), electronic(UUID.randomUUID(), null, lines));
    }
    assertThatThrownBy(() -> electronicService.submit(owner.getPublicUid(), electronic(UUID.randomUUID(), null, lines)))
        .isInstanceOf(cz.kvalitacena.exception.TooManyRequestsException.class);
  }

  @Test
  void electronicReceiptRejectsInvalidCurrency() {
    AppUser owner = persistUser();
    var lines = List.of(electronicLine("Lučina", "1", QuantityUnit.PCS, "1.29", "1.29"));
    for (String currency : List.of("eur", "", "Kč")) {
      var input = new cz.kvalitacena.controller.ElectronicReceiptInput(UUID.randomUUID(), "Obchod", null, null,
          currency, OffsetDateTime.now().minusHours(3), null, null, lines);
      assertThatThrownBy(() -> electronicService.submit(owner.getPublicUid(), input))
          .isInstanceOf(ValidationException.class);
    }
    assertThat(receiptRepository.countByOwnerUserId(owner.getId())).isZero();
  }

  @Test
  void electronicReceiptKeepsFourDecimalsOfWeight() {
    AppUser owner = persistUser();
    Long id = electronicService.submit(owner.getPublicUid(), electronic(UUID.randomUUID(), null, List.of(
        electronicLine("Jamón", "0.0895", QuantityUnit.KG, "1032.29", "92.39")))).getId();
    assertThat(lines(id).getFirst().getQuantity()).isEqualByComparingTo("0.0895");
  }

  @Test
  void concurrentElectronicSubmitsReturnTheSameReceipt() throws Exception {
    AppUser owner = persistUser();
    var input = electronic(UUID.randomUUID(), null, List.of(
        electronicLine("Lučina", "1", QuantityUnit.PCS, "31.90", "31.90")));
    var tx = new org.springframework.transaction.support.TransactionTemplate(transactionManager);
    try (var pool = java.util.concurrent.Executors.newSingleThreadExecutor()) {
      var second = new java.util.concurrent.atomic.AtomicReference<java.util.concurrent.Future<Long>>();
      // První transakce zůstane otevřená, dokud druhé odeslání prokazatelně nečeká.
      Long first = tx.execute(status -> {
        Long id = electronicService.submit(owner.getPublicUid(), input).getId();
        second.set(pool.submit(() -> electronicService.submit(owner.getPublicUid(), input).getId()));
        assertThatThrownBy(() -> second.get().get(1, java.util.concurrent.TimeUnit.SECONDS))
            .isInstanceOf(java.util.concurrent.TimeoutException.class);
        return id;
      });
      assertThat(second.get().get(20, java.util.concurrent.TimeUnit.SECONDS)).isEqualTo(first);
    }
    assertThat(receiptRepository.countByOwnerUserId(owner.getId())).isEqualTo(1);
  }

  @Test
  void dailyLimitHoldsForConcurrentPdfAndPhoto() throws Exception {
    AppUser owner = persistUser();
    var lines = List.of(electronicLine("Lučina", "1", QuantityUnit.PCS, "31.90", "31.90"));
    int limit = receiptProperties.getMaxReceiptsPerDay();
    for (int i = 0; i < limit - 1; i++) {
      electronicService.submit(owner.getPublicUid(), electronic(UUID.randomUUID(), null, lines));
    }
    var tx = new org.springframework.transaction.support.TransactionTemplate(transactionManager);
    try (var pool = java.util.concurrent.Executors.newFixedThreadPool(2)) {
      var others = new java.util.ArrayList<java.util.concurrent.Future<?>>();
      // Poslední volné místo zabere otevřená transakce, ostatní na ni musí počkat.
      tx.executeWithoutResult(status -> {
        electronicService.submit(owner.getPublicUid(), electronic(UUID.randomUUID(), null, lines));
        others.add(pool.submit(() -> electronicService.submit(owner.getPublicUid(),
            electronic(UUID.randomUUID(), null, lines))));
        others.add(pool.submit(() -> receiptService.upload(owner.getPublicUid(), List.of(jpeg()), 1, false, null, null)));
        others.forEach(other -> assertThatThrownBy(() -> other.get(1, java.util.concurrent.TimeUnit.SECONDS))
            .isInstanceOf(java.util.concurrent.TimeoutException.class));
      });
      others.forEach(other -> assertThatThrownBy(() -> other.get(20, java.util.concurrent.TimeUnit.SECONDS))
          .hasCauseInstanceOf(cz.kvalitacena.exception.TooManyRequestsException.class));
    }
    assertThat(receiptRepository.countByOwnerUserId(owner.getId())).isEqualTo(limit);
  }

  @Test
  void electronicReceiptWithSuggestionIsNotUnseen() {
    Fixture f = fixture();
    AppUser owner = persistUser();
    Product coded = packaged(f, "Známé " + UUID.randomUUID());
    String label = "Známé zboží " + UUID.randomUUID();
    Store eshop = storeRepository.findAll().stream().filter(s -> "03024130".equals(s.getIco())).findFirst().orElseThrow();
    jdbcTemplate.update("INSERT INTO core.product_store_label (product_id, chain_id, label, status, source) "
        + "VALUES (?, ?, ?, 'ACTIVE', 'OPERATOR')", coded.getId(), eshop.getChain().getId(), label);

    Long id = electronicService.submit(owner.getPublicUid(), electronic(UUID.randomUUID(), null, List.of(
        electronicLine(label, "1", QuantityUnit.PCS, "31.90", "31.90")))).getId();

    assertThat(lines(id).getFirst().getStatus()).isEqualTo(ReceiptLineStatus.SUGGESTED);
    assertThat(receiptRepository.countUnseen(owner.getId())).isZero();
  }

  private static cz.kvalitacena.controller.ElectronicReceiptInput electronic(UUID key, BigDecimal total,
      List<cz.kvalitacena.controller.ElectronicReceiptInput.Line> lines) {
    return new cz.kvalitacena.controller.ElectronicReceiptInput(key, "VELKÁ PECKA s.r.o.", "03024130", "CZ", "CZK",
        OffsetDateTime.now().minusHours(3), total, BigDecimal.ZERO, lines);
  }

  private static cz.kvalitacena.controller.ElectronicReceiptInput.Line electronicLine(String label, String quantity,
      QuantityUnit unit, String unitPrice, String total) {
    return new cz.kvalitacena.controller.ElectronicReceiptInput.Line(label, null, new BigDecimal(quantity), unit,
        new BigDecimal(unitPrice), new BigDecimal(total), null, null);
  }

  /** Zveřejní jeden nespárovaný řádek jako zboží z účtenky a vrátí jeho id. */
  private Long publishedItem(AppUser owner, Fixture f, String label) {
    Long receiptId = uploadAndProcess(owner, f, List.of(
        line(label, "1", QuantityUnit.PCS, "29.90", "29.90", null, PriceKind.REGULAR)));
    updateHeader(owner.getPublicUid(), receiptId, f.store().getId(), null);
    var result = reviewService.confirmLines(owner.getPublicUid(), receiptId, List.of(lines(receiptId).getFirst().getId()),
        ObservationSource.WEB, true);
    assertThat(result.confirmed()).isEqualTo(1);
    return lines(receiptId).getFirst().getProductId();
  }

  private List<Long> submittersOf(Long productId) {
    return jdbcTemplate.queryForList("SELECT submitter_id FROM core.price_observation WHERE product_id = ?",
        Long.class, productId);
  }

  private Long uploadAndProcess(AppUser owner, Fixture f, List<WorkerReceiptResult.Line> lines, Object extraction) {
    Receipt receipt = receiptService.upload(owner.getPublicUid(), List.of(jpeg(), jpeg()), 1, false, OffsetDateTime.now(),
        null);
    workerService.lease(10);
    workerService.submitResult(receipt.getId(), new WorkerReceiptResult(ReceiptProcessingStatus.PROCESSED,
        "test-model", "raw", extraction, f.store().getName(), "Hlavní 1, Praha", "CZ" + f.ico(),
        OffsetDateTime.now().minusHours(2), new BigDecimal("46.52"), "CZK", lines));
    return receipt.getId();
  }

  private Long uploadAndProcess(AppUser owner, Fixture f, List<WorkerReceiptResult.Line> lines) {
    Receipt receipt = receiptService.upload(owner.getPublicUid(), List.of(jpeg(), jpeg()), 1, false, OffsetDateTime.now(),
        null);
    List<WorkerReceiptJob> leased = workerService.lease(10);
    assertThat(leased).anySatisfy(j -> {
      assertThat(j.receiptId()).isEqualTo(receipt.getId());
      assertThat(j.imagePaths()).hasSize(2);
    });
    workerService.submitResult(receipt.getId(), new WorkerReceiptResult(ReceiptProcessingStatus.PROCESSED,
        "test-model", "raw", Map.of("k", "v"), f.store().getName(), "Hlavní 1, Praha", "CZ" + f.ico(),
        OffsetDateTime.now().minusHours(2), new BigDecimal("46.52"), "CZK", lines));
    return receipt.getId();
  }

  private Long uploadPrinted(AppUser owner, Fixture f, String country, String currency) {
    Receipt receipt = receiptService.upload(owner.getPublicUid(), List.of(jpeg()), 1, false, OffsetDateTime.now(), null);
    workerService.lease(10);
    workerService.submitResult(receipt.getId(), printed(f, country, currency));
    return receipt.getId();
  }

  /** Výsledek se zemí a měnou doloženou tiskem, jinak s hlavičkou českého obchodu z {@code f}. */
  private static WorkerReceiptResult printed(Fixture f, String country, String currency) {
    return new WorkerReceiptResult(ReceiptProcessingStatus.PROCESSED, "test-model", "raw", null, f.store().getName(),
        "Hlavní 1, Praha", f.ico(), OffsetDateTime.now().minusHours(2), new BigDecimal("0.15"), currency,
        List.of(line("ROHLIK", "1", QuantityUnit.PCS, "0.15", "0.15", null, PriceKind.REGULAR)), country, true, null);
  }

  /**
   * Potvrzení hlavičky včetně přepočtu návrhu obchodu, který běží na pozadí
   * (ReceiptStoreResuggester) — test pak čte stav až po něm, stejně jako kdyby běžel synchronně.
   */
  private Receipt updateHeader(UUID ownerPublicUid, Long receiptId, Long storeId, OffsetDateTime purchasedAt) {
    Receipt receipt = reviewService.updateHeader(ownerPublicUid, receiptId, storeId, purchasedAt);
    awaitResuggest();
    return receipt;
  }

  /** Executor má jedno vlákno a frontu FIFO — prázdná úloha doběhne až po všech dřívějších. */
  private void awaitResuggest() {
    try {
      receiptTaskExecutor.submit(() -> { }).get(30, java.util.concurrent.TimeUnit.SECONDS);
    } catch (Exception e) {
      throw new IllegalStateException("Přepočet návrhu obchodu nedoběhl", e);
    }
  }

  /** Rozpoznaná účtenka s vlastní hlavičkou — obchod z ní v katalogu být nemusí. */
  private Long uploadWithHeader(AppUser owner, String storeName, String storeAddress, String storeIco,
      List<WorkerReceiptResult.Line> lines) {
    Receipt receipt = receiptService.upload(owner.getPublicUid(), List.of(jpeg(), jpeg()), 1, false, OffsetDateTime.now(),
        null);
    workerService.lease(10);
    workerService.submitResult(receipt.getId(), new WorkerReceiptResult(ReceiptProcessingStatus.PROCESSED,
        "test-model", "raw", null, storeName, storeAddress, storeIco, OffsetDateTime.now().minusHours(2),
        new BigDecimal("46.52"), "CZK", lines));
    return receipt.getId();
  }

  private static WorkerReceiptResult.Line line(String label, String qty, QuantityUnit unit, String unitPrice,
      String total, String discount, PriceKind kind) {
    return new WorkerReceiptResult.Line(label, null, new BigDecimal(qty), unit, new BigDecimal(unitPrice),
        new BigDecimal(total), discount == null ? null : new BigDecimal(discount), kind, null, null, null, null);
  }

  /** Bezkódové zboží řetězce s cenou za balení (bez gramáže) — cíl kompatibilní se zbožím z účtenky. */
  private Product chainProduct(Fixture f, String name) {
    return productRepository.saveAndFlush(Product.builder()
        .name(name).category(f.rohlik().getCategory()).unitBase(UnitBase.COUNT).netContentBase(BigDecimal.ONE)
        .generic(true).catalogScope(ProductScope.CHAIN).scopeChain(f.chain()).status(ProductStatus.ACTIVE).build());
  }

  private List<ReceiptLine> lines(Long receiptId) {
    return lineRepository.findByReceiptIdOrderByLineNoAsc(receiptId);
  }

  /** Nové rozpoznání: requeue → lease → výsledek s novými řádky (syrová hlavička bez patičky). */
  private void reprocess(Long receiptId, Fixture f, List<WorkerReceiptResult.Line> lines) {
    assertThat(workerService.requeue(List.of(receiptId), null).requeued()).containsExactly(receiptId);
    assertThat(workerService.lease(10)).anySatisfy(j -> assertThat(j.receiptId()).isEqualTo(receiptId));
    workerService.submitResult(receiptId, new WorkerReceiptResult(ReceiptProcessingStatus.PROCESSED,
        "test-model-2", "raw2", null, f.store().getName(), null, null, null, null, "CZK", lines));
  }

  private OffsetDateTime lineUpdatedAt(Long lineId) {
    return jdbcTemplate.queryForObject("SELECT updated_at FROM core.receipt_line WHERE id = ?",
        OffsetDateTime.class, lineId);
  }

  record Fixture(RetailChain chain, Store store, String ico, Product rohlik, Product banany) {
  }

  private Fixture fixture() {
    String suffix = UUID.randomUUID().toString().substring(0, 8);
    RetailChain chain = chainRepository.saveAndFlush(RetailChain.builder()
        .name("Řetězec " + suffix).slug("retezec-" + suffix)
        .chainType(cz.kvalitacena.db.entity.ChainType.CHAIN).country("CZ").build());
    String ico = String.valueOf(10_000_000 + Math.abs(suffix.hashCode() % 89_999_999));
    // Celé UUID: s krátkou příponou by si názvy obchodů z různých testů byly dost podobné na to,
    // aby se návrh obchodu náhodně počítal i z cizích poboček.
    Store store = storeRepository.saveAndFlush(Store.builder()
        .name("Prodejna " + UUID.randomUUID()).street("Hlavní 1").city("Praha").country("CZ").chain(chain).ico(ico)
        .status(StoreStatus.ACTIVE).build());
    Category category = categoryRepository.saveAndFlush(Category.builder()
        .name("Účtenky " + suffix).slug("uctenky-" + suffix).path("uctenky-" + suffix).build());
    Product rohlik = productRepository.saveAndFlush(Product.builder()
        .name("Rohlík tukový " + suffix).category(category).unitBase(UnitBase.COUNT).netContentBase(BigDecimal.ONE)
        .generic(true).catalogScope(ProductScope.CHAIN).scopeChain(chain).status(ProductStatus.ACTIVE).build());
    Product banany = productRepository.saveAndFlush(Product.builder()
        .name("Banány " + suffix).category(category).unitBase(UnitBase.MASS).netContentBase(BigDecimal.ONE)
        .variableWeight(true).generic(true).catalogScope(ProductScope.CHAIN).scopeChain(chain)
        .status(ProductStatus.ACTIVE).build());
    return new Fixture(chain, store, ico, rohlik, banany);
  }

  private AppUser persistUser() {
    String unique = UUID.randomUUID().toString();
    return appUserRepository.saveAndFlush(AppUser.builder()
        .publicUid(UUID.randomUUID())
        .emailHash(unique.getBytes())
        .emailEnc(unique.getBytes())
        .publicHandle(unique.substring(0, 30))
        .handleAdjective("blue")
        .handleNoun("stork")
        .handleNumber((short) 1)
        .status(AppUserStatus.ACTIVE)
        .build());
  }

  private static byte[] jpeg() {
    BufferedImage image = new BufferedImage(120, 400, BufferedImage.TYPE_INT_RGB);
    for (int y = 0; y < 400; y += 20) {
      for (int x = 0; x < 120; x++) {
        image.setRGB(x, y, 0xFFFFFF);
      }
    }
    try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
      ImageIO.write(image, "jpg", out);
      return out.toByteArray();
    } catch (IOException e) {
      throw new IllegalStateException(e);
    }
  }
}
