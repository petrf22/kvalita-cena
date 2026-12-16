package cz.kvalitacena.db.entity;

import jakarta.persistence.*;
import lombok.*;

import java.io.Serializable;

/**
 * Krátké shrnutí nálezu v jednom jazyce appky (core.product_notice_i18n, vzor
 * core.category_i18n). Primární text je v {@link ProductNotice#getTitle()}/{@code body}/{@code lang};
 * výběr jazyka dělá {@code NoticeTextResolver}.
 */
@Entity
@Table(name = "product_notice_i18n", schema = "core")
@IdClass(ProductNoticeTranslation.Key.class)
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProductNoticeTranslation {

  @Id
  @Column(name = "notice_id", nullable = false)
  private Long noticeId;

  @Id
  @Column(name = "lang", nullable = false, length = 5)
  private String lang;

  @Column(name = "title", nullable = false, length = 120)
  private String title;

  @Column(name = "body", nullable = false, length = 800)
  private String body;

  /** Strojový překlad (agent) — moderátorova oprava ho přepne na false. */
  @Column(name = "machine_translated", nullable = false)
  private boolean machineTranslated;

  @Data
  @NoArgsConstructor
  @AllArgsConstructor
  public static class Key implements Serializable {
    private Long noticeId;
    private String lang;
  }
}
