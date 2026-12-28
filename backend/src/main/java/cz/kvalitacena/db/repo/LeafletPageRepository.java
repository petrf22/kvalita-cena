package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.LeafletPage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

public interface LeafletPageRepository extends JpaRepository<LeafletPage, Long> {

  List<LeafletPage> findByLeafletIdOrderByPageNoAsc(Long leafletId);

  Optional<LeafletPage> findByLeafletIdAndPageNo(Long leafletId, int pageNo);

  // --- přečtení stránek modelem (ai.leaflet_page_reading, docs/letaky.md, „Co se čte jen jednou")

  /** Uložená přečtení ke stránkám letáku — [page_no, model, data jako text]. */
  @Query(value = """
      SELECT p.page_no, r.model, CAST(r.data AS text)
      FROM ai.leaflet_page p JOIN ai.leaflet_page_reading r ON r.image_sha256 = p.image_sha256
      WHERE p.leaflet_id = :leafletId
      ORDER BY p.page_no
      """, nativeQuery = true)
  List<Object[]> findReadings(@Param("leafletId") Long leafletId);

  @Modifying
  @Query(value = """
      UPDATE ai.leaflet_page_reading SET last_used_at = :now
      WHERE image_sha256 IN (SELECT image_sha256 FROM ai.leaflet_page WHERE leaflet_id = :leafletId)
      """, nativeQuery = true)
  void touchReadings(@Param("leafletId") Long leafletId, @Param("now") OffsetDateTime now);

  @Modifying
  @Query(value = """
      INSERT INTO ai.leaflet_page_reading (image_sha256, model, data)
      VALUES (:sha, :model, CAST(:data AS jsonb))
      ON CONFLICT (image_sha256) DO NOTHING
      """, nativeQuery = true)
  void insertReading(@Param("sha") String sha, @Param("model") String model, @Param("data") String data);

  /** Jen za přečtení, které agent odmítl jako nepoužitelné; jinak platí první zápis. */
  @Modifying
  @Query(value = """
      INSERT INTO ai.leaflet_page_reading (image_sha256, model, data)
      VALUES (:sha, :model, CAST(:data AS jsonb))
      ON CONFLICT (image_sha256) DO UPDATE
        SET model = EXCLUDED.model, data = EXCLUDED.data, created_at = now(), last_used_at = now()
      """, nativeQuery = true)
  void replaceReading(@Param("sha") String sha, @Param("model") String model, @Param("data") String data);

  @Modifying
  @Query(value = """
      DELETE FROM ai.leaflet_page_reading
      WHERE image_sha256 IN (SELECT image_sha256 FROM ai.leaflet_page WHERE leaflet_id = :leafletId)
      """, nativeQuery = true)
  void deleteReadings(@Param("leafletId") Long leafletId);

  @Modifying
  @Query(value = "DELETE FROM ai.leaflet_page_reading WHERE last_used_at < :before", nativeQuery = true)
  int deleteReadingsUnusedSince(@Param("before") OffsetDateTime before);
}
