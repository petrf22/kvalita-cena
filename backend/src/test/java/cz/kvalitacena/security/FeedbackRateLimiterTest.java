package cz.kvalitacena.security;

import cz.kvalitacena.config.FeedbackProperties;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * {@link FeedbackRateLimiter} — denní stropy zpětné vazby jen na uživatele (žádná IP), nové
 * vlákno počítá i do stropu zpráv; anonymní hodnocení má globální hodinový strop.
 */
class FeedbackRateLimiterTest {

  private FeedbackProperties properties;
  private FeedbackRateLimiter limiter;

  @BeforeEach
  void setUp() {
    properties = new FeedbackProperties();
    properties.setMaxThreadsPerDay(2);
    properties.setMaxMessagesPerDay(3);
    properties.setMaxRatingsPerDayPerUser(1);
    properties.setMaxAnonymousRatingsPerHour(2);
    limiter = new FeedbackRateLimiter(properties);
  }

  @Test
  void threadsAreLimitedPerUser() {
    assertThat(limiter.tryAcquireThread(1L)).isTrue();
    assertThat(limiter.tryAcquireThread(1L)).isTrue();
    assertThat(limiter.tryAcquireThread(1L)).isFalse();
    // Jiný uživatel má vlastní čítač.
    assertThat(limiter.tryAcquireThread(2L)).isTrue();
  }

  @Test
  void concurrentRequestsNeverExceedTheLimit() throws Exception {
    int callers = 64;
    java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(16);
    java.util.concurrent.CountDownLatch start = new java.util.concurrent.CountDownLatch(1);
    java.util.List<java.util.concurrent.Future<Boolean>> results = new java.util.ArrayList<>();
    for (int i = 0; i < callers; i++) {
      results.add(pool.submit(() -> {
        start.await();
        return limiter.tryAcquireThread(7L);
      }));
    }
    start.countDown();
    int granted = 0;
    for (var result : results) {
      if (result.get()) granted++;
    }
    pool.shutdown();
    assertThat(granted).isEqualTo(2);
    // Odmítnuté pokusy nečerpaly ani strop zpráv: 2 vlákna = 2 zprávy, třetí zpráva ještě projde.
    assertThat(limiter.tryAcquireMessage(7L)).isTrue();
    assertThat(limiter.tryAcquireMessage(7L)).isFalse();
  }

  @Test
  void newThreadCountsTowardsMessageLimit() {
    assertThat(limiter.tryAcquireThread(1L)).isTrue();
    assertThat(limiter.tryAcquireMessage(1L)).isTrue();
    assertThat(limiter.tryAcquireMessage(1L)).isTrue();
    assertThat(limiter.tryAcquireMessage(1L)).isFalse();
    // Vyčerpaný strop zpráv zablokuje i nové vlákno, ačkoli strop vláken ještě zbývá.
    assertThat(limiter.tryAcquireThread(1L)).isFalse();
  }

  @Test
  void rejectedThreadDoesNotConsumeQuota() {
    properties.setMaxMessagesPerDay(1);
    assertThat(limiter.tryAcquireThread(1L)).isTrue();
    assertThat(limiter.tryAcquireThread(1L)).isFalse();
    properties.setMaxMessagesPerDay(10);
    // Odmítnuté volání nesmělo započítat vlákno — druhé vlákno (strop 2) pořád projde.
    assertThat(limiter.tryAcquireThread(1L)).isTrue();
  }

  @Test
  void ratingsHaveUserAndGlobalAnonymousLimits() {
    assertThat(limiter.tryAcquireRating(1L)).isTrue();
    assertThat(limiter.tryAcquireRating(1L)).isFalse();
    assertThat(limiter.tryAcquireRating(null)).isTrue();
    assertThat(limiter.tryAcquireRating(null)).isTrue();
    assertThat(limiter.tryAcquireRating(null)).isFalse();
  }
}
