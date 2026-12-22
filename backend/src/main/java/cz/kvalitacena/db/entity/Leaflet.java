package cz.kvalitacena.db.entity;

import jakarta.persistence.*;
import lombok.*;
import org.springframework.data.domain.Persistable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * Akční leták ke zpracování a schválení (schéma {@code ai}, docs/letaky.md). Návrh modelu
 * i potvrzené hodnoty moderátora jsou tady, mimo core — do core jde až schválené oznámení
 * ({@link PriceAnnouncement}).
 */
@Entity
@Table(name = "leaflet", schema = "ai")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Leaflet implements Persistable<Long> {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "source_id")
  private LeafletSource source;

  @ManyToOne(fetch = FetchType.LAZY)
  @JoinColumn(name = "chain_id")
  private RetailChain chain;

  /** Země zvolená při ručním nahrání — platí, dokud leták nemá řetězec. */
  @Column(name = "country", length = 2)
  private String country;

  @Column(name = "uploaded_by_user_id")
  private Long uploadedByUserId;

  @Column(name = "file_sha256", nullable = false, length = 64)
  private String fileSha256;

  @Column(name = "file_storage_key", length = 200)
  private String fileStorageKey;

  @Column(name = "file_content_type", nullable = false, length = 50)
  private String fileContentType;

  @Column(name = "original_name", length = 300)
  private String originalName;

  @Column(name = "original_url", length = 1000)
  private String originalUrl;

  @Column(name = "page_count", nullable = false)
  @Builder.Default
  private int pageCount = 0;

  @Column(name = "title", length = 200)
  private String title;

  @Column(name = "valid_from")
  private LocalDate validFrom;

  @Column(name = "valid_to")
  private LocalDate validTo;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false, length = 12)
  @Builder.Default
  private LeafletStatus status = LeafletStatus.QUEUED;

  @Column(name = "enqueued_at", nullable = false, columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime enqueuedAt;

  @Column(name = "leased_at", columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime leasedAt;

  @Column(name = "lease_until", columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime leaseUntil;

  @Column(name = "attempts", nullable = false)
  @Builder.Default
  private Short attempts = 0;

  @Column(name = "processed_at", columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime processedAt;

  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "models", columnDefinition = "JSONB")
  private String models;

  @Column(name = "last_error", length = 500)
  private String lastError;

  @Column(name = "decided_by_user_id")
  private Long decidedByUserId;

  @Column(name = "decided_at", columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime decidedAt;

  @Column(name = "reject_reason", length = 500)
  private String rejectReason;

  @Column(name = "files_purged_at", columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime filesPurgedAt;

  @Column(name = "created_at", nullable = false, columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime createdAt;

  @PrePersist
  void onCreate() {
    createdAt = OffsetDateTime.now();
    if (enqueuedAt == null) {
      enqueuedAt = createdAt;
    }
  }

  @Override
  public boolean isNew() {
    return id == null;
  }
}
