package cz.kvalitacena.config;

import cz.kvalitacena.db.entity.NoticeKind;
import lombok.Data;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

import java.util.EnumMap;
import java.util.Map;

/**
 * Upozornění ke zboží (docs/upozorneni.md) — hodnoty jen v application.yml, zdůvodnění jen
 * v docs/upozorneni.md, „Druhy a sentiment" a „Vazby".
 */
@Component
@ConfigurationProperties(prefix = "app.notice")
@Data
public class NoticeProperties {
  /** Výchozí platnost podle druhu — jen předvyplnění, moderátor ji mění. */
  private Map<NoticeKind, Integer> defaultValidityDays = new EnumMap<>(NoticeKind.class);
  /** O kolik dní před valid_from smí být nákup na účtence, aby se upozornění ukázalo. */
  private int receiptLookbackDays;
  /** Strop návrhů od agenta za den — chyba v agentovi nesmí zaplavit frontu moderátora. */
  private int maxAgentDraftsPerDay;
  /** Nejdelší okno GET /api/agent/notices/recent. */
  private int recentMaxDays;
  /**
   * Kolikrát smí zpracování jedné položky ze zdroje selhat, než ji POST /items/seen přestane
   * vracet — chybná položka nesmí agenta zatěžovat donekonečna.
   */
  private int maxItemFailures;
  /**
   * Jak dlouho od prvního zápisu vrací GET /items/pending nezpracovanou položku — odložená
   * položka se zpracuje i po vypadnutí z RSS, ale ne donekonečna.
   */
  private int pendingMaxDays;
}
