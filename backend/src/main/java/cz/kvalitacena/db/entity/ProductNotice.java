package cz.kvalitacena.db.entity;

import jakarta.persistence.*;
import lombok.*;
import org.springframework.data.domain.Persistable;

import java.time.LocalDate;
import java.time.OffsetDateTime;

/**
 * Upozornění ke zboží (core.product_notice, docs/upozorneni.md) — stažení z prodeje, nález
 * úřadu, výsledek testu, ocenění. Text je vlastní (moderátor ho zveřejní vlastními slovy
 * s odkazem na zdroj). Vazby na zboží a řetězce jsou v {@link ProductNoticeLink}.
 */
@Entity
@Table(name = "product_notice", schema = "core")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ProductNotice implements Persistable<Long> {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Enumerated(EnumType.STRING)
  @Column(name = "kind", nullable = false, length = 20)
  private NoticeKind kind;

  @Enumerated(EnumType.STRING)
  @Column(name = "sentiment", nullable = false, length = 10)
  private NoticeSentiment sentiment;

  @Enumerated(EnumType.STRING)
  @Column(name = "severity", nullable = false, length = 10)
  private NoticeSeverity severity;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false, length = 10)
  private NoticeStatus status;

  @Enumerated(EnumType.STRING)
  @Column(name = "origin", nullable = false, length = 10)
  private NoticeOrigin origin;

  @Column(name = "lang", nullable = false, length = 5)
  private String lang;

  @Column(name = "country", nullable = false, length = 2)
  private String country;

  @Column(name = "title", nullable = false, length = 120)
  private String title;

  @Column(name = "body", nullable = false, length = 800)
  private String body;

  @Column(name = "source_url", length = 1000)
  private String sourceUrl;

  @Column(name = "source_name", length = 200)
  private String sourceName;

  @Column(name = "source_published_at")
  private LocalDate sourcePublishedAt;

  @Column(name = "valid_from", nullable = false)
  private LocalDate validFrom;

  @Column(name = "valid_until")
  private LocalDate validUntil;

  /** Poznámka agenta/moderátora k ověření — nikdy veřejná. */
  @Column(name = "moderator_note", length = 2000)
  private String moderatorNote;

  @Column(name = "created_at", nullable = false, columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime createdAt;

  @Column(name = "updated_at", nullable = false, columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime updatedAt;

  @Column(name = "published_at", columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime publishedAt;

  @Column(name = "published_by")
  private Long publishedBy;

  @Column(name = "withdrawn_at", columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime withdrawnAt;

  @Column(name = "withdraw_reason", length = 500)
  private String withdrawReason;

  /** Id zdroje agenta (sources.json, např. SAFETY_GATE) — s {@link #sourceKey} klíč idempotence. */
  @Column(name = "source", length = 50)
  private String source;

  /** Stabilní id položky ve zdroji (číslo alertu, URL) — jeden nález na položku zdroje. */
  @Column(name = "source_key", length = 200)
  private String sourceKey;

  /** Jazyk originální stránky zdroje — klient podle něj řekne, že si ji uživatel musí přeložit. */
  @Column(name = "source_lang", length = 5)
  private String sourceLang;

  /** Úřední zdroj — jen takový nález se smí zveřejnit a propojit automaticky (docs/ai.md). */
  @Column(name = "official", nullable = false)
  private boolean official;

  /** Zveřejnil ho agent bez moderátora (úřední zdroj) — moderátor ho může stáhnout. */
  @Column(name = "auto_published", nullable = false)
  private boolean autoPublished;

  /** Jistota extrakce od modelu (0–1) — jen pro moderátora. */
  @Column(name = "confidence", precision = 3, scale = 2)
  private java.math.BigDecimal confidence;

  /** Kořenová kategorie nálezu (filtr uživatele); null = ostatní. */
  @Column(name = "category_id")
  private Long categoryId;

  @Override
  public boolean isNew() {
    return id == null;
  }
}
