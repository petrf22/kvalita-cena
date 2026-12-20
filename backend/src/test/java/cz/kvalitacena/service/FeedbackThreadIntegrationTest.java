package cz.kvalitacena.service;

import cz.kvalitacena.controller.AdminFeedbackThread;
import cz.kvalitacena.controller.CreateFeedbackThreadInput;
import cz.kvalitacena.controller.FeedbackAdminGraphQlController;
import cz.kvalitacena.controller.FeedbackGraphQlController;
import cz.kvalitacena.controller.FeedbackTechInfo;
import cz.kvalitacena.controller.FeedbackThreadDetail;
import cz.kvalitacena.db.entity.AppUser;
import cz.kvalitacena.db.entity.AppUserStatus;
import cz.kvalitacena.db.entity.FeedbackAuthorKind;
import cz.kvalitacena.db.entity.FeedbackRatingValue;
import cz.kvalitacena.db.entity.FeedbackThreadStatus;
import cz.kvalitacena.db.entity.FeedbackThreadType;
import cz.kvalitacena.db.repo.AppUserRepository;
import cz.kvalitacena.exception.AppException;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.NotFoundException;
import cz.kvalitacena.exception.TooManyRequestsException;
import cz.kvalitacena.exception.UnauthorizedException;
import cz.kvalitacena.exception.ValidationException;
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

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.function.Consumer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Zpětná vazba jako soukromá vlákna — autorizace přes skutečné GraphQL kontrolery a reálný
 * PostgreSQL (CHECK omezení, CASCADE): cizí vlákno je „neexistující" i při přímém volání API,
 * admin dotazy jen pro správce, interní poznámky a skryté zprávy autor nevidí, blokace,
 * limity a retence.
 */
@Testcontainers
@SpringBootTest(properties = {
    "app.feedback.max-threads-per-day=5",
    "app.feedback.max-messages-per-day=30"
})
class FeedbackThreadIntegrationTest {

  @Container
  static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:17");

  @DynamicPropertySource
  static void registerProperties(DynamicPropertyRegistry registry) {
    registry.add("spring.datasource.url", postgres::getJdbcUrl);
    registry.add("spring.datasource.username", postgres::getUsername);
    registry.add("spring.datasource.password", postgres::getPassword);
    registry.add("spring.docker.compose.enabled", () -> false);
  }

  @Autowired private FeedbackGraphQlController userApi;
  @Autowired private FeedbackAdminGraphQlController adminApi;
  @Autowired private FeedbackRetentionService retentionService;
  @Autowired private AppUserRepository appUserRepository;
  @Autowired private AccountService accountService;
  @Autowired private cz.kvalitacena.db.repo.FeedbackMessageRepository messageRepository;
  @Autowired private cz.kvalitacena.security.EmailCipher emailCipher;
  @Autowired private JdbcTemplate jdbcTemplate;

  @BeforeEach
  void bindRequest() {
    MockHttpServletRequest request = new MockHttpServletRequest();
    request.addHeader("X-Client-Kind", "ANDROID");
    RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
  }

  @AfterEach
  void unbindRequest() {
    RequestContextHolder.resetRequestAttributes();
  }

  @Test
  void otherUserCannotReadReplyOrDeleteForeignThread() {
    Authentication alice = persistUser();
    Authentication bob = persistUser();
    Long threadId = create(alice, "Nefunguje sken").id();

    assertNotFound(() -> userApi.myFeedbackThread(threadId, bob));
    assertNotFound(() -> userApi.replyFeedbackThread(threadId, "cizí odpověď", bob));
    assertNotFound(() -> userApi.deleteFeedbackThread(threadId, bob));
    assertThat(userApi.myFeedbackThreads(20, 0, bob).items()).isEmpty();

    // Vlákno zůstalo nedotčené a Alice ho dál vidí s jedinou vlastní zprávou.
    assertThat(userApi.myFeedbackThread(threadId, alice).messages()).hasSize(1);
  }

  @Test
  void anonymousCannotUseThreadsButGetsZeroUnreadCount() {
    assertThatThrownBy(() -> userApi.myFeedbackThreads(20, 0, null))
        .isInstanceOf(UnauthorizedException.class)
        .extracting("code").isEqualTo(ErrorCode.FEEDBACK_REQUIRES_LOGIN);
    assertThatThrownBy(() -> userApi.createFeedbackThread(input("Předmět"), null))
        .isInstanceOf(UnauthorizedException.class);
    assertThat(userApi.feedbackUnreadCount(null)).isZero();
  }

