package cz.kvalitacena.service;

import cz.kvalitacena.controller.AdminFeedbackBlock;
import cz.kvalitacena.controller.AdminFeedbackMessage;
import cz.kvalitacena.controller.AdminFeedbackThread;
import cz.kvalitacena.controller.AdminFeedbackThreadPage;
import cz.kvalitacena.controller.AdminFeedbackThreadSummary;
import cz.kvalitacena.controller.FeedbackBlockInfo;
import cz.kvalitacena.controller.FeedbackRatingItem;
import cz.kvalitacena.controller.FeedbackRatingPage;
import cz.kvalitacena.db.entity.FeedbackAuthorKind;
import cz.kvalitacena.db.entity.FeedbackBlock;
import cz.kvalitacena.db.entity.FeedbackMessage;
import cz.kvalitacena.db.entity.FeedbackRatingValue;
import cz.kvalitacena.db.entity.FeedbackThread;
import cz.kvalitacena.db.entity.FeedbackThreadStatus;
import cz.kvalitacena.db.entity.FeedbackThreadType;
import cz.kvalitacena.db.repo.FeedbackBlockRepository;
import cz.kvalitacena.db.repo.FeedbackMessageRepository;
import cz.kvalitacena.db.repo.FeedbackRatingRepository;
import cz.kvalitacena.db.repo.FeedbackThreadRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.NotFoundException;
import cz.kvalitacena.exception.ValidationException;
import cz.kvalitacena.security.FeedbackPseudonymizer;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;

import static cz.kvalitacena.service.FeedbackThreadService.MAX_FIRST;
import static cz.kvalitacena.service.FeedbackThreadService.MAX_OFFSET;
import static cz.kvalitacena.service.FeedbackThreadService.clamp;
import static cz.kvalitacena.service.FeedbackThreadService.toCountMap;
import static cz.kvalitacena.service.FeedbackThreadService.toTechInfo;

/**
 * Správcovská strana zpětné vazby (jen role admin, kontroluje {@code FeedbackAdminGraphQlController}).
 * Autor vlákna se správci ukazuje jen pseudonymem ({@link FeedbackPseudonymizer}) — e-mail,
 * handle ani id z téhle služby nikdy neodchází. Blokace jde přes id vlákna, zrušení přes id vlákna
 * nebo přes vlastní id blokace (i když autor mezitím všechna vlákna smazal) — API tak nepotřebuje
 * žádný identifikátor uživatele.
 */
@Service
@RequiredArgsConstructor
public class FeedbackAdminService {

  private final FeedbackThreadRepository threadRepository;
  private final FeedbackMessageRepository messageRepository;
  private final FeedbackBlockRepository blockRepository;
  private final FeedbackRatingRepository ratingRepository;
  private final FeedbackThreadService threadService;
  private final FeedbackPseudonymizer pseudonymizer;

  @Transactional(readOnly = true)
  public AdminFeedbackThreadPage threads(FeedbackThreadType type, FeedbackThreadStatus status, Integer first,
      Integer offset) {
    int limit = clamp(first == null ? 20 : first, 1, MAX_FIRST);
    int off = clamp(offset == null ? 0 : offset, 0, MAX_OFFSET);
    String typeName = type == null ? null : type.name();
    String statusName = status == null ? null : status.name();
    List<FeedbackThread> threads = threadRepository.findAdminPage(typeName, statusName, limit, off);
    long total = threadRepository.countAdminPage(typeName, statusName);
    Map<Long, Integer> unread = threads.isEmpty()
        ? Map.of()
        : toCountMap(messageRepository.countUnreadForAdmin(threads.stream().map(FeedbackThread::getId).toList()));
    List<AdminFeedbackThreadSummary> items = threads.stream()
        .map(t -> new AdminFeedbackThreadSummary(t.getId(), t.getType(), t.getSubject(), t.getStatus(),
            pseudonymizer.pseudonymOf(t.getUserId()), t.getCreatedAt(), t.getLastActivityAt(),
            unread.getOrDefault(t.getId(), 0)))
        .toList();
    return new AdminFeedbackThreadPage(items, (int) total, off + items.size() < total,
        (int) messageRepository.countUnreadTotalForAdmin());
  }

