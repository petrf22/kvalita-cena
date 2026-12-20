package cz.kvalitacena.db.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.OffsetDateTime;

/**
 * Blokace jen funkce zpětné vazby (ne celého účtu). {@code blockedUntil} NULL = bez konce;
 * prošlá blokace neplatí a retence ji smaže.
 */
@Entity
@Table(name = "feedback_block", schema = "core")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FeedbackBlock {

  @Id
  @Column(name = "user_id")
  private Long userId;

  // Neprůhledné id pro správce (seznam a zrušení blokace bez vlákna); plní ho databáze.
  @Column(name = "id", insertable = false, updatable = false)
  private Long blockId;

  @Column(name = "reason", nullable = false, length = 500)
  private String reason;

  @Column(name = "blocked_until", columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime blockedUntil;

  @Column(name = "created_at", nullable = false, columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime createdAt;

  @PrePersist
  protected void onCreate() {
    if (createdAt == null) createdAt = OffsetDateTime.now();
  }

  public boolean isActiveAt(OffsetDateTime now) {
    return blockedUntil == null || blockedUntil.isAfter(now);
  }
}
