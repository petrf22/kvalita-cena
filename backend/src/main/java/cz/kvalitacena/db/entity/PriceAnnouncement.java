package cz.kvalitacena.db.entity;

import jakarta.persistence.*;
import lombok.*;
import org.springframework.data.domain.Persistable;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * Akční cena oznámená obchodem (leták) s platností od–do — NENÍ to observace a do agg.* nikdy
 * nevstupuje (docs/letaky.md, „Zásady"). {@code unitPrice} je GENERATED sloupec ze snapshotu
 * {@code netContentBase}, stejně jako u {@link PriceObservation}.
 */
@Entity
@Table(name = "price_announcement", schema = "core")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class PriceAnnouncement implements Persistable<Long> {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "product_id", nullable = false)
  private Product product;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "chain_id", nullable = false)
  private RetailChain chain;

  @Column(name = "store_id")
  private Long storeId;

  @Column(name = "price_amount", nullable = false, precision = 10, scale = 2)
  private BigDecimal priceAmount;

  @Column(name = "currency", nullable = false, length = 3)
  private String currency;

  @Enumerated(EnumType.STRING)
  @Column(name = "price_kind", nullable = false, length = 12)
  private PriceKind priceKind;

  @Enumerated(EnumType.STRING)
  @Column(name = "quantity_basis", nullable = false, length = 12)
  @Builder.Default
  private QuantityBasis quantityBasis = QuantityBasis.PACKAGE;

  @Column(name = "multibuy_qty")
  private Integer multibuyQty;

  @Column(name = "multibuy_total", precision = 10, scale = 2)
  private BigDecimal multibuyTotal;

  @Column(name = "regular_price", precision = 10, scale = 2)
  private BigDecimal regularPrice;

  @Column(name = "net_content_base", nullable = false, precision = 12, scale = 6)
  private BigDecimal netContentBase;

  @Column(name = "unit_price", insertable = false, updatable = false, precision = 12, scale = 4)
  private BigDecimal unitPrice;

  @Column(name = "valid_from", nullable = false)
  private LocalDate validFrom;

  @Column(name = "valid_to", nullable = false)
  private LocalDate validTo;

  @Enumerated(EnumType.STRING)
  @Column(name = "origin", nullable = false, length = 10)
  @Builder.Default
  private AnnouncementOrigin origin = AnnouncementOrigin.LEAFLET;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false, length = 10)
  @Builder.Default
  private AnnouncementStatus status = AnnouncementStatus.ACTIVE;

  @Column(name = "withdrawn_reason", length = 500)
  private String withdrawnReason;

  @Column(name = "withdrawn_at", columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime withdrawnAt;

  @Column(name = "created_at", nullable = false, columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime createdAt;

  @PrePersist
  void onCreate() {
    createdAt = OffsetDateTime.now();
  }

  @Override
  public boolean isNew() {
    return id == null;
  }
}
