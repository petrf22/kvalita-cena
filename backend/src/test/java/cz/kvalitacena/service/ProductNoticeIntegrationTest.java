package cz.kvalitacena.service;

import cz.kvalitacena.controller.NoticeGraphQlController;
import cz.kvalitacena.db.entity.AppUser;
import cz.kvalitacena.db.entity.AppUserStatus;
import cz.kvalitacena.db.entity.Category;
import cz.kvalitacena.db.entity.ChainType;
import cz.kvalitacena.db.entity.NoticeKind;
import cz.kvalitacena.db.entity.NoticeLinkStatus;
import cz.kvalitacena.db.entity.NoticeSentiment;
import cz.kvalitacena.db.entity.NoticeSeverity;
import cz.kvalitacena.db.entity.NoticeStatus;
import cz.kvalitacena.db.entity.Product;
import cz.kvalitacena.db.entity.ProductScope;
import cz.kvalitacena.db.entity.ProductStatus;
import cz.kvalitacena.db.entity.ReceiptLine;
import cz.kvalitacena.db.entity.RetailChain;
import cz.kvalitacena.db.entity.Store;
import cz.kvalitacena.db.entity.StoreStatus;
import cz.kvalitacena.db.entity.UnitBase;
import cz.kvalitacena.db.repo.AppUserRepository;
import cz.kvalitacena.db.repo.CategoryRepository;
import cz.kvalitacena.db.repo.ProductRepository;
import cz.kvalitacena.db.repo.ReceiptLineRepository;
import cz.kvalitacena.db.repo.RetailChainRepository;
import cz.kvalitacena.db.repo.StoreRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.ValidationException;
import cz.kvalitacena.service.NoticeAgentService.DraftLink;
import cz.kvalitacena.service.NoticeAgentService.DraftRequest;
import cz.kvalitacena.service.NoticeAgentService.SeenRequest;
import cz.kvalitacena.service.NoticeAgentService.SourceItem;
import cz.kvalitacena.service.ProductNoticeService.LinkInput;
import cz.kvalitacena.service.ProductNoticeService.TranslationInput;
import cz.kvalitacena.service.ProductNoticeService.NoticeInput;
import cz.kvalitacena.service.ProductNoticeService.NoticeView;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.server.ResponseStatusException;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Upozornění ke zboží (docs/upozorneni.md) — reálný PostgreSQL kvůli CHECK omezením a platnosti. */
@Testcontainers
@SpringBootTest
class ProductNoticeIntegrationTest {

  @Container
  static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:17");

  @DynamicPropertySource
  static void registerProperties(DynamicPropertyRegistry registry) {
    registry.add("spring.datasource.url", postgres::getJdbcUrl);
    registry.add("spring.datasource.username", postgres::getUsername);
    registry.add("spring.datasource.password", postgres::getPassword);
    registry.add("spring.docker.compose.enabled", () -> false);
  }

  @Autowired
  private org.springframework.transaction.PlatformTransactionManager transactionManager;

  @Autowired
  private ProductNoticeService noticeService;
  @Autowired
  private NoticeAgentService agentService;
  @Autowired
  private NoticeGraphQlController noticeController;
  @Autowired
  private ProductRepository productRepository;
  @Autowired
  private CategoryRepository categoryRepository;
  @Autowired
  private StoreRepository storeRepository;
  @Autowired
  private RetailChainRepository chainRepository;
  @Autowired
  private ReceiptLineRepository receiptLineRepository;
  @Autowired
  private AppUserRepository appUserRepository;
  @Autowired
  private JdbcTemplate jdbcTemplate;

  @Test
  void draftIsNotPublicUntilPublishedAndSuggestedLinksStayOnlyForModerator() {
    Product confirmed = persistProduct("Kakao " + UUID.randomUUID());
    Product suggested = persistProduct("Kakao jiné " + UUID.randomUUID());
    NoticeView draft = noticeService.save(input(null, NoticeKind.RECALL, NoticeSeverity.HIGH, List.of(
        new LinkInput(confirmed.getId(), null, "šarže L123", true),
        new LinkInput(suggested.getId(), null, null, false))));

    assertThat(draft.status()).isEqualTo(NoticeStatus.DRAFT);
    assertThat(draft.sentiment()).isEqualTo(NoticeSentiment.NEGATIVE);
    assertThat(noticeService.activeForProducts(List.of(confirmed.getId()))).isEmpty();

    noticeService.publish(draft.id(), null);

    assertThat(noticeService.activeForProducts(List.of(confirmed.getId(), suggested.getId())))
        .containsOnlyKeys(confirmed.getId());
    // Navržená vazba po zveřejnění zůstává ve frontě moderátora, veřejně se nečte.
    NoticeView published = noticeService.moderationDetail(draft.id());
    assertThat(published.links()).extracting(ProductNoticeService.LinkView::status)
        .containsExactly(NoticeLinkStatus.CONFIRMED, NoticeLinkStatus.SUGGESTED);
    assertThat(noticeService.publicDetail(draft.id()).links()).extracting(ProductNoticeService.LinkView::status)
        .containsExactly(NoticeLinkStatus.CONFIRMED);
    assertThat(published.links().getFirst().lotText()).isEqualTo("šarže L123");
    assertThat(ProductNoticeService.badgeOf(noticeService.activeForProducts(List.of(confirmed.getId()))
        .get(confirmed.getId()))).isEqualTo(new ProductNoticeService.NoticeBadge(NoticeSentiment.NEGATIVE,
        NoticeSeverity.HIGH));
  }