  @Test
  void nonAdminCannotCallAnyAdminOperation() {
    Authentication alice = persistUser();
    Authentication moderatorOnly = persistModerator();
    Long threadId = create(alice, "Nápad").id();

    for (Authentication caller : new Authentication[] {alice, moderatorOnly, null}) {
      List<Runnable> calls = List.of(
          () -> adminApi.adminFeedbackThreads(null, null, 20, 0, caller),
          () -> adminApi.adminFeedbackUnreadCount(caller),
          () -> adminApi.adminFeedbackThread(threadId, caller),
          () -> adminApi.feedbackRatings(20, 0, caller),
          () -> adminApi.adminReplyFeedback(threadId, "odpověď", caller),
          () -> adminApi.adminAddFeedbackNote(threadId, "poznámka", caller),
          () -> adminApi.setFeedbackThreadStatus(threadId, FeedbackThreadStatus.CLOSED, caller),
          () -> adminApi.setFeedbackMessageHidden(1L, true, caller),
          () -> adminApi.blockFeedbackUser(threadId, "spam", null, caller),
          () -> adminApi.unblockFeedbackUser(threadId, caller),
          () -> adminApi.adminFeedbackBlocks(caller),
          () -> adminApi.removeFeedbackBlock(1L, caller));
      for (Runnable call : calls) {
        assertThatThrownBy(call::run)
            .isInstanceOf(UnauthorizedException.class)
            .extracting("code").isEqualTo(ErrorCode.FEEDBACK_REQUIRES_ADMIN);
      }
    }
  }

  @Test
  void adminReplyShowsAsUnreadAndInternalNoteOrHiddenMessageNeverReachesAuthor() {
    Authentication alice = persistUser();
    Authentication admin = persistAdmin();
    Long threadId = create(alice, "Dotaz na ceny").id();

    AdminFeedbackThread opened = adminApi.adminFeedbackThread(threadId, admin);
    assertThat(opened.status()).isEqualTo(FeedbackThreadStatus.READ);
    assertThat(opened.authorPseudonym()).matches("[0-9a-f]{6}");

    adminApi.adminAddFeedbackNote(threadId, "interní: ověřit na Androidu 14", admin);
    AdminFeedbackThread replied = adminApi.adminReplyFeedback(threadId, "Díky, opravím to.", admin);
    assertThat(replied.status()).isEqualTo(FeedbackThreadStatus.ANSWERED);
    assertThat(replied.messages()).hasSize(3);

    assertThat(userApi.feedbackUnreadCount(alice)).isEqualTo(1);
    assertThat(userApi.myFeedbackThreads(20, 0, alice).items().getFirst().unreadCount()).isEqualTo(1);

    FeedbackThreadDetail seen = userApi.myFeedbackThread(threadId, alice);
    assertThat(seen.messages()).extracting(m -> m.authorKind())
        .containsExactly(FeedbackAuthorKind.USER, FeedbackAuthorKind.ADMIN);
    assertThat(seen.messages()).noneMatch(m -> m.body().startsWith("interní"));
    assertThat(userApi.feedbackUnreadCount(alice)).isZero();

    Long adminReplyId = replied.messages().getLast().id();
    adminApi.setFeedbackMessageHidden(adminReplyId, true, admin);
    assertThat(userApi.myFeedbackThread(threadId, alice).messages()).hasSize(1);
  }

  @Test
  void userReplyReturnsThreadToNewAndClosedThreadRejectsReplies() {
    Authentication alice = persistUser();
    Authentication admin = persistAdmin();
    Long threadId = create(alice, "Chyba v grafu").id();
    adminApi.adminReplyFeedback(threadId, "Můžeš poslat víc detailů?", admin);

    FeedbackThreadDetail afterReply = userApi.replyFeedbackThread(threadId, "Stane se to u mléka.", alice);
    assertThat(afterReply.status()).isEqualTo(FeedbackThreadStatus.NEW);

    adminApi.setFeedbackThreadStatus(threadId, FeedbackThreadStatus.CLOSED, admin);
    assertThat(userApi.myFeedbackThread(threadId, alice).canReply()).isFalse();
    assertThatThrownBy(() -> userApi.replyFeedbackThread(threadId, "ještě něco", alice))
        .isInstanceOf(ValidationException.class)
        .extracting("code").isEqualTo(ErrorCode.FEEDBACK_THREAD_CLOSED);
  }

