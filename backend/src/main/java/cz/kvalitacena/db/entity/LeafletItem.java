package cz.kvalitacena.db.entity;

import jakarta.persistence.*;
import lombok.*;
import org.springframework.data.domain.Persistable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * Rozpoznaná položka letáku — návrh modelu, který moderátor opraví a schválí (docs/letaky.md).
 * {@code productId} vyplňuje jen moderátor (nikdy výsledek modelu); kandidáty ze serveru nese
 * {@code candidates} jako JSON pole id zboží se skóre.
 */
@Entity
@Table(name = "leaflet_item", schema = "ai")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LeafletItem implements Persistable<Long> {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "leaflet_id", nullable = false)
  private Long leafletId;

  @Column(name = "page_no", nullable = false)
  private int pageNo;

  @Column(name = "seq", nullable = false)
  private int seq;

  @Column(name = "bbox_x", precision = 6, scale = 5)
  private BigDecimal bboxX;

  @Column(name = "bbox_y", precision = 6, scale = 5)
  private BigDecimal bboxY;

  @Column(name = "bbox_w", precision = 6, scale = 5)
  private BigDecimal bboxW;

  @Column(name = "bbox_h", precision = 6, scale = 5)
  private BigDecimal bboxH;

  @Column(name = "raw_text", length = 1000)
  private String rawText;

  @Column(name = "name", length = 200)
  private String name;

  @Column(name = "brand", length = 120)
  private String brand;

  @Column(name = "net_content_value", precision = 12, scale = 3)
  private BigDecimal netContentValue;

  @Enumerated(EnumType.STRING)
  @Column(name = "net_content_uom", length = 5)
  private NetContentUom netContentUom;

  @Column(name = "variable_weight", nullable = false)
  @Builder.Default
  private boolean variableWeight = false;

  /** Jen u váhového zboží: cena za kg ({@code PER_KG}), nebo za litr ({@code PER_L}). */
  @Enumerated(EnumType.STRING)
  @Column(name = "quantity_basis", length = 10)
  private QuantityBasis quantityBasis;

  @Column(name = "price_amount", precision = 10, scale = 2)
  private BigDecimal priceAmount;

  @Column(name = "regular_price", precision = 10, scale = 2)
  private BigDecimal regularPrice;

  @Enumerated(EnumType.STRING)
  @Column(name = "price_kind", nullable = false, length = 12)
  @Builder.Default
  private PriceKind priceKind = PriceKind.PROMO;

  @Column(name = "multibuy_qty")
  private Integer multibuyQty;

  @Column(name = "multibuy_total", precision = 10, scale = 2)
  private BigDecimal multibuyTotal;

  @Column(name = "valid_from")
  private LocalDate validFrom;

  @Column(name = "valid_to")
  private LocalDate validTo;

  @Column(name = "confidence", precision = 3, scale = 2)
  private BigDecimal confidence;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "candidates", columnDefinition = "JSONB")
  private String candidates;

  @Column(name = "product_id")
  private Long productId;

  @Column(name = "create_product", nullable = false)
  @Builder.Default
  private boolean createProduct = false;

  @Column(name = "category_id")
  private Long categoryId;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false, length = 10)
  @Builder.Default
  private LeafletItemStatus status = LeafletItemStatus.PENDING;

  @Column(name = "announcement_id")
  private Long announcementId;

  @Column(name = "edited_at", columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime editedAt;

  @Override
  public boolean isNew() {
    return id == null;
  }
}