  @Test
  void publishRequiresConfirmedLinkAndSource() {
    Product product = persistProduct("Bez potvrzení " + UUID.randomUUID());
    NoticeView draft = noticeService.save(input(null, NoticeKind.TEST_POSITIVE, NoticeSeverity.INFO,
        List.of(new LinkInput(product.getId(), null, null, false))));

    assertThatThrownBy(() -> noticeService.publish(draft.id(), null))
        .isInstanceOf(ValidationException.class)
        .extracting("code").isEqualTo(ErrorCode.NOTICE_LINK_REQUIRED);

    NoticeInput noSource = new NoticeInput(draft.id(), NoticeKind.TEST_POSITIVE, NoticeSeverity.INFO, "Vítěz",
        "Vyhrál test.", null, null, null, null, null, null,
        List.of(new LinkInput(product.getId(), null, null, true)));
    noticeService.save(noSource);
    assertThatThrownBy(() -> noticeService.publish(draft.id(), null))
        .isInstanceOf(ValidationException.class)
        .extracting("code").isEqualTo(ErrorCode.NOTICE_SOURCE_REQUIRED);
  }

  @Test
  void highSeverityOnlyForRecall() {
    Product product = persistProduct("Ocenění " + UUID.randomUUID());
    assertThatThrownBy(() -> noticeService.save(input(null, NoticeKind.AWARD, NoticeSeverity.HIGH,
        List.of(new LinkInput(product.getId(), null, null, true)))))
        .isInstanceOf(ValidationException.class)
        .extracting("code").isEqualTo(ErrorCode.NOTICE_SEVERITY_INVALID);
  }

  @Test
  void editingPublishedNoticeCannotExpireIt() {
    Product product = persistProduct("Úprava zveřejněného " + UUID.randomUUID());
    LocalDate today = LocalDate.now(ProductNoticeService.ZONE);
    List<LinkInput> links = List.of(new LinkInput(product.getId(), null, null, true));
    LocalDate from = today.minusDays(30);
    NoticeView draft = noticeService.save(new NoticeInput(null, NoticeKind.RECALL, NoticeSeverity.HIGH,
        "Stažení", "Text.", "https://example.org/test", "Test", null, from, null, null, links));
    noticeService.publish(draft.id(), null);

    // Konec platnosti včera by upozornění tiše schoval, i když moderace ukazuje PUBLISHED.
    assertThatThrownBy(() -> noticeService.save(new NoticeInput(draft.id(), NoticeKind.RECALL,
        NoticeSeverity.HIGH, "Stažení", "Opravený text.", "https://example.org/test", "Test", null, from,
        today.minusDays(1), null, links)))
        .isInstanceOf(ValidationException.class)
        .extracting("code").isEqualTo(ErrorCode.NOTICE_VALIDITY_EXPIRED);
    assertThat(noticeService.activeForProducts(List.of(product.getId())).get(product.getId())).hasSize(1);

    // Ani začátek platnosti v budoucnu — upozornění by do toho dne zmizelo.
    assertThatThrownBy(() -> noticeService.save(new NoticeInput(draft.id(), NoticeKind.RECALL,
        NoticeSeverity.HIGH, "Stažení", "Opravený text.", "https://example.org/test", "Test", null,
        today.plusDays(10), null, null, links)))
        .isInstanceOf(ValidationException.class)
        .extracting("code").isEqualTo(ErrorCode.NOTICE_VALIDITY_NOT_STARTED);

    // Už propadlé upozornění jde dál opravit, pokud se konec platnosti nemění.
    jdbcTemplate.update("UPDATE core.product_notice SET valid_until = ? WHERE id = ?", today.minusDays(1),
        draft.id());
    noticeService.save(new NoticeInput(draft.id(), NoticeKind.RECALL, NoticeSeverity.HIGH, "Stažení",
        "Opravený text.", "https://example.org/test", "Test", null, from, today.minusDays(1), null, links));
  }