  @Test
  void blockedUserCannotWriteButExpiredBlockDoesNotApply() {
    Authentication alice = persistUser();
    Authentication admin = persistAdmin();
    Long threadId = create(alice, "Pochvala").id();

    AdminFeedbackThread blocked = adminApi.blockFeedbackUser(threadId, "urážky", null, admin);
    assertThat(blocked.authorBlock()).isNotNull();

    assertThat(userApi.myFeedbackThreads(20, 0, alice).canWrite()).isFalse();
    assertUnavailable(() -> create(alice, "Další"));
    assertUnavailable(() -> userApi.replyFeedbackThread(threadId, "odpověď", alice));
    // Smazat vlastní vlákno jde i při blokaci a zbytek účtu funguje (čtení vláken).
    assertThat(userApi.myFeedbackThread(threadId, alice).canReply()).isFalse();

    adminApi.blockFeedbackUser(threadId, "urážky", OffsetDateTime.now().minusMinutes(1), admin);
    assertThat(userApi.myFeedbackThreads(20, 0, alice).canWrite()).isTrue();
    create(alice, "Po blokaci");

    adminApi.blockFeedbackUser(threadId, "znovu", OffsetDateTime.now().plusDays(1), admin);
    adminApi.unblockFeedbackUser(threadId, admin);
    assertThat(userApi.myFeedbackThreads(20, 0, alice).canWrite()).isTrue();
  }

  @Test
  void blockOutlivingAllThreadsCanStillBeRemovedByItsOwnId() {
    Authentication alice = persistUser();
    Authentication admin = persistAdmin();
    Long threadId = create(alice, "Poslední vlákno").id();
    AdminFeedbackThread blocked = adminApi.blockFeedbackUser(threadId, "spam", null, admin);
    userApi.deleteFeedbackThread(threadId, alice);
    assertNotFound(() -> adminApi.unblockFeedbackUser(threadId, admin));

    var block = adminApi.adminFeedbackBlocks(admin).stream()
        .filter(b -> b.authorPseudonym().equals(blocked.authorPseudonym()))
        .findFirst().orElseThrow();
    assertThat(block.reason()).isEqualTo("spam");
    assertThat(block.until()).isNull();

    assertThat(adminApi.removeFeedbackBlock(block.id(), admin)).isTrue();
    assertThat(adminApi.removeFeedbackBlock(block.id(), admin)).isFalse();
    assertThat(userApi.myFeedbackThreads(20, 0, alice).canWrite()).isTrue();
    assertThat(adminApi.adminFeedbackBlocks(admin)).noneMatch(b -> b.id().equals(block.id()));
  }

  @Test
  void dailyLimitsPerUser() {
    Authentication alice = persistUser();
    for (int i = 0; i < 5; i++) {
      create(alice, "Vlákno " + i);
    }
    assertThatThrownBy(() -> create(alice, "Šesté"))
        .isInstanceOf(TooManyRequestsException.class)
        .extracting("code").isEqualTo(ErrorCode.FEEDBACK_RATE_LIMITED);

    Authentication bob = persistUser();
    Long threadId = create(bob, "Jedno vlákno").id();
    // 1 zpráva za založení + 29 odpovědí = strop 30.
    for (int i = 0; i < 29; i++) {
      userApi.replyFeedbackThread(threadId, "zpráva " + i, bob);
    }
    assertThatThrownBy(() -> userApi.replyFeedbackThread(threadId, "třicátá první", bob))
        .isInstanceOf(TooManyRequestsException.class);
  }

  @Test
  void validationAndTechInfoOnlyWithConsent() {
    Authentication alice = persistUser();
    assertThatThrownBy(() -> userApi.createFeedbackThread(
        new CreateFeedbackThreadInput(FeedbackThreadType.BUG, "ab", "text", null), alice))
        .isInstanceOf(ValidationException.class)
        .extracting("code").isEqualTo(ErrorCode.FEEDBACK_SUBJECT_INVALID);
    assertThatThrownBy(() -> userApi.createFeedbackThread(
        new CreateFeedbackThreadInput(FeedbackThreadType.BUG, "Předmět", "x".repeat(2001), null), alice))
        .isInstanceOf(ValidationException.class)
        .extracting("code").isEqualTo(ErrorCode.FEEDBACK_BODY_TOO_LONG);

    FeedbackThreadDetail without = userApi.createFeedbackThread(
        new CreateFeedbackThreadInput(FeedbackThreadType.IDEA, "Bez údajů", "text", null), alice);
    assertThat(without.techInfo()).isNull();

    FeedbackThreadDetail with = userApi.createFeedbackThread(new CreateFeedbackThreadInput(FeedbackThreadType.IDEA,
        "S údaji", "<b>text</b>", new FeedbackTechInfo("1.2.3", "WEB", "Android 14", "cs")), alice);
    // Platformu určuje server z hlavičky, ne tvrzení klienta; text se ukládá doslova (žádné HTML zpracování).
    assertThat(with.techInfo()).isEqualTo(new FeedbackTechInfo("1.2.3", "ANDROID", "Android 14", "cs"));
    assertThat(with.messages().getFirst().body()).isEqualTo("<b>text</b>");
  }

