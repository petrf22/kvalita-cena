package cz.kvalitacena.config;

import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.time.Duration;

/**
 * Zpětná vazba jako soukromá vlákna uživatel ↔ správce (docs/soukromi.md, „Zpětná vazba").
 * Prahy patří sem, ne natvrdo do kódu (stejná konvence jako {@link ModerationProperties}).
 */
@Component
@ConfigurationProperties(prefix = "app.feedback")
@Data
public class FeedbackProperties {
  private int minSubjectLength = 3;
  private int maxSubjectLength = 120;
  /** Musí odpovídat CHECK {@code chk_feedback_message_body} (≤ 2000). */
  private int maxBodyLength = 2000;
  /** Denní strop nových vláken na uživatele. */
  private int maxThreadsPerDay = 5;
  /** Denní strop zpráv (nová vlákna i odpovědi) na uživatele. */
  private int maxMessagesPerDay = 30;
  private int maxRatingsPerDayPerUser = 3;
  /** Hodinový strop přes všechna anonymní hodnocení dohromady — bez IP, ta se neukládá ani nepočítá. */
  private int maxAnonymousRatingsPerHour = 60;
  private int maxRatingCommentLength = 300;
  /** Jak dlouho po uzavření se vlákno smaže ({@code FeedbackRetentionService}). */
  private Duration retentionClosed = Duration.ofDays(365);
  private String githubIssuesUrl;
  /** Kam chodí souhrn nových zpráv správci; prázdné = nic se neposílá. */
  private String notifyEmail;
  private Duration notifyInterval = Duration.ofHours(1);

  private Prompt prompt = new Prompt();

  /** Nenápadná výzva ke zpětné vazbě — stav drží klient lokálně, server dává jen prahy. */
  @Data
  public static class Prompt {
    /** Po kolika úspěšně uložených cenách se výzva ukáže. */
    private int afterUses = 5;
    /** Po kolika dnech od prvního spuštění se výzva ukáže. */
    private int afterDays = 14;
    /** O kolik dní „Teď ne" výzvu odloží. */
    private int snoozeDays = 30;
    /** Po kolika „Teď ne" se výzva už nikdy neukáže. */
    private int maxDismissals = 2;
  }
}