  @Test
  void expiredAndWithdrawnNoticesAreNotPublic() {
    Product product = persistProduct("Prošlé " + UUID.randomUUID());
    LocalDate today = LocalDate.now(ProductNoticeService.ZONE);
    NoticeView expired = noticeService.save(new NoticeInput(null, NoticeKind.TEST_NEGATIVE, NoticeSeverity.INFO,
        "Propadlo", "Propadlo v testu.", "https://example.org/test", "Test", null, today.minusDays(30),
        today.minusDays(1), null, List.of(new LinkInput(product.getId(), null, null, true))));
    // Prošlé zveřejnit nejde — nikde by se neukázalo, a moderátor by přitom viděl úspěch.
    assertThatThrownBy(() -> noticeService.publish(expired.id(), null))
        .isInstanceOf(ValidationException.class)
        .extracting("code").isEqualTo(ErrorCode.NOTICE_VALIDITY_EXPIRED);
    // Platnost, která propadne až po zveřejnění.
    jdbcTemplate.update("UPDATE core.product_notice SET valid_until = ? WHERE id = ?", today, expired.id());
    noticeService.publish(expired.id(), null);
    jdbcTemplate.update("UPDATE core.product_notice SET valid_until = ? WHERE id = ?", today.minusDays(1),
        expired.id());
    NoticeView withdrawn = noticeService.save(input(null, NoticeKind.RECALL, NoticeSeverity.HIGH,
        List.of(new LinkInput(product.getId(), null, null, true))));
    noticeService.publish(withdrawn.id(), null);
    assertThat(noticeService.activeForProducts(List.of(product.getId())).get(product.getId())).hasSize(1);

    assertThatThrownBy(() -> noticeService.withdraw(withdrawn.id(), " "))
        .isInstanceOf(ValidationException.class)
        .extracting("code").isEqualTo(ErrorCode.NOTICE_WITHDRAW_REASON_REQUIRED);
    noticeService.withdraw(withdrawn.id(), "Chybná vazba");

    assertThat(noticeService.activeForProducts(List.of(product.getId()))).isEmpty();
  }

  @Test
  void agentCreatesDraftWithSuggestedLinksAndDropsUnknownProducts() {
    Product product = persistProduct("Agent " + UUID.randomUUID());
    String url = "https://example.org/stazeni-" + UUID.randomUUID();
    SourceItem item = new SourceItem("TEST", url, "hash1", "Stažení");

    assertThat(agentService.seen(new SeenRequest(List.of(item))).fresh()).hasSize(1);

    NoticeAgentService.DraftResponse response = agentService.createDraft(new DraftRequest(NoticeKind.AWARD,
        NoticeSeverity.HIGH, "Ocenění", "Text", url, "Zdroj", null, null, "ověřit gramáž", List.of(item),
        List.of(new DraftLink(product.getId(), null, null, 0.9, "shoda názvu"),
            new DraftLink(Long.MAX_VALUE, null, null, 0.99, "neexistuje"))));

    assertThat(response.links()).isEqualTo(1);
    assertThat(response.droppedLinks()).isEqualTo(1);
    NoticeView draft = noticeService.moderationDetail(response.id());
    assertThat(draft.status()).isEqualTo(NoticeStatus.DRAFT);
    // Vysoká závažnost u ocenění se agentovi tiše sníží, místo aby návrh propadl.
    assertThat(draft.severity()).isEqualTo(NoticeSeverity.INFO);
    assertThat(draft.validUntil()).isNotNull();
    assertThat(draft.links()).singleElement().satisfies(l -> {
      assertThat(l.status()).isEqualTo(NoticeLinkStatus.SUGGESTED);
      assertThat(l.confidence()).isEqualByComparingTo("0.90");
    });
    assertThat(jdbcTemplate.queryForObject("SELECT notice_id FROM ai.notice_source_item WHERE url = ?",
        Long.class, url)).isEqualTo(response.id());
    assertThat(agentService.recent(7)).anySatisfy(r -> assertThat(r.id()).isEqualTo(response.id()));
    // Návrh položku uzavřel.
    assertThat(agentService.seen(new SeenRequest(List.of(item))).fresh()).isEmpty();
  }

  @Test
  void seenItemReturnsUntilProcessedOrFailedTooOften() {
    SourceItem processed = new SourceItem("TEST", "https://example.org/a-" + UUID.randomUUID(), "h", "A");
    SourceItem failing = new SourceItem("TEST", "https://example.org/b-" + UUID.randomUUID(), "h", "B");
    List<SourceItem> both = List.of(processed, failing);

    assertThat(agentService.seen(new SeenRequest(both)).fresh()).hasSize(2);
    // Agent položku nezpracoval (výpadek, denní strop návrhů) — příští běh ji dostane znovu.
    assertThat(agentService.seen(new SeenRequest(both)).fresh()).hasSize(2);

    agentService.processed(new NoticeAgentService.ItemsRequest(List.of(processed)));
    assertThat(agentService.seen(new SeenRequest(both)).fresh()).containsExactly(failing);

    for (int i = 0; i < 3; i++) {
      agentService.failed(new NoticeAgentService.ItemsRequest(List.of(failing)));
    }
    assertThat(agentService.seen(new SeenRequest(both)).fresh()).isEmpty();
  }

  /** Prvotní načtení historie nesmí strop dávky zaplnit dřív, než přijdou na řadu čerstvé položky. */
  @Test
  void pendingReturnsFreshItemsBeforeBackfill() {
    SourceItem old = new SourceItem("TEST", "https://example.org/b-" + UUID.randomUUID(), "h", "Historie", null,
        null, null, null, null, true);
    agentService.seen(new SeenRequest(List.of(old)));
    SourceItem fresh = new SourceItem("TEST", "https://example.org/f-" + UUID.randomUUID(), "h", "Nové stažení");
    agentService.seen(new SeenRequest(List.of(fresh)));

    List<String> urls = agentService.pending(500).items().stream().map(SourceItem::url).toList();
    assertThat(urls.indexOf(fresh.url())).isNotNegative().isLessThan(urls.indexOf(old.url()));
  }

