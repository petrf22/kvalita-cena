package cz.kvalitacena.db.entity;

import jakarta.persistence.*;
import lombok.*;
import org.springframework.data.domain.Persistable;

/**
 * Zboží tak, jak ho identifikuje zdroj nálezu (core.product_notice_subject) — EAN, značka,
 * model, název, šarže. Existuje nezávisle na katalogu: podle něj se nález spáruje i se zbožím,
 * které vznikne až později ({@code NoticeMatchingService.matchProduct}).
 */
@Entity
@Table(name = "product_notice_subject", schema = "core")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProductNoticeSubject implements Persistable<Long> {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "notice_id", nullable = false)
  private Long noticeId;

  /** EAN normalizovaný na GTIN-14 — jen ověřený (strukturované pole nebo doslova v textu zdroje). */
  @Column(name = "gtin14", length = 14)
  private String gtin14;

  @Column(name = "name", length = 300)
  private String name;

  @Column(name = "brand", length = 200)
  private String brand;

  @Column(name = "model", length = 200)
  private String model;

  @Column(name = "lot_text", length = 4000)
  private String lotText;

  @Override
  public boolean isNew() {
    return id == null;
  }
}
