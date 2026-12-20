package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.LeafletSource;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.List;

public interface LeafletSourceRepository extends JpaRepository<LeafletSource, Long> {

  @EntityGraph(attributePaths = "chain")
  @Query("SELECT s FROM LeafletSource s ORDER BY s.chain.name, s.name")
  List<LeafletSource> findAllOrdered();

  /** Zapnuté zdroje, u kterých uplynul interval od poslední kontroly (docs/letaky.md). */
  @Query(value = """
      SELECT * FROM ai.leaflet_source
      WHERE enabled AND (last_checked_at IS NULL
        OR last_checked_at + make_interval(hours => check_interval_hours) <= :now)
      ORDER BY last_checked_at NULLS FIRST, id
      """, nativeQuery = true)
  List<LeafletSource> findDue(@Param("now") OffsetDateTime now);
}
