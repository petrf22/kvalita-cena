package cz.kvalitacena.service;

import cz.kvalitacena.config.FeedbackProperties;
import cz.kvalitacena.controller.CreateFeedbackThreadInput;
import cz.kvalitacena.controller.FeedbackMessageView;
import cz.kvalitacena.controller.FeedbackSettings;
import cz.kvalitacena.controller.FeedbackTechInfo;
import cz.kvalitacena.controller.FeedbackThreadDetail;
import cz.kvalitacena.controller.FeedbackThreadPage;
import cz.kvalitacena.controller.FeedbackThreadSummary;
import cz.kvalitacena.db.entity.ClientKind;
import cz.kvalitacena.db.entity.FeedbackAuthorKind;
import cz.kvalitacena.db.entity.FeedbackMessage;
import cz.kvalitacena.db.entity.FeedbackRating;
import cz.kvalitacena.db.entity.FeedbackRatingValue;
import cz.kvalitacena.db.entity.FeedbackThread;
import cz.kvalitacena.db.entity.FeedbackThreadStatus;
import cz.kvalitacena.db.repo.FeedbackBlockRepository;
import cz.kvalitacena.db.repo.FeedbackMessageRepository;
import cz.kvalitacena.db.repo.FeedbackRatingRepository;
import cz.kvalitacena.db.repo.FeedbackThreadRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.NotFoundException;
import cz.kvalitacena.exception.TooManyRequestsException;
import cz.kvalitacena.exception.ValidationException;
import cz.kvalitacena.security.FeedbackRateLimiter;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Uživatelská strana zpětné vazby: soukromá vlákna mezi přihlášeným uživatelem a správcem
 * (docs/soukromi.md, „Zpětná vazba"). Každá operace dostává {@code userId} z kontroleru
 * a vlákno hledá výhradně přes {@code findByIdAndUserId} — cizí vlákno je „neexistující".
 *
 * <p>Ukládá se jen to nutné: typ, předmět, text a technické údaje jen se souhlasem. Žádná IP,
 * žádný identifikátor zařízení, žádný User-Agent.
 */
@Service
@RequiredArgsConstructor
public class FeedbackThreadService {

  static final int MAX_FIRST = 50;

  private final FeedbackThreadRepository threadRepository;
  private final FeedbackMessageRepository messageRepository;
  private final FeedbackBlockRepository blockRepository;
  private final FeedbackRatingRepository ratingRepository;
  private final FeedbackRateLimiter rateLimiter;
  private final FeedbackProperties properties;

  public FeedbackSettings settings() {
    FeedbackProperties.Prompt prompt = properties.getPrompt();
    return new FeedbackSettings(properties.getGithubIssuesUrl(), properties.getMinSubjectLength(),
        properties.getMaxSubjectLength(), properties.getMaxBodyLength(), properties.getMaxRatingCommentLength(),
        prompt.getAfterUses(), prompt.getAfterDays(), prompt.getSnoozeDays(), prompt.getMaxDismissals());
  }

  @Transactional(readOnly = true)
  public FeedbackThreadPage myThreads(long userId, Integer first, Integer offset) {
    int limit = clamp(first == null ? 20 : first, 1, MAX_FIRST);
    int off = pageOffset(offset);
    List<FeedbackThread> threads = threadRepository.findPageByUser(userId, limit, off);
    long total = threadRepository.countByUserId(userId);
    Map<Long, Integer> unread = threads.isEmpty()
        ? Map.of()
        : toCountMap(messageRepository.countUnreadForUser(threads.stream().map(FeedbackThread::getId).toList()));
    List<FeedbackThreadSummary> items = threads.stream()
        .map(t -> new FeedbackThreadSummary(t.getId(), t.getType(), t.getSubject(), t.getStatus(), t.getCreatedAt(),
            t.getLastActivityAt(), unread.getOrDefault(t.getId(), 0)))
        .toList();
    return new FeedbackThreadPage(items, (int) total, off + items.size() < total,
        (int) messageRepository.countUnreadTotalForUser(userId), !isBlocked(userId));
  }

  @Transactional(readOnly = true)
  public int unreadCount(long userId) {
    return (int) messageRepository.countUnreadTotalForUser(userId);
  }

  /** Otevření vlákna = přečtení odpovědí správce (odznak zmizí). */
  @Transactional
  public FeedbackThreadDetail openThread(long userId, long threadId) {
    FeedbackThread thread = ownThread(userId, threadId);
    thread.setUserLastReadAt(OffsetDateTime.now());
    threadRepository.save(thread);
    return toDetail(thread, userId);
  }

  @Transactional
  public FeedbackThreadDetail create(long userId, CreateFeedbackThreadInput input, ClientKind clientKind) {
    requireNotBlocked(userId);
    if (input.type() == null) {
      throw new ValidationException(ErrorCode.FEEDBACK_TYPE_REQUIRED);
    }
    String subject = validateSubject(input.subject());
    String body = validateBody(input.body());
    if (!rateLimiter.tryAcquireThread(userId)) {
      throw new TooManyRequestsException(ErrorCode.FEEDBACK_RATE_LIMITED);
    }
    OffsetDateTime now = OffsetDateTime.now();
    FeedbackThread thread = threadRepository.save(FeedbackThread.builder()
        .userId(userId)
        .type(input.type())
        .subject(subject)
        .status(FeedbackThreadStatus.NEW)
        .techInfo(sanitizeTechInfo(input.techInfo(), clientKind))
        .createdAt(now)
        .lastActivityAt(now)
        .userLastReadAt(now)
        .build());
    messageRepository.save(FeedbackMessage.builder()
        .threadId(thread.getId()).authorKind(FeedbackAuthorKind.USER).body(body).createdAt(now).build());
    return toDetail(thread, userId);
  }

  /**
   * Odpověď uživatele vrací vlákno do stavu NEW (i z RESOLVED) — správce má novou zprávu vidět
   * ve frontě jako nepřečtenou. Do uzavřeného vlákna psát nejde.
   */
  @Transactional
  public FeedbackThreadDetail reply(long userId, long threadId, String rawBody) {
    FeedbackThread thread = ownThread(userId, threadId);
    requireNotBlocked(userId);
    if (thread.getStatus() == FeedbackThreadStatus.CLOSED) {
      throw new ValidationException(ErrorCode.FEEDBACK_THREAD_CLOSED);
    }
    String body = validateBody(rawBody);
    if (!rateLimiter.tryAcquireMessage(userId)) {
      throw new TooManyRequestsException(ErrorCode.FEEDBACK_RATE_LIMITED);
    }
    OffsetDateTime now = OffsetDateTime.now();
    messageRepository.save(FeedbackMessage.builder()
        .threadId(threadId).authorKind(FeedbackAuthorKind.USER).body(body).createdAt(now).build());
    thread.setStatus(FeedbackThreadStatus.NEW);
    thread.setLastActivityAt(now);
    thread.setUserLastReadAt(now);
    threadRepository.save(thread);
    return toDetail(thread, userId);
  }

  /** Skutečné smazání vlákna i se zprávami (ON DELETE CASCADE), ne skrytí. Jde i při blokaci. */
  @Transactional
  public void delete(long userId, long threadId) {
    threadRepository.delete(ownThread(userId, threadId));
  }

  /** Anonymní 👍/👎 — {@code userId} slouží jen k limitu v paměti, do DB nejde. */
  @Transactional
  public void rate(Long userId, FeedbackRatingValue value, String rawComment, String appVersion,
      ClientKind clientKind) {
    if (value == null) {
      throw new ValidationException(ErrorCode.FEEDBACK_TYPE_REQUIRED);
    }
    String comment = trimToNull(rawComment);
    if (comment != null && comment.length() > properties.getMaxRatingCommentLength()) {
      throw new ValidationException(ErrorCode.FEEDBACK_RATING_COMMENT_TOO_LONG, properties.getMaxRatingCommentLength());
    }
    if (!rateLimiter.tryAcquireRating(userId)) {
      throw new TooManyRequestsException(ErrorCode.FEEDBACK_RATE_LIMITED);
    }
    ratingRepository.save(FeedbackRating.builder()
        .value(value).comment(comment).clientKind(clientKind).appVersion(truncate(trimToNull(appVersion), 30))
        .build());
  }

  boolean isBlocked(long userId) {
    return blockRepository.findById(userId).map(b -> b.isActiveAt(OffsetDateTime.now())).orElse(false);
  }

  private void requireNotBlocked(long userId) {
    if (isBlocked(userId)) {
      throw new ValidationException(ErrorCode.FEEDBACK_UNAVAILABLE);
    }
  }

  /** Vlastní vlákno se zámkem řádku — všechny cesty, které ho volají, vlákno mění. */
  private FeedbackThread ownThread(long userId, long threadId) {
    return threadRepository.lockByIdAndUserId(threadId, userId)
        .orElseThrow(() -> new NotFoundException(ErrorCode.FEEDBACK_NOT_FOUND));
  }

  private FeedbackThreadDetail toDetail(FeedbackThread thread, long userId) {
    List<FeedbackMessageView> messages = messageRepository.findVisibleToUser(thread.getId()).stream()
        .map(m -> new FeedbackMessageView(m.getId(), m.getAuthorKind(), m.getBody(), m.getCreatedAt()))
        .toList();
    boolean canReply = thread.getStatus() != FeedbackThreadStatus.CLOSED && !isBlocked(userId);
    return new FeedbackThreadDetail(thread.getId(), thread.getType(), thread.getSubject(), thread.getStatus(),
        thread.getCreatedAt(), thread.getLastActivityAt(), toTechInfo(thread.getTechInfo()), messages, canReply);
  }

  static FeedbackTechInfo toTechInfo(Map<String, String> map) {
    if (map == null || map.isEmpty()) return null;
    return new FeedbackTechInfo(map.get("appVersion"), map.get("platform"), map.get("os"), map.get("locale"));
  }

  /**
   * Jen čtyři známá pole, oříznutá — klient nemůže technickými údaji propašovat nic dalšího.
   * Platformu bere server z hlavičky X-Client-Kind, ne z tvrzení klienta.
   */
  private Map<String, String> sanitizeTechInfo(FeedbackTechInfo info, ClientKind clientKind) {
    if (info == null) return null;
    Map<String, String> map = new LinkedHashMap<>();
    putIfPresent(map, "appVersion", truncate(trimToNull(info.appVersion()), 30));
    map.put("platform", clientKind.name());
    putIfPresent(map, "os", truncate(trimToNull(info.os()), 60));
    putIfPresent(map, "locale", truncate(trimToNull(info.locale()), 10));
    return map;
  }

  private static void putIfPresent(Map<String, String> map, String key, String value) {
    if (value != null) map.put(key, value);
  }

  String validateSubject(String raw) {
    String subject = raw == null ? "" : raw.trim().replaceAll("\\s+", " ");
    if (subject.length() < properties.getMinSubjectLength() || subject.length() > properties.getMaxSubjectLength()) {
      throw new ValidationException(ErrorCode.FEEDBACK_SUBJECT_INVALID, properties.getMinSubjectLength(),
          properties.getMaxSubjectLength());
    }
    return subject;
  }

  String validateBody(String raw) {
    if (raw == null || raw.isBlank()) {
      throw new ValidationException(ErrorCode.FEEDBACK_BODY_REQUIRED);
    }
    String body = raw.trim();
    if (body.length() > properties.getMaxBodyLength()) {
      throw new ValidationException(ErrorCode.FEEDBACK_BODY_TOO_LONG, properties.getMaxBodyLength());
    }
    return body;
  }

  static Map<Long, Integer> toCountMap(List<Object[]> rows) {
    Map<Long, Integer> map = new HashMap<>();
    for (Object[] row : rows) {
      map.put(((Number) row[0]).longValue(), ((Number) row[1]).intValue());
    }
    return map;
  }

  private static String trimToNull(String value) {
    if (value == null || value.isBlank()) return null;
    return value.trim();
  }

  private static String truncate(String value, int max) {
    return value == null || value.length() <= max ? value : value.substring(0, max);
  }

  /**
   * Offset bez horního stropu: strop by potichu vracel pořád stejnou stránku, zatímco
   * {@code totalCount}/{@code hasMore} by slibovaly další (nejstarší záznamy by byly nedosažitelné).
   * Vlastní vlákna drží nízko denní limit a admin seznamy vidí jen správce, takže hluboký offset
   * není cesta k přetížení.
   */
  static int pageOffset(Integer offset) {
    return Math.max(0, offset == null ? 0 : offset);
  }

  static int clamp(int value, int min, int max) {
    return Math.max(min, Math.min(max, value));
  }
}
