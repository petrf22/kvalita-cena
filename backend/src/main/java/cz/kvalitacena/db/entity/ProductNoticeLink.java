package cz.kvalitacena.db.entity;

import jakarta.persistence.*;
import lombok.*;
import org.springframework.data.domain.Persistable;

import java.math.BigDecimal;
import java.time.OffsetDateTime;

/**
 * Vazba upozornění na zboží a/nebo řetězec (core.product_notice_link, docs/upozorneni.md,
 * „Vazby"). Jen řetězec = problém řetězce bez konkrétního zboží. {@code lotText} je šarže/datum
 * minimální trvanlivosti přesně podle zdroje.
 */
@Entity
@Table(name = "product_notice_link", schema = "core")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProductNoticeLink implements Persistable<Long> {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "notice_id", nullable = false)
  private Long noticeId;

  @Column(name = "product_id")
  private Long productId;

  @Column(name = "chain_id")
  private Long chainId;

  @Column(name = "lot_text", length = 300)
  private String lotText;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false, length = 10)
  private NoticeLinkStatus status;

  /** Jistota od agenta (0–1) — jen pro moderátora, ruční vazba ji nemá. */
  @Column(name = "confidence", precision = 3, scale = 2)
  private BigDecimal confidence;

  /** Zdůvodnění vazby od agenta — jen pro moderátora. */
  @Column(name = "reason", length = 500)
  private String reason;

  /** Jak vazba vznikla — automaticky smí být CONFIRMED jen {@link NoticeMatchMethod#EAN_EXACT}. */
  @Enumerated(EnumType.STRING)
  @Column(name = "match_method", length = 12)
  private NoticeMatchMethod matchMethod;

  /**
   * Kdy vazba přešla na CONFIRMED — „Týká se tvého zboží" počítá novost od novějšího z tohoto
   * okamžiku a zveřejnění nálezu (pozdě potvrzená vazba jinak nikoho neupozorní). Nastavuje se
   * samo při zápisu ({@link #stampConfirmation}); kdo vazbu znovu vytváří (editor moderátora),
   * přenese původní hodnotu, ať se znovu uložená vazba netváří jako nová.
   */
  @Column(name = "confirmed_at")
  private OffsetDateTime confirmedAt;

  @PrePersist
  @PreUpdate
  void stampConfirmation() {
    if (status != NoticeLinkStatus.CONFIRMED) {
      confirmedAt = null;
    } else if (confirmedAt == null) {
      confirmedAt = OffsetDateTime.now();
    }
  }

  @Override
  public boolean isNew() {
    return id == null;
  }
}
