package cz.kvalitacena.security;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import cz.kvalitacena.config.FeedbackProperties;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;

/**
 * Denní stropy zpětné vazby na UŽIVATELE (vlákna, zprávy, hodnocení) — stejný vzor jako
 * {@link OtpRateLimiter}/{@link CatalogRateLimiter} (in-memory Caffeine, přežije jen do restartu).
 * Vlákna jsou jen pro přihlášené, takže IP není potřeba a nepočítá se ani v paměti
 * (docs/soukromi.md, „Zpětná vazba"). Jedinou anonymní akcí je 👍/👎 z nenápadné výzvy — ta má
 * jen globální hodinový strop.
 *
 * <p>Okna jsou klouzavá od prvního zápisu ({@code expireAfterWrite}) — pro hrubou brzdu stačí.
 *
 * <p>Kontrola a čerpání jsou jedna atomická operace ({@code synchronized}): samostatné „zjisti, pak
 * přičti" by dvěma souběžným požadavkům pustilo poslední volné místo oběma. Založení vlákna čerpá
 * oba stropy naráz, nebo žádný. Provoz zpětné vazby je malý, jeden zámek nevadí.
 */
@Component
@RequiredArgsConstructor
public class FeedbackRateLimiter {

  private final FeedbackProperties feedbackProperties;

  private final Cache<Long, AtomicInteger> threadsDaily = dailyCache();
  private final Cache<Long, AtomicInteger> messagesDaily = dailyCache();
  private final Cache<Long, AtomicInteger> ratingsDaily = dailyCache();
  // Klíč = pořadové číslo hodiny od epochy, jeden čítač na okno.
  private final Cache<Long, AtomicInteger> anonymousRatingsHourly = Caffeine.newBuilder()
      .expireAfterWrite(Duration.ofHours(1))
      .build();

  /** Nové vlákno počítá do obou stropů (vlákna i zprávy) — první zpráva je taky zpráva. */
  public synchronized boolean tryAcquireThread(long userId) {
    if (peek(threadsDaily, userId) >= feedbackProperties.getMaxThreadsPerDay()
        || peek(messagesDaily, userId) >= feedbackProperties.getMaxMessagesPerDay()) {
      return false;
    }
    increment(threadsDaily, userId);
    increment(messagesDaily, userId);
    return true;
  }

  public synchronized boolean tryAcquireMessage(long userId) {
    if (peek(messagesDaily, userId) >= feedbackProperties.getMaxMessagesPerDay()) {
      return false;
    }
    increment(messagesDaily, userId);
    return true;
  }

  public synchronized boolean tryAcquireRating(Long userId) {
    if (userId != null) {
      if (peek(ratingsDaily, userId) >= feedbackProperties.getMaxRatingsPerDayPerUser()) return false;
      increment(ratingsDaily, userId);
      return true;
    }
    long hour = System.currentTimeMillis() / Duration.ofHours(1).toMillis();
    if (peek(anonymousRatingsHourly, hour) >= feedbackProperties.getMaxAnonymousRatingsPerHour()) return false;
    increment(anonymousRatingsHourly, hour);
    return true;
  }

  private static Cache<Long, AtomicInteger> dailyCache() {
    return Caffeine.newBuilder().expireAfterWrite(Duration.ofDays(1)).build();
  }

  private static <K> int peek(Cache<K, AtomicInteger> cache, K key) {
    AtomicInteger counter = cache.getIfPresent(key);
    return counter == null ? 0 : counter.get();
  }

  private static <K> void increment(Cache<K, AtomicInteger> cache, K key) {
    cache.get(key, k -> new AtomicInteger(0)).incrementAndGet();
  }
}