  @Test
  void pendingReturnsOpenItemsWithTextEvenWhenNoLongerInFeed() {
    OffsetDateTime published = OffsetDateTime.parse("2026-12-01T08:00:00Z");
    SourceItem open = new SourceItem("TEST", "https://example.org/p-" + UUID.randomUUID(), "h", "Stažení",
        "Text z RSS", published);
    SourceItem closed = new SourceItem("TEST", "https://example.org/q-" + UUID.randomUUID(), "h", "Jiné");
    agentService.seen(new SeenRequest(List.of(open, closed)));
    agentService.processed(new NoticeAgentService.ItemsRequest(List.of(closed)));

    // Další běh: položky už ve feedu nejsou, seen je nedostane — pending ano, i s textem.
    var pending = agentService.pending(500).items();
    assertThat(pending).anySatisfy(item -> {
      assertThat(item.url()).isEqualTo(open.url());
      assertThat(item.text()).isEqualTo("Text z RSS");
      assertThat(item.publishedAt()).isEqualTo(published);
    });
    assertThat(pending).noneMatch(item -> item.url().equals(closed.url()));

    jdbcTemplate.update("UPDATE ai.notice_source_item SET fetched_at = CURRENT_TIMESTAMP - INTERVAL '31 days' "
        + "WHERE url = ?", open.url());
    assertThat(agentService.pending(500).items()).noneMatch(item -> item.url().equals(open.url()));
  }

  @Test
  void duplicateDraftLinksKeepAllLots() {
    Product lots = persistProduct("Šarže " + UUID.randomUUID());
    Product whole = persistProduct("Celé " + UUID.randomUUID());
    Product many = persistProduct("Mnoho šarží " + UUID.randomUUID());
    String longLot = "L".repeat(ProductNoticeService.MAX_LOT - 5);
    NoticeAgentService.DraftResponse response = agentService.createDraft(new DraftRequest(NoticeKind.RECALL,
        NoticeSeverity.HIGH, "Stažení", "Text", "https://example.org/" + UUID.randomUUID(), "Zdroj", null, null,
        null, List.of(), List.of(
            new DraftLink(lots.getId(), null, "L123", 0.7, "první"),
            new DraftLink(lots.getId(), null, "L456", 0.9, "druhá"),
            new DraftLink(lots.getId(), null, "L123", 0.8, "znovu první"),
            // Vazba bez šarže = celé zboží, přebije šarže ostatních.
            new DraftLink(whole.getId(), null, "L1", 0.9, null),
            new DraftLink(whole.getId(), null, null, 0.9, null),
            new DraftLink(many.getId(), null, longLot, 0.9, null),
            new DraftLink(many.getId(), null, "X999", 0.9, null))));

    assertThat(response.links()).isEqualTo(3);
    assertThat(response.droppedLinks()).isZero();
    NoticeView draft = noticeService.moderationDetail(response.id());
    Map<Long, ProductNoticeService.LinkView> byProduct = draft.links().stream()
        .collect(java.util.stream.Collectors.toMap(ProductNoticeService.LinkView::productId, l -> l));
    assertThat(byProduct.get(lots.getId()).lotText()).isEqualTo("L123; L456");
    assertThat(byProduct.get(lots.getId()).confidence()).isEqualByComparingTo("0.90");
    assertThat(byProduct.get(whole.getId()).lotText()).isNull();
    // Nevejde se — vazba na celé zboží a šarže v poznámce moderátorovi.
    assertThat(byProduct.get(many.getId()).lotText()).isNull();
    assertThat(draft.moderatorNote()).contains("X999").contains(longLot);
  }

  /** Dva řádky editoru na stejné zboží s různými šaržemi — žádná šarže se tiše neztratí. */
  @Test
  void moderatorLinksToSameProductWithDifferentLotsAreJoined() {
    Product product = persistProduct("Dvě šarže " + UUID.randomUUID());
    NoticeView notice = noticeService.save(input(null, NoticeKind.RECALL, NoticeSeverity.HIGH, List.of(
        new LinkInput(product.getId(), null, "L1", true),
        new LinkInput(product.getId(), null, "L2", true),
        // Nepotvrzený návrh nesmí potvrzenou vazbu rozšířit ani zúžit.
        new LinkInput(product.getId(), null, null, false))));

    assertThat(noticeService.moderationDetail(notice.id()).links()).singleElement().satisfies(l -> {
      assertThat(l.lotText()).isEqualTo("L1; L2");
      assertThat(l.status()).isEqualTo(NoticeLinkStatus.CONFIRMED);
    });
  }

