package cz.kvalitacena.db.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import org.springframework.data.domain.Persistable;

import java.time.OffsetDateTime;
import java.util.List;

/**
 * Řetězec v jedné zemi. Data plní import ({@code RetailChainImportService}, docs/retezce.md),
 * {@code hidden} a pole v {@code lockedFields} patří správci a import je nemění.
 */
@Entity
@Table(name = "retail_chain", schema = "core",
    uniqueConstraints = @UniqueConstraint(name = "uq_retail_chain_country_slug", columnNames = {"country", "slug"}))
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RetailChain implements Persistable<Long> {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "name", nullable = false, length = 120)
  private String name;

  @Column(name = "slug", nullable = false, length = 140)
  private String slug;

  @Enumerated(EnumType.STRING)
  @Column(name = "chain_type", nullable = false, length = 20)
  private ChainType chainType;

  @Column(name = "country", nullable = false, length = 2)
  @Builder.Default
  private String country = "CZ";

  @Column(name = "website", length = 300)
  private String website;

  /** Klíč ze souboru importu ({@code cz-lidl}); {@code null} = řetězec v souboru není. */
  @Column(name = "external_id", length = 60)
  private String externalId;

  /** Stejná hodnota = stejná značka napříč zeměmi. */
  @Column(name = "brand_key", length = 60)
  private String brandKey;

  @Enumerated(EnumType.STRING)
  @Column(name = "category", length = 30)
  private ChainCategory category;

  @Enumerated(EnumType.STRING)
  @Column(name = "format", length = 20)
  private ChainFormat format;

  @Column(name = "owner", length = 120)
  private String owner;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false, length = 20)
  @Builder.Default
  private ChainStatus status = ChainStatus.ACTIVE;

  /** {@code null} = nezjištěno, ne nula. */
  @Column(name = "store_count")
  private Integer storeCount;

  @Enumerated(EnumType.STRING)
  @Column(name = "store_count_qualifier", length = 10)
  private StoreCountQualifier storeCountQualifier;

  /** RRRR nebo RRRR-MM. */
  @Column(name = "store_count_as_of", length = 7)
  private String storeCountAsOf;

  @JdbcTypeCode(SqlTypes.ARRAY)
  @Column(name = "aliases", nullable = false, columnDefinition = "TEXT[]")
  @Builder.Default
  private List<String> aliases = List.of();

  /** Interní poznámka — veřejné API ji nevydává. */
  @Column(name = "note", columnDefinition = "TEXT")
  private String note;

  @Column(name = "verified", nullable = false)
  private boolean verified;

  @Column(name = "source_url", length = 500)
  private String sourceUrl;

  /** Skrytý správcem: výběr ho nenabízí, stávající vazby fungují dál. */
  @Column(name = "hidden", nullable = false)
  private boolean hidden;

  /** Názvy polí ({@code RetailChainFields}), která upravil správce. */
  @JdbcTypeCode(SqlTypes.ARRAY)
  @Column(name = "locked_fields", nullable = false, columnDefinition = "TEXT[]")
  @Builder.Default
  private List<String> lockedFields = List.of();

  /** Verze záznamu — správa podle ní pozná zastaralý formulář. */
  @Version
  @Column(name = "version", nullable = false)
  private int version;

  @Column(name = "updated_at", nullable = false, columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime updatedAt;

  @Column(name = "created_at", nullable = false, columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime createdAt;

  @PrePersist
  protected void onCreate() {
    createdAt = OffsetDateTime.now();
    updatedAt = createdAt;
  }

  @PreUpdate
  protected void onUpdate() {
    updatedAt = OffsetDateTime.now();
  }

  @Override
  public boolean isNew() {
    return id == null;
  }
}
