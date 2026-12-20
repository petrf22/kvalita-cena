package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.Leaflet;
import cz.kvalitacena.db.entity.LeafletStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

public interface LeafletRepository extends JpaRepository<Leaflet, Long> {

  Optional<Leaflet> findByFileSha256(String fileSha256);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("SELECT l FROM Leaflet l WHERE l.id = :id")
  Optional<Leaflet> findForUpdateById(@Param("id") Long id);

  /**
   * Dávka pro agenta: čekající letáky a ty, kterým vypršel lease (agent spadl uprostřed práce).
   * SKIP LOCKED kvůli případnému druhému agentovi — stejný vzor jako ai.receipt_job.
   */
  @Query(value = """
      SELECT * FROM ai.leaflet
      WHERE status = 'QUEUED' OR (status = 'PROCESSING' AND (lease_until IS NULL OR lease_until < :now))
      ORDER BY enqueued_at
      LIMIT :limit
      FOR UPDATE SKIP LOCKED
      """, nativeQuery = true)
  List<Leaflet> lockAvailable(@Param("now") OffsetDateTime now, @Param("limit") int limit);

  @Query("""
      SELECT l FROM Leaflet l LEFT JOIN FETCH l.chain
      WHERE (:status IS NULL OR l.status = :status)
      ORDER BY l.createdAt DESC, l.id DESC
      """)
  List<Leaflet> findPage(@Param("status") LeafletStatus status, Pageable pageable);

  @Query("SELECT COUNT(l) FROM Leaflet l WHERE (:status IS NULL OR l.status = :status)")
  long countByStatusOrAll(@Param("status") LeafletStatus status);

  /**
   * Letáky, kterým vypršela retence souborů (docs/letaky.md, „Zásady"): schválené po konci
   * platnosti, zamítnuté a selhané od vytvoření. Rozpracované (QUEUED/PROCESSING/RECOGNIZED)
   * se nemažou nikdy — moderátor je ještě potřebuje vidět.
   */
  @Query(value = """
      SELECT * FROM ai.leaflet
      WHERE files_purged_at IS NULL
        AND ((status = 'APPROVED' AND valid_to < :validBefore)
          OR (status IN ('REJECTED', 'FAILED') AND created_at < :createdBefore))
      ORDER BY id
      LIMIT :limit
      """, nativeQuery = true)
  List<Leaflet> findPurgeable(@Param("validBefore") LocalDate validBefore,
      @Param("createdBefore") OffsetDateTime createdBefore, @Param("limit") int limit);
}
