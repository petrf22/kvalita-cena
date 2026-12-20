package cz.kvalitacena.db.entity;

import jakarta.persistence.*;
import lombok.*;
import org.springframework.data.domain.Persistable;

import java.time.OffsetDateTime;

/** Anonymní 👍/👎 z nenápadné výzvy — záměrně bez vazby na uživatele. */
@Entity
@Table(name = "feedback_rating", schema = "core")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FeedbackRating implements Persistable<Long> {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Enumerated(EnumType.STRING)
  @Column(name = "value", nullable = false, length = 4)
  private FeedbackRatingValue value;

  @Column(name = "comment", length = 300)
  private String comment;

  @Enumerated(EnumType.STRING)
  @Column(name = "client_kind", nullable = false, length = 10)
  private ClientKind clientKind;

  @Column(name = "app_version", length = 30)
  private String appVersion;

  @Column(name = "created_at", nullable = false, columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime createdAt;

  @PrePersist
  protected void onCreate() {
    if (createdAt == null) createdAt = OffsetDateTime.now();
  }

  @Override
  public boolean isNew() {
    return id == null;
  }
}