  /** Oprava jednoho překladu nesmí smazat ostatní (dřív hromadný DELETE + merge spravovaných entit). */
  @Test
  void editingOneTranslationKeepsTheOthers() {
    Product product = persistProduct("Překlady " + UUID.randomUUID());
    List<LinkInput> links = List.of(new LinkInput(product.getId(), null, null, true));
    NoticeView notice = noticeService.save(withTranslations(null, links, List.of(
        new TranslationInput("de", "Titel", "Text de."), new TranslationInput("en", "Title", "Text en."))));

    noticeService.save(withTranslations(notice.id(), links, List.of(
        new TranslationInput("de", "Titel", "Text de."), new TranslationInput("en", "Better title", "Text en."))));
    NoticeView edited = noticeService.moderationDetail(notice.id());
    assertThat(edited.translations()).extracting(ProductNoticeService.TranslationView::lang).containsExactly("de", "en");
    assertThat(edited.translations().get(1).title()).isEqualTo("Better title");

    noticeService.save(withTranslations(notice.id(), links, List.of(new TranslationInput("en", "Better title",
        "Text en."))));
    assertThat(noticeService.moderationDetail(notice.id()).translations())
        .extracting(ProductNoticeService.TranslationView::lang).containsExactly("en");
  }

  private static NoticeInput withTranslations(Long id, List<LinkInput> links, List<TranslationInput> translations) {
    return new NoticeInput(id, NoticeKind.RECALL, NoticeSeverity.HIGH, "Titulek", "Text upozornění.",
        "https://example.org/zprava", "Zdroj", LocalDate.now(), null, null, null, links, translations);
  }

  @Test
  void linksToMergedProductMoveToTargetAndRejectedProductsAreRefused() {
    Product target = persistProduct("Cíl sloučení " + UUID.randomUUID());
    Product merged = persistProduct("Sloučené " + UUID.randomUUID());
    Product rejected = persistProduct("Odmítnuté " + UUID.randomUUID());
    jdbcTemplate.update("UPDATE core.product SET status = 'MERGED', merged_into_id = ? WHERE id = ?",
        target.getId(), merged.getId());
    jdbcTemplate.update("UPDATE core.product SET status = 'REJECTED' WHERE id = ?", rejected.getId());

    NoticeAgentService.DraftResponse response = agentService.createDraft(new DraftRequest(NoticeKind.RECALL,
        NoticeSeverity.HIGH, "Stažení", "Text", "https://example.org/" + UUID.randomUUID(), "Zdroj", null, null,
        null, List.of(), List.of(new DraftLink(merged.getId(), null, null, 0.9, "sloučené"),
            new DraftLink(target.getId(), null, null, 0.8, "totéž zboží"),
            new DraftLink(rejected.getId(), null, null, 0.9, "odmítnuté"))));

    // Vazba na sloučené zboží přejde na cíl (a splyne s vazbou na cíl), odmítnuté se zahodí.
    // Splynutí se za zahozenou vazbu nepočítá.
    assertThat(response.links()).isEqualTo(1);
    assertThat(response.droppedLinks()).isEqualTo(1);
    assertThat(noticeService.moderationDetail(response.id()).links()).singleElement()
        .extracting(ProductNoticeService.LinkView::productId).isEqualTo(target.getId());

    NoticeView saved = noticeService.save(input(null, NoticeKind.RECALL, NoticeSeverity.HIGH,
        List.of(new LinkInput(merged.getId(), null, null, true))));
    assertThat(saved.links()).singleElement()
        .extracting(ProductNoticeService.LinkView::productId).isEqualTo(target.getId());
    assertThatThrownBy(() -> noticeService.save(input(null, NoticeKind.RECALL, NoticeSeverity.HIGH,
        List.of(new LinkInput(rejected.getId(), null, null, true)))))
        .isInstanceOf(ValidationException.class)
        .extracting("code").isEqualTo(ErrorCode.NOTICE_LINK_INVALID);
  }

  @Test
  void tooLongLotIsRefusedNotTruncated() {
    Product product = persistProduct("Dlouhá šarže " + UUID.randomUUID());
    String lot = "L".repeat(ProductNoticeService.MAX_LOT + 1);
    assertThatThrownBy(() -> noticeService.save(input(null, NoticeKind.RECALL, NoticeSeverity.HIGH,
        List.of(new LinkInput(product.getId(), null, lot, true)))))
        .isInstanceOf(ValidationException.class)
        .extracting("code").isEqualTo(ErrorCode.NOTICE_LOT_TOO_LONG);
    assertThatThrownBy(() -> agentService.createDraft(new DraftRequest(NoticeKind.RECALL, NoticeSeverity.HIGH,
        "Stažení", "Text", "https://example.org/" + UUID.randomUUID(), "Zdroj", null, null, null, List.of(),
        List.of(new DraftLink(product.getId(), null, lot, 0.9, "dlouhá šarže")))))
        .isInstanceOf(ResponseStatusException.class);
  }

