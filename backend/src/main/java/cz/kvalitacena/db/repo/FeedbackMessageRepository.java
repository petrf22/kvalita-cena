package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.FeedbackMessage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;

public interface FeedbackMessageRepository extends JpaRepository<FeedbackMessage, Long> {

  List<FeedbackMessage> findByThreadIdOrderByCreatedAtAscIdAsc(Long threadId);

  /** Co smí vidět uživatel: bez interních poznámek a bez skrytých zpráv. */
  @Query(value = "SELECT * FROM core.feedback_message m WHERE m.thread_id = :threadId "
      + "AND NOT m.internal AND m.hidden_at IS NULL ORDER BY m.created_at, m.id", nativeQuery = true)
  List<FeedbackMessage> findVisibleToUser(@Param("threadId") Long threadId);

  /** Totéž pro víc vláken naráz — GDPR export ({@code AccountService.exportData}). */
  @Query(value = "SELECT * FROM core.feedback_message m WHERE m.thread_id IN (:threadIds) "
      + "AND NOT m.internal AND m.hidden_at IS NULL ORDER BY m.created_at, m.id", nativeQuery = true)
  List<FeedbackMessage> findVisibleToUserIn(@Param("threadIds") Collection<Long> threadIds);

  /**
   * Nepřečtené odpovědi správce pro uživatele, po vláknech: [thread_id, počet]. Interní poznámky
   * a skryté zprávy se nepočítají — uživatel by viděl odznak bez zprávy.
   */
  @Query(value = "SELECT m.thread_id, count(*) FROM core.feedback_message m "
      + "JOIN core.feedback_thread t ON t.id = m.thread_id "
      + "WHERE m.thread_id IN (:threadIds) AND m.author_kind = 'ADMIN' AND NOT m.internal "
      + "AND m.hidden_at IS NULL "
      + "AND m.created_at > COALESCE(t.user_last_read_at, '-infinity'::timestamptz) "
      + "GROUP BY m.thread_id", nativeQuery = true)
  List<Object[]> countUnreadForUser(@Param("threadIds") Collection<Long> threadIds);

  @Query(value = "SELECT count(*) FROM core.feedback_message m "
      + "JOIN core.feedback_thread t ON t.id = m.thread_id "
      + "WHERE t.user_id = :userId AND m.author_kind = 'ADMIN' AND NOT m.internal AND m.hidden_at IS NULL "
      + "AND m.created_at > COALESCE(t.user_last_read_at, '-infinity'::timestamptz)", nativeQuery = true)
  long countUnreadTotalForUser(@Param("userId") Long userId);

  /** Nepřečtené zprávy uživatelů pro správce, po vláknech: [thread_id, počet]. */
  @Query(value = "SELECT m.thread_id, count(*) FROM core.feedback_message m "
      + "JOIN core.feedback_thread t ON t.id = m.thread_id "
      + "WHERE m.thread_id IN (:threadIds) AND m.author_kind = 'USER' "
      + "AND m.created_at > COALESCE(t.admin_last_read_at, '-infinity'::timestamptz) "
      + "GROUP BY m.thread_id", nativeQuery = true)
  List<Object[]> countUnreadForAdmin(@Param("threadIds") Collection<Long> threadIds);

  @Query(value = "SELECT count(*) FROM core.feedback_message m "
      + "JOIN core.feedback_thread t ON t.id = m.thread_id "
      + "WHERE m.author_kind = 'USER' "
      + "AND m.created_at > COALESCE(t.admin_last_read_at, '-infinity'::timestamptz)", nativeQuery = true)
  long countUnreadTotalForAdmin();

  /**
   * Označí zprávy uživatelů, které ještě nebyly v žádném souhrnu, a vrátí jeden řádek
   * [počet zpráv, počet nových vláken]. UPDATE vidí jen commitnuté řádky, takže zpráva, která se
   * commitne až po něm, zůstane neoznačená a spadne do dalšího souhrnu. Nové vlákno = vlákno, které
   * před tímhle během nemělo žádnou označenou zprávu (hlavní dotaz vidí stav před UPDATE).
   */
  @Transactional
  @Query(value = "WITH marked AS (UPDATE core.feedback_message SET digested_at = :mark "
      + "WHERE author_kind = 'USER' AND digested_at IS NULL RETURNING thread_id) "
      + "SELECT count(*), count(DISTINCT m.thread_id) FILTER (WHERE NOT EXISTS ("
      + "SELECT 1 FROM core.feedback_message o WHERE o.thread_id = m.thread_id "
      + "AND o.author_kind = 'USER' AND o.digested_at IS NOT NULL)) FROM marked m", nativeQuery = true)
  List<Object[]> markUndigested(@Param("mark") OffsetDateTime mark);

  /** Vrátí značku po neúspěšném odeslání souhrnu — zprávy spadnou do dalšího běhu. */
  @Modifying
  @Transactional
  @Query(value = "UPDATE core.feedback_message SET digested_at = NULL WHERE digested_at = :mark",
      nativeQuery = true)
  int unmarkDigested(@Param("mark") OffsetDateTime mark);
}
