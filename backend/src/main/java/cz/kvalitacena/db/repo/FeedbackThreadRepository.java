package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.FeedbackThread;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

public interface FeedbackThreadRepository extends JpaRepository<FeedbackThread, Long> {

  /**
   * Jediný způsob, jak uživatelská cesta vlákno načte — cizí vlákno se chová jako neexistující
   * (FEEDBACK_NOT_FOUND), takže API neprozradí ani to, že takové id existuje.
   */
  Optional<FeedbackThread> findByIdAndUserId(Long id, Long userId);

  @Query(value = "SELECT * FROM core.feedback_thread t WHERE t.user_id = :userId "
      + "ORDER BY t.last_activity_at DESC, t.id DESC LIMIT :limit OFFSET :offset", nativeQuery = true)
  List<FeedbackThread> findPageByUser(@Param("userId") Long userId, @Param("limit") int limit,
      @Param("offset") int offset);

  long countByUserId(Long userId);

  List<FeedbackThread> findByUserIdOrderByCreatedAtAscIdAsc(Long userId);

  @Query(value = "SELECT * FROM core.feedback_thread t "
      + "WHERE (CAST(:type AS varchar) IS NULL OR t.type = CAST(:type AS varchar)) "
      + "AND (CAST(:status AS varchar) IS NULL OR t.status = CAST(:status AS varchar)) "
      + "ORDER BY t.last_activity_at DESC, t.id DESC LIMIT :limit OFFSET :offset", nativeQuery = true)
  List<FeedbackThread> findAdminPage(@Param("type") String type, @Param("status") String status,
      @Param("limit") int limit, @Param("offset") int offset);

  @Query(value = "SELECT count(*) FROM core.feedback_thread t "
      + "WHERE (CAST(:type AS varchar) IS NULL OR t.type = CAST(:type AS varchar)) "
      + "AND (CAST(:status AS varchar) IS NULL OR t.status = CAST(:status AS varchar))", nativeQuery = true)
  long countAdminPage(@Param("type") String type, @Param("status") String status);

  /** Počet nových vláken od daného okamžiku — souhrnný e-mail správci, nic víc. */
  long countByCreatedAtAfter(OffsetDateTime after);

  /** Retence: uzavřená vlákna starší než {@code before} (zprávy padnou přes ON DELETE CASCADE). */
  @Modifying
  @Query(value = "DELETE FROM core.feedback_thread WHERE status = 'CLOSED' AND closed_at < :before",
      nativeQuery = true)
  int deleteClosedBefore(@Param("before") OffsetDateTime before);
}