  @Test
  void rejectedLinkedProductDoesNotBlockEditingAndIsHiddenFromPublic() {
    Product kept = persistProduct("Zůstává " + UUID.randomUUID());
    Product rejected = persistProduct("Zamítne se " + UUID.randomUUID());
    Product hidden = persistProduct("Skryje se " + UUID.randomUUID());
    List<LinkInput> links = List.of(new LinkInput(kept.getId(), null, null, true),
        new LinkInput(rejected.getId(), null, null, true), new LinkInput(hidden.getId(), null, null, true));
    NoticeView notice = noticeService.save(input(null, NoticeKind.RECALL, NoticeSeverity.HIGH, links));
    noticeService.publish(notice.id(), null);
    jdbcTemplate.update("UPDATE core.product SET status = 'REJECTED' WHERE id = ?", rejected.getId());
    jdbcTemplate.update("UPDATE core.product SET hidden_at = CURRENT_TIMESTAMP WHERE id = ?", hidden.getId());

    // Oprava překlepu s nezměněnými vazbami projde, i když jedno zboží mezitím zamítl moderátor.
    NoticeView fixed = noticeService.save(new NoticeInput(notice.id(), NoticeKind.RECALL, NoticeSeverity.HIGH,
        "Opravený titulek", "Text upozornění.", "https://example.org/zprava", "Zdroj", null, null, null, null,
        links));
    assertThat(fixed.title()).isEqualTo("Opravený titulek");
    assertThat(fixed.links()).hasSize(3);

    List<ProductNoticeService.LinkView> publicLinks = noticeService.publicDetail(notice.id()).links();
    Map<ProductNoticeService.LinkView, Product> anonymous = noticeController.linkProduct(publicLinks, null);
    assertThat(anonymous.values()).extracting(Product::getId).containsExactly(kept.getId());

    UUID moderatorUid = persistUser(true);
    Map<ProductNoticeService.LinkView, Product> moderator = noticeController.linkProduct(publicLinks,
        new UsernamePasswordAuthenticationToken(moderatorUid, null, List.of()));
    assertThat(moderator.values()).extracting(Product::getId)
        .containsExactlyInAnyOrder(kept.getId(), rejected.getId(), hidden.getId());
  }

  @Test
  void publishNeedsConfirmedLinkToVisibleProduct() {
    Product rejected = persistProduct("Jen zamítnuté " + UUID.randomUUID());
    NoticeView draft = noticeService.save(input(null, NoticeKind.RECALL, NoticeSeverity.HIGH,
        List.of(new LinkInput(rejected.getId(), null, null, true))));
    jdbcTemplate.update("UPDATE core.product SET status = 'REJECTED' WHERE id = ?", rejected.getId());

    assertThatThrownBy(() -> noticeService.publish(draft.id(), null))
        .isInstanceOf(ValidationException.class)
        .extracting("code").isEqualTo(ErrorCode.NOTICE_LINK_REQUIRED);

    // Skryté zboží se veřejně neukáže stejně jako zamítnuté.
    Product hidden = persistProduct("Jen skryté " + UUID.randomUUID());
    NoticeView hiddenDraft = noticeService.save(input(null, NoticeKind.RECALL, NoticeSeverity.HIGH,
        List.of(new LinkInput(hidden.getId(), null, null, true))));
    jdbcTemplate.update("UPDATE core.product SET hidden_at = CURRENT_TIMESTAMP WHERE id = ?", hidden.getId());
    assertThatThrownBy(() -> noticeService.publish(hiddenDraft.id(), null))
        .isInstanceOf(ValidationException.class)
        .extracting("code").isEqualTo(ErrorCode.NOTICE_LINK_REQUIRED);
  }

  @Test
  void publishedNoticeWithOnlyRejectedProductCanStillBeFixed() {
    Product only = persistProduct("Jediné zboží " + UUID.randomUUID());
    Product other = persistProduct("Jiné zboží " + UUID.randomUUID());
    List<LinkInput> links = List.of(new LinkInput(only.getId(), null, "L123", true));
    NoticeView notice = noticeService.save(input(null, NoticeKind.RECALL, NoticeSeverity.HIGH, links));
    noticeService.publish(notice.id(), null);
    jdbcTemplate.update("UPDATE core.product SET status = 'REJECTED' WHERE id = ?", only.getId());

    // Nezměněné vazby — oprava textu projde.
    NoticeView fixed = noticeService.save(new NoticeInput(notice.id(), NoticeKind.RECALL, NoticeSeverity.HIGH,
        "Opravený titulek", "Text upozornění.", "https://example.org/zprava", "Zdroj", null, null, null, null,
        links));
    assertThat(fixed.title()).isEqualTo("Opravený titulek");

    // Změněná sada vazeb musí obstát jako při zveřejnění — šarže na zamítnutém zboží ne.
    assertThatThrownBy(() -> noticeService.save(new NoticeInput(notice.id(), NoticeKind.RECALL,
        NoticeSeverity.HIGH, "Opravený titulek", "Text upozornění.", "https://example.org/zprava", "Zdroj", null,
        null, null, null, List.of(new LinkInput(only.getId(), null, "L999", true)))))
        .isInstanceOf(ValidationException.class)
        .extracting("code").isEqualTo(ErrorCode.NOTICE_LINK_REQUIRED);
    // Přidaná vazba na viditelné zboží ano.
    noticeService.save(new NoticeInput(notice.id(), NoticeKind.RECALL, NoticeSeverity.HIGH, "Opravený titulek",
        "Text upozornění.", "https://example.org/zprava", "Zdroj", null, null, null, null,
        List.of(links.getFirst(), new LinkInput(other.getId(), null, null, true))));
  }

