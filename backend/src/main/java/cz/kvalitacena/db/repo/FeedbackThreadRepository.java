package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.FeedbackThread;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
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

  /**
   * Totéž se zámkem řádku ({@code SELECT … FOR UPDATE}) pro operace, které vlákno mění.
   * Uživatel a správce mění stejný řádek (stav, přečtení, uzavření) a Hibernate při uložení
   * přepisuje všechny sloupce — bez zámku by pozdější UPDATE vrátil starší stav nebo by odpověď
   * prošla souběžně s uzavřením. Zámek drží jen do konce krátké transakce.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("SELECT t FROM FeedbackThread t WHERE t.id = :id AND t.userId = :userId")
  Optional<FeedbackThread> lockByIdAndUserId(@Param("id") Long id, @Param("userId") Long userId);

  /** Správcovská varianta zámku — viz {@link #lockByIdAndUserId}. */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("SELECT t FROM FeedbackThread t WHERE t.id = :id")
  Optional<FeedbackThread> lockById(@Param("id") Long id);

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