  @Test
  void deleteRemovesThreadAndMessagesForReal() {
    Authentication alice = persistUser();
    Long threadId = create(alice, "Smazat").id();
    userApi.deleteFeedbackThread(threadId, alice);
    assertThat(count("core.feedback_thread", threadId)).isZero();
    assertThat(jdbcTemplate.queryForObject(
        "SELECT count(*) FROM core.feedback_message WHERE thread_id = ?", Integer.class, threadId)).isZero();
  }

  @Test
  void retentionDeletesOnlyLongClosedThreads() {
    Authentication alice = persistUser();
    Authentication admin = persistAdmin();
    Long oldClosed = create(alice, "Staré uzavřené").id();
    Long freshClosed = create(alice, "Čerstvě uzavřené").id();
    Long open = create(alice, "Otevřené").id();
    adminApi.setFeedbackThreadStatus(oldClosed, FeedbackThreadStatus.CLOSED, admin);
    adminApi.setFeedbackThreadStatus(freshClosed, FeedbackThreadStatus.CLOSED, admin);
    jdbcTemplate.update("UPDATE core.feedback_thread SET closed_at = now() - interval '400 days' WHERE id = ?",
        oldClosed);
    jdbcTemplate.update("UPDATE core.feedback_thread SET last_activity_at = now() - interval '400 days' WHERE id = ?",
        open);

    retentionService.purge();

    assertThat(count("core.feedback_thread", oldClosed)).isZero();
    assertThat(count("core.feedback_thread", freshClosed)).isEqualTo(1);
    assertThat(count("core.feedback_thread", open)).isEqualTo(1);
  }

  @Test
  void ratingIsStoredWithoutUser() {
    Authentication alice = persistUser();
    Authentication admin = persistAdmin();
    int before = adminApi.feedbackRatings(20, 0, admin).upCount();
    userApi.submitFeedbackRating(FeedbackRatingValue.UP, "super", "1.0", alice);
    assertThat(adminApi.feedbackRatings(20, 0, admin).upCount()).isEqualTo(before + 1);
    assertThat(jdbcTemplate.queryForList(
        "SELECT column_name FROM information_schema.columns WHERE table_schema = 'core' "
            + "AND table_name = 'feedback_rating'", String.class)).doesNotContain("user_id");
  }

  @Test
  void ratingPagesBeyondOffsetThousandAreReachableAndMetadataMatches() {
    Authentication admin = persistAdmin();
    jdbcTemplate.update("INSERT INTO core.feedback_rating (value, client_kind, created_at) "
        + "SELECT 'UP', 'WEB', now() - (g || ' seconds')::interval FROM generate_series(1, 1030) g");
    var at1000 = adminApi.feedbackRatings(20, 1000, admin);
    var at1020 = adminApi.feedbackRatings(20, 1020, admin);
    int total = at1020.totalCount();

    assertThat(at1020.items()).hasSize(Math.min(20, total - 1020));
    assertThat(at1020.items().getFirst().id()).isNotEqualTo(at1000.items().getFirst().id());
    assertThat(at1020.hasMore()).isEqualTo(1020 + at1020.items().size() < total);
    var beyond = adminApi.feedbackRatings(20, total, admin);
    assertThat(beyond.items()).isEmpty();
    assertThat(beyond.hasMore()).isFalse();
  }

