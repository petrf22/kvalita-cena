package cz.kvalitacena.service;

import cz.kvalitacena.config.FeedbackProperties;
import cz.kvalitacena.db.repo.FeedbackBlockRepository;
import cz.kvalitacena.db.repo.FeedbackThreadRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;

/**
 * Retence zpětné vazby (docs/soukromi.md, „Zpětná vazba"): uzavřená vlákna se po
 * {@code app.feedback.retention-closed} smažou i se zprávami, prošlé blokace taky. Otevřená
 * vlákna se nemažou — konverzace ještě běží; uživatel je může smazat sám kdykoli.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class FeedbackRetentionService {

  private final FeedbackThreadRepository threadRepository;
  private final FeedbackBlockRepository blockRepository;
  private final FeedbackProperties properties;

  @Scheduled(cron = "@daily")
  @Transactional
  public void purge() {
    OffsetDateTime now = OffsetDateTime.now();
    int threads = threadRepository.deleteClosedBefore(now.minus(properties.getRetentionClosed()));
    int blocks = blockRepository.deleteExpired(now);
    if (threads > 0 || blocks > 0) {
      log.info("Retence zpětné vazby: smazáno {} uzavřených vláken, {} prošlých blokací", threads, blocks);
    }
  }
}