  @Test
  void concurrentSaveCannotRepublishWithdrawnNotice() throws Exception {
    Product product = persistProduct("Souběh " + UUID.randomUUID());
    List<LinkInput> links = List.of(new LinkInput(product.getId(), null, null, true));
    NoticeView notice = noticeService.save(input(null, NoticeKind.RECALL, NoticeSeverity.HIGH, links));
    noticeService.publish(notice.id(), null);

    // Stažení drží zámek řádku; souběžné uložení na něj musí počkat a pak vidět WITHDRAWN.
    java.util.concurrent.CountDownLatch withdrawn = new java.util.concurrent.CountDownLatch(1);
    java.util.concurrent.CountDownLatch release = new java.util.concurrent.CountDownLatch(1);
    var txTemplate = new org.springframework.transaction.support.TransactionTemplate(transactionManager);
    var withdraw = java.util.concurrent.CompletableFuture.runAsync(() -> txTemplate.executeWithoutResult(tx -> {
      noticeService.withdraw(notice.id(), "Chybné stažení");
      withdrawn.countDown();
      try {
        release.await(30, java.util.concurrent.TimeUnit.SECONDS);
      } catch (InterruptedException e) {
        Thread.currentThread().interrupt();
      }
    }));
    assertThat(withdrawn.await(30, java.util.concurrent.TimeUnit.SECONDS)).isTrue();
    var save = java.util.concurrent.CompletableFuture.supplyAsync(() -> noticeService.save(new NoticeInput(
        notice.id(), NoticeKind.RECALL, NoticeSeverity.HIGH, "Oprava", "Text upozornění.",
        "https://example.org/zprava", "Zdroj", null, null, null, null, links)));
    assertThatThrownBy(() -> save.get(500, java.util.concurrent.TimeUnit.MILLISECONDS))
        .isInstanceOf(java.util.concurrent.TimeoutException.class);

    release.countDown();
    withdraw.get(30, java.util.concurrent.TimeUnit.SECONDS);
    assertThatThrownBy(() -> save.get(30, java.util.concurrent.TimeUnit.SECONDS))
        .cause()
        .isInstanceOfSatisfying(ValidationException.class,
            e -> assertThat(e.getCode()).isEqualTo(ErrorCode.NOTICE_STATE_INVALID));
    assertThat(noticeService.moderationDetail(notice.id()).status()).isEqualTo(NoticeStatus.WITHDRAWN);
  }

  @Test
  void overlongSourceItemCanBeClosed() {
    String url = "https://example.org/" + UUID.randomUUID() + "/" + "x".repeat(1200);
    String hash = "h".repeat(80) + UUID.randomUUID();
    SourceItem item = new SourceItem("test", url, hash, "Dlouhá adresa");
    assertThat(agentService.seen(new SeenRequest(List.of(item))).fresh()).hasSize(1);

    // Agent hlásí plnou adresu i hash — server musí najít řádek, který zapsal oříznutý.
    agentService.processed(new NoticeAgentService.ItemsRequest(List.of(item)));
    assertThat(agentService.pending(500).items()).noneMatch(i -> url.startsWith(i.url()));
    assertThat(agentService.seen(new SeenRequest(List.of(item))).fresh()).isEmpty();
  }

  @Test
  void agentCandidatesMatchEanExactly() {
    Product product = persistProduct("EAN zboží " + UUID.randomUUID());
    String ean = "859" + String.valueOf(System.nanoTime()).substring(0, 10);
    jdbcTemplate.update("INSERT INTO core.product_code (product_id, code, code_type, is_primary) "
        + "VALUES (?, ?, 'GTIN', true)", product.getId(), GtinNormalization.toGtin14(ean));

    NoticeAgentService.CandidatesResponse response = agentService.candidates(ean, null, 5);

    assertThat(response.products()).singleElement().satisfies(c -> {
      assertThat(c.id()).isEqualTo(product.getId());
      assertThat(c.matchedBy()).isEqualTo("EAN");
    });
  }

  @Test
  void agentCandidatesSkipHiddenAndRejectedProducts() {
    String unique = "Neveřejné kakao " + UUID.randomUUID();
    Product hidden = persistProduct(unique);
    Product rejected = persistProduct(unique + " zamítnuté");
    String ean = "859" + String.valueOf(System.nanoTime()).substring(0, 10);
    jdbcTemplate.update("INSERT INTO core.product_code (product_id, code, code_type, is_primary) "
        + "VALUES (?, ?, 'GTIN', true)", hidden.getId(), GtinNormalization.toGtin14(ean));
    // Napřed viditelné — ať test neprojde jen proto, že hledání nic nenajde.
    assertThat(agentService.candidates(ean, unique, 5).products()).extracting(NoticeAgentService.Candidate::id)
        .contains(hidden.getId(), rejected.getId());

    jdbcTemplate.update("UPDATE core.product SET hidden_at = CURRENT_TIMESTAMP WHERE id = ?", hidden.getId());
    jdbcTemplate.update("UPDATE core.product SET status = 'REJECTED' WHERE id = ?", rejected.getId());

    assertThat(agentService.candidates(ean, unique, 5).products()).extracting(NoticeAgentService.Candidate::id)
        .doesNotContain(hidden.getId(), rejected.getId());
  }