  @Test
  void digestMarkCountsEachUserMessageOnceAndCanBeReturned() {
    Authentication alice = persistUser();
    Authentication admin = persistAdmin();
    messageRepository.markUndigested(OffsetDateTime.now()); // vyčistit, co nechaly jiné testy
    Long threadId = create(alice, "Do souhrnu").id();
    userApi.replyFeedbackThread(threadId, "doplnění", alice);
    adminApi.adminReplyFeedback(threadId, "odpověď správce se nepočítá", admin);

    OffsetDateTime mark = OffsetDateTime.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
    Object[] first = messageRepository.markUndigested(mark).getFirst();
    assertThat(((Number) first[0]).longValue()).isEqualTo(2);
    assertThat(((Number) first[1]).longValue()).isEqualTo(1);

    userApi.replyFeedbackThread(threadId, "další zpráva ve starém vlákně", alice);
    Object[] second = messageRepository.markUndigested(OffsetDateTime.now()).getFirst();
    assertThat(((Number) second[0]).longValue()).isEqualTo(1);
    assertThat(((Number) second[1]).longValue()).isZero();

    // Neodeslaný souhrn vrátí značku — zprávy z prvního běhu se započítají znovu.
    assertThat(messageRepository.unmarkDigested(mark)).isEqualTo(2);
    Object[] retried = messageRepository.markUndigested(OffsetDateTime.now()).getFirst();
    assertThat(((Number) retried[0]).longValue()).isEqualTo(2);
  }

  @Test
  void deletingAccountCascadesToThreads() {
    Authentication alice = persistUser();
    Long threadId = create(alice, "Před smazáním účtu").id();
    AppUser user = appUserRepository.findByPublicUid((UUID) alice.getPrincipal()).orElseThrow();
    adminBlock(threadId);
    appUserRepository.delete(user);
    appUserRepository.flush();
    assertThat(count("core.feedback_thread", threadId)).isZero();
    assertThat(jdbcTemplate.queryForObject(
        "SELECT count(*) FROM core.feedback_block WHERE user_id = ?", Integer.class, user.getId())).isZero();
  }

  @Test
  void gdprExportContainsOwnThreadsWithoutInternalNotesOrHiddenMessages() {
    Authentication alice = persistUser();
    Authentication bob = persistUser();
    Authentication admin = persistAdmin();
    Long threadId = create(alice, "Do exportu").id();
    create(bob, "Cizí vlákno");
    adminApi.adminAddFeedbackNote(threadId, "interní: neukazovat", admin);
    AdminFeedbackThread replied = adminApi.adminReplyFeedback(threadId, "Skrytá odpověď", admin);
    adminApi.setFeedbackMessageHidden(replied.messages().getLast().id(), true, admin);
    adminApi.adminReplyFeedback(threadId, "Viditelná odpověď", admin);

    AppUser user = appUserRepository.findByPublicUid((UUID) alice.getPrincipal()).orElseThrow();
    user.setEmailEnc(emailCipher.encrypt("alice@example.com"));
    var threads = accountService.exportData(user).feedbackThreads();

    assertThat(threads).singleElement().satisfies(t -> {
      assertThat(t.subject()).isEqualTo("Do exportu");
      assertThat(t.messages()).extracting(m -> m.body())
          .containsExactly("Popis: Do exportu", "Viditelná odpověď");
    });
  }

  private void adminBlock(Long threadId) {
    adminApi.blockFeedbackUser(threadId, "test", null, persistAdmin());
  }

  private FeedbackThreadDetail create(Authentication who, String subject) {
    return userApi.createFeedbackThread(input(subject), who);
  }

  private CreateFeedbackThreadInput input(String subject) {
    return new CreateFeedbackThreadInput(FeedbackThreadType.BUG, subject, "Popis: " + subject, null);
  }

  private int count(String table, Long id) {
    return jdbcTemplate.queryForObject("SELECT count(*) FROM " + table + " WHERE id = ?", Integer.class, id);
  }

  private static void assertNotFound(Runnable call) {
    assertThatThrownBy(call::run)
        .isInstanceOf(NotFoundException.class)
        .extracting("code").isEqualTo(ErrorCode.FEEDBACK_NOT_FOUND);
  }

  private static void assertUnavailable(Runnable call) {
    assertThatThrownBy(call::run)
        .isInstanceOf(AppException.class)
        .extracting("code").isEqualTo(ErrorCode.FEEDBACK_UNAVAILABLE);
  }

  private Authentication persistUser() {
    return persist(b -> {});
  }

  private Authentication persistModerator() {
    return persist(b -> b.moderator(true));
  }

  private Authentication persistAdmin() {
    return persist(b -> b.admin(true));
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