  @Transactional(readOnly = true)
  public int unreadTotal() {
    return (int) messageRepository.countUnreadTotalForAdmin();
  }

  /** Otevření vlákna správcem: NEW → READ a přečtení zpráv uživatele. */
  @Transactional
  public AdminFeedbackThread openThread(long threadId) {
    FeedbackThread thread = lockedThread(threadId);
    if (thread.getStatus() == FeedbackThreadStatus.NEW) {
      thread.setStatus(FeedbackThreadStatus.READ);
    }
    thread.setAdminLastReadAt(OffsetDateTime.now());
    threadRepository.save(thread);
    return toDetail(thread);
  }

  @Transactional
  public AdminFeedbackThread reply(long threadId, String rawBody) {
    FeedbackThread thread = lockedThread(threadId);
    if (thread.getStatus() == FeedbackThreadStatus.CLOSED) {
      throw new ValidationException(ErrorCode.FEEDBACK_THREAD_CLOSED);
    }
    String body = threadService.validateBody(rawBody);
    OffsetDateTime now = OffsetDateTime.now();
    messageRepository.save(FeedbackMessage.builder()
        .threadId(threadId).authorKind(FeedbackAuthorKind.ADMIN).body(body).createdAt(now).build());
    thread.setStatus(FeedbackThreadStatus.ANSWERED);
    thread.setLastActivityAt(now);
    thread.setAdminLastReadAt(now);
    threadRepository.save(thread);
    return toDetail(thread);
  }

  /** Interní poznámka — uživatel ji nevidí, nemění stav ani poslední aktivitu (nebyla to aktivita pro něj). */
  @Transactional
  public AdminFeedbackThread addNote(long threadId, String rawBody) {
    FeedbackThread thread = lockedThread(threadId);
    String body = threadService.validateBody(rawBody);
    messageRepository.save(FeedbackMessage.builder()
        .threadId(threadId).authorKind(FeedbackAuthorKind.ADMIN).internal(true).body(body).build());
    return toDetail(thread);
  }

  @Transactional
  public AdminFeedbackThread setStatus(long threadId, FeedbackThreadStatus status) {
    if (status == null) {
      throw new ValidationException(ErrorCode.FEEDBACK_TYPE_REQUIRED);
    }
    FeedbackThread thread = lockedThread(threadId);
    thread.setStatus(status);
    if (status == FeedbackThreadStatus.CLOSED) {
      if (thread.getClosedAt() == null) thread.setClosedAt(OffsetDateTime.now());
    } else {
      thread.setClosedAt(null);
    }
    threadRepository.save(thread);
    return toDetail(thread);
  }

  @Transactional
  public AdminFeedbackThread setMessageHidden(long messageId, boolean hidden) {
    FeedbackMessage message = messageRepository.findById(messageId)
        .orElseThrow(() -> new NotFoundException(ErrorCode.FEEDBACK_MESSAGE_NOT_FOUND));
    message.setHiddenAt(hidden ? OffsetDateTime.now() : null);
    messageRepository.save(message);
    return toDetail(thread(message.getThreadId()));
  }

  @Transactional
  public AdminFeedbackThread blockAuthor(long threadId, String rawReason, OffsetDateTime until) {
    FeedbackThread thread = thread(threadId);
    String reason = rawReason == null ? "" : rawReason.trim();
    if (reason.isEmpty()) {
      throw new ValidationException(ErrorCode.FEEDBACK_BLOCK_REASON_REQUIRED);
    }
    if (reason.length() > 500) reason = reason.substring(0, 500);
    FeedbackBlock block = blockRepository.findById(thread.getUserId())
        .orElseGet(() -> FeedbackBlock.builder().userId(thread.getUserId()).build());
    block.setReason(reason);
    block.setBlockedUntil(until);
    block.setCreatedAt(OffsetDateTime.now());
    blockRepository.save(block);
    return toDetail(thread);
  }