  @Test
  void receiptLineShowsOnlyNoticesForItsChainAndPurchaseDate() {
    RetailChain chain = persistChain();
    RetailChain otherChain = persistChain();
    Store store = storeRepository.saveAndFlush(Store.builder().name("Obchod " + UUID.randomUUID()).city("Praha")
        .country("CZ").status(StoreStatus.ACTIVE).chain(chain).build());
    Product product = persistProduct("Účtenka " + UUID.randomUUID());
    NoticeView ownChain = noticeService.save(input(null, NoticeKind.RECALL, NoticeSeverity.HIGH,
        List.of(new LinkInput(product.getId(), chain.getId(), null, true))));
    noticeService.publish(ownChain.id(), null);
    NoticeView foreignChain = noticeService.save(input(null, NoticeKind.RECALL, NoticeSeverity.HIGH,
        List.of(new LinkInput(product.getId(), otherChain.getId(), null, true))));
    noticeService.publish(foreignChain.id(), null);

    ReceiptLine recent = persistReceiptLine(store, product, OffsetDateTime.now().minusDays(3), "MATCHED");
    ReceiptLine old = persistReceiptLine(store, product, OffsetDateTime.now().minusDays(120), "MATCHED");
    ReceiptLine suggested = persistReceiptLine(store, product, OffsetDateTime.now().minusDays(3), "SUGGESTED");
    ReceiptLine ignored = persistReceiptLine(store, product, OffsetDateTime.now().minusDays(3), "IGNORED");

    var result = noticeController.receiptLineNotices(List.of(recent, old, suggested, ignored));

    assertThat(result.get(recent)).extracting(NoticeView::id).containsExactly(ownChain.id());
    assertThat(result.get(old)).isEmpty();
    // Návrh serveru upozornění ukáže (kontrola účtenky), ignorovaný řádek nikdy.
    assertThat(result.get(suggested)).extracting(NoticeView::id).containsExactly(ownChain.id());
    assertThat(result.get(ignored)).isEmpty();
  }

  private static NoticeInput input(Long id, NoticeKind kind, NoticeSeverity severity, List<LinkInput> links) {
    return new NoticeInput(id, kind, severity, "Titulek", "Text upozornění.", "https://example.org/zprava",
        "Zdroj", LocalDate.now(), null, null, null, links);
  }

  private UUID persistUser(boolean moderator) {
    String unique = UUID.randomUUID().toString();
    return appUserRepository.saveAndFlush(AppUser.builder()
        .publicUid(UUID.randomUUID()).emailHash(unique.getBytes()).emailEnc(unique.getBytes())
        .publicHandle(unique.substring(0, 30)).handleAdjective("blue").handleNoun("stork")
        .handleNumber((short) 1).status(AppUserStatus.ACTIVE).moderator(moderator).build()).getPublicUid();
  }

  private ReceiptLine persistReceiptLine(Store store, Product product, OffsetDateTime purchasedAt, String status) {
    Long owner = appUserRepository.findByPublicUid(persistUser(false)).orElseThrow().getId();
    Long receiptId = jdbcTemplate.queryForObject("""
        INSERT INTO core.receipt (owner_user_id, consent_version, store_id, store_confirmed_at, purchased_at)
        VALUES (?, 1, ?, CURRENT_TIMESTAMP, ?) RETURNING id
        """, Long.class, owner, store.getId(), purchasedAt);
    Long lineId = jdbcTemplate.queryForObject("""
        INSERT INTO core.receipt_line (receipt_id, line_no, label_raw, product_id, status)
        VALUES (?, 1, 'KAKAO', ?, ?) RETURNING id
        """, Long.class, receiptId, product.getId(), status);
    return receiptLineRepository.findById(lineId).orElseThrow();
  }

  private RetailChain persistChain() {
    String suffix = UUID.randomUUID().toString();
    return chainRepository.saveAndFlush(RetailChain.builder().name("Řetězec " + suffix).slug("r-" + suffix)
        .chainType(ChainType.CHAIN).build());
  }

  private Product persistProduct(String name) {
    Category category = categoryRepository.saveAndFlush(Category.builder()
        .name("Upozornění kategorie " + UUID.randomUUID())
        .slug("notice-" + UUID.randomUUID())
        .path("notice-" + UUID.randomUUID())
        .build());
    return productRepository.saveAndFlush(Product.builder()
        .name(name)
        .category(category)
        .unitBase(UnitBase.COUNT)
        .netContentBase(BigDecimal.ONE)
        .catalogScope(ProductScope.GLOBAL)
        .status(ProductStatus.ACTIVE)
        .build());
  }
}
