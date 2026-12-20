package cz.kvalitacena.db.entity;

import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import org.springframework.data.domain.Persistable;

import java.time.OffsetDateTime;
import java.util.Map;

/**
 * Soukromé vlákno zpětné vazby mezi přihlášeným uživatelem a správcem (docs/soukromi.md,
 * „Zpětná vazba"). Vidí ho jen autor a správce; {@code userId} nikdy neopouští backend — správce
 * vidí jen pseudonym ({@code FeedbackPseudonymizer}).
 */
@Entity
@Table(name = "feedback_thread", schema = "core")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FeedbackThread implements Persistable<Long> {

  @Id
  @GeneratedValue(strategy = GenerationType.IDENTITY)
  private Long id;

  @Column(name = "user_id", nullable = false)
  private Long userId;

  @Enumerated(EnumType.STRING)
  @Column(name = "type", nullable = false, length = 10)
  private FeedbackThreadType type;

  @Column(name = "subject", nullable = false, length = 120)
  private String subject;

  @Enumerated(EnumType.STRING)
  @Column(name = "status", nullable = false, length = 10)
  private FeedbackThreadStatus status;

  // Jen appVersion/platform/os/locale a jen se souhlasem uživatele (zaškrtávátko v UI).
  @JdbcTypeCode(SqlTypes.JSON)
  @Column(name = "tech_info", columnDefinition = "JSONB")
  private Map<String, String> techInfo;

  @Column(name = "created_at", nullable = false, columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime createdAt;

  @Column(name = "last_activity_at", nullable = false, columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime lastActivityAt;

  @Column(name = "user_last_read_at", columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime userLastReadAt;

  @Column(name = "admin_last_read_at", columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime adminLastReadAt;

  @Column(name = "closed_at", columnDefinition = "TIMESTAMPTZ")
  private OffsetDateTime closedAt;

  @PrePersist
  protected void onCreate() {
    OffsetDateTime now = OffsetDateTime.now();
    if (createdAt == null) createdAt = now;
    if (lastActivityAt == null) lastActivityAt = now;
    if (status == null) status = FeedbackThreadStatus.NEW;
  }

  @Override
  public boolean isNew() {
    return id == null;
  }
}