  @Transactional
  public AdminFeedbackThread unblockAuthor(long threadId) {
    FeedbackThread thread = thread(threadId);
    blockRepository.deleteById(thread.getUserId());
    return toDetail(thread);
  }

  /** Platné blokace — jediná cesta k blokaci, jejíž autor už nemá žádné vlákno. */
  @Transactional(readOnly = true)
  public List<AdminFeedbackBlock> activeBlocks() {
    return blockRepository.findActive(OffsetDateTime.now()).stream()
        .map(b -> new AdminFeedbackBlock(b.getBlockId(), pseudonymizer.pseudonymOf(b.getUserId()), b.getReason(),
            b.getBlockedUntil(), b.getCreatedAt()))
        .toList();
  }

  /** Zrušení blokace podle jejího id; false = taková blokace už neexistuje (zrušená nebo prošlá a smazaná). */
  @Transactional
  public boolean removeBlock(long blockId) {
    return blockRepository.deleteByBlockId(blockId) > 0;
  }

  @Transactional(readOnly = true)
  public FeedbackRatingPage ratings(Integer first, Integer offset) {
    int limit = clamp(first == null ? 20 : first, 1, MAX_FIRST);
    int off = clamp(offset == null ? 0 : offset, 0, MAX_OFFSET);
    List<FeedbackRatingItem> items = ratingRepository.findPage(limit, off).stream()
        .map(r -> new FeedbackRatingItem(r.getId(), r.getValue(), r.getComment(), r.getClientKind(),
            r.getAppVersion(), r.getCreatedAt()))
        .toList();
    long total = ratingRepository.count();
    return new FeedbackRatingPage(items, (int) total, off + items.size() < total,
        (int) ratingRepository.countByValue(FeedbackRatingValue.UP),
        (int) ratingRepository.countByValue(FeedbackRatingValue.DOWN));
  }

  private FeedbackThread thread(long threadId) {
    return threadRepository.findById(threadId)
        .orElseThrow(() -> new NotFoundException(ErrorCode.FEEDBACK_NOT_FOUND));
  }

  /** Vlákno se zámkem řádku pro operace, které mění jeho stav (viz {@code lockByIdAndUserId}). */
  private FeedbackThread lockedThread(long threadId) {
    return threadRepository.lockById(threadId)
        .orElseThrow(() -> new NotFoundException(ErrorCode.FEEDBACK_NOT_FOUND));
  }

  private AdminFeedbackThread toDetail(FeedbackThread thread) {
    List<AdminFeedbackMessage> messages = messageRepository.findByThreadIdOrderByCreatedAtAscIdAsc(thread.getId())
        .stream()
        .map(m -> new AdminFeedbackMessage(m.getId(), m.getAuthorKind(), m.getBody(), m.getCreatedAt(),
            m.isInternal(), m.getHiddenAt() != null))
        .toList();
    OffsetDateTime now = OffsetDateTime.now();
    FeedbackBlockInfo block = blockRepository.findById(thread.getUserId())
        .filter(b -> b.isActiveAt(now))
        .map(b -> new FeedbackBlockInfo(b.getReason(), b.getBlockedUntil(), b.getCreatedAt()))
        .orElse(null);
    return new AdminFeedbackThread(thread.getId(), thread.getType(), thread.getSubject(), thread.getStatus(),
        pseudonymizer.pseudonymOf(thread.getUserId()), thread.getCreatedAt(), thread.getLastActivityAt(),
        thread.getClosedAt(), toTechInfo(thread.getTechInfo()), messages, block);
  }
}
