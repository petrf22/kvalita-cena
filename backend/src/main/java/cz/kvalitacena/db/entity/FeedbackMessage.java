package cz.kvalitacena.db.entity;

import jakarta.persistence.*;
import lombok.*;
import org.springframework.data.domain.Persistable;

import java.time.OffsetDateTime;

/**
 * Zpráva ve vlákně zpětné vazby. {@code internal} = interní poznámka správce, uživateli se nikdy
 * nevrací; {@code hiddenAt} = zprávu skryl správce (moderace), uživateli se taky nevrací.
 */
@Entity
@Table(name = "feedback_message", schema = "core")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FeedbackMessage implements Persistable<Long> {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "thread_id", nullable = false)
  private Long threadId;

  @Enumerated(EnumType.STRING)
  @Column(name = "author_kind", nullable = false, length = 5)
  private FeedbackAuthorKind authorKind;

  @Column(name = "internal", nullable = false)
  @Builder.Default
  private boolean internal = false;

  @Column(name = "body", nullable = false, columnDefinition = "TEXT")
  private String body;

  @Column(name = "created_at", nullable = false, columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime createdAt;

  @Column(name = "hidden_at", columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime hiddenAt;

  @PrePersist
  protected void onCreate() {
    if (createdAt == null) createdAt = OffsetDateTime.now();
  }

  @Override
  public boolean isNew() {
    return id == null;
  }
}
