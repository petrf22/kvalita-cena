package cz.kvalitacena.db.entity;

import jakarta.persistence.*;
import lombok.*;
import org.springframework.data.domain.Persistable;

import java.time.OffsetDateTime;

/** Zdroj akčních letáků řetězce — spravuje jen admin (docs/letaky.md, „Zdroje letáků"). */
@Entity
@Table(name = "leaflet_source", schema = "ai")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class LeafletSource implements Persistable<Long> {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @ManyToOne(fetch = FetchType.LAZY, optional = false)
  @JoinColumn(name = "chain_id", nullable = false)
  private RetailChain chain;

  @Column(name = "name", nullable = false, length = 120)
  private String name;

  @Enumerated(EnumType.STRING)
  @Column(name = "fetch_kind", nullable = false, length = 12)
  private LeafletFetchKind fetchKind;

  @Column(name = "url", nullable = false, length = 1000)
  private String url;

  @Column(name = "link_pattern", length = 500)
  private String linkPattern;

  /** Hostitelé mimo doménu zdroje (CDN), oddělení čárkou — tools/letaky/fetch.py. */
  @Column(name = "allowed_hosts", length = 1000)
  private String allowedHosts;

  @Column(name = "enabled", nullable = false)
  @Builder.Default
  private boolean enabled = false;

  @Column(name = "check_interval_hours", nullable = false)
  @Builder.Default
  private int checkIntervalHours = 24;

  @Column(name = "last_checked_at", columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime lastCheckedAt;

  @Column(name = "last_error", length = 500)
  private String lastError;

  @Column(name = "terms_note", length = 1000)
  private String termsNote;

  @Column(name = "created_at", nullable = false, columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime createdAt;

  @Column(name = "updated_at", nullable = false, columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime updatedAt;

  @PrePersist
  void onCreate() {
    createdAt = OffsetDateTime.now();
    updatedAt = createdAt;
  }

  @PreUpdate
  void onUpdate() {
    updatedAt = OffsetDateTime.now();
  }

  @Override
  public boolean isNew() {
    return id == null;
  }
}
