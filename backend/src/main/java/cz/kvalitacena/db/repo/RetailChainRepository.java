package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.RetailChain;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface RetailChainRepository extends JpaRepository<RetailChain, Long> {

  /**
   * Našeptávač řetězců pro výběr (docs/retezce.md): hledá v názvu i dalších názvech bez ohledu na
   * diakritiku a velikost písmen ({@code core.norm_text}), přesná shoda první. Skryté, plánované
   * a zaniklé řetězce nenabízí ({@code ChainStatus.SELECTABLE}).
   */
  @Query(value = "SELECT * FROM core.retail_chain c WHERE c.country = :country "
      + "AND NOT c.hidden AND c.status IN ('ACTIVE', 'OWNERSHIP_CHANGE', 'CLOSING') "
      + "AND (:query IS NULL OR " + MATCHES + ") "
      + "ORDER BY " + RANK + ", c.name LIMIT :limit", nativeQuery = true)
  List<RetailChain> searchByText(@Param("query") String query, @Param("country") String country,
      @Param("limit") int limit);

  String MATCHES = "(core.norm_text(c.name) LIKE '%' || core.norm_text(:query) || '%' OR EXISTS ("
      + "SELECT 1 FROM unnest(c.aliases) a WHERE core.norm_text(a) LIKE '%' || core.norm_text(:query) || '%'))";

  String RANK = "CASE WHEN core.norm_text(c.name) = core.norm_text(:query) THEN 0 "
      + "WHEN EXISTS (SELECT 1 FROM unnest(c.aliases) a WHERE core.norm_text(a) = core.norm_text(:query)) THEN 1 "
      + "WHEN core.norm_text(c.name) LIKE core.norm_text(:query) || '%' THEN 2 ELSE 3 END";

  String ADMIN_FILTER = " FROM core.retail_chain c WHERE (:country IS NULL OR c.country = :country) "
      + "AND (:status IS NULL OR c.status = :status) "
      + "AND (CAST(:hidden AS BOOLEAN) IS NULL OR c.hidden = CAST(:hidden AS BOOLEAN)) "
      + "AND (:query IS NULL OR " + MATCHES + ")";

  /** Správa řetězců: všechny stavy včetně skrytých. */
  @Query(value = "SELECT c.*" + ADMIN_FILTER + " ORDER BY " + RANK + ", c.name, c.country, c.id "
      + "LIMIT :limit OFFSET :offset", nativeQuery = true)
  List<RetailChain> adminSearch(@Param("query") String query, @Param("country") String country,
      @Param("status") String status, @Param("hidden") Boolean hidden, @Param("limit") int limit,
      @Param("offset") int offset);

  @Query(value = "SELECT count(*)" + ADMIN_FILTER, nativeQuery = true)
  long adminCount(@Param("query") String query, @Param("country") String country,
      @Param("status") String status, @Param("hidden") Boolean hidden);

  @Query(value = "SELECT EXISTS (SELECT 1 FROM core.retail_chain c WHERE c.country = :country "
      + "AND core.norm_text(c.name) = core.norm_text(:name) AND c.id <> :exceptId)", nativeQuery = true)
  boolean nameTaken(@Param("country") String country, @Param("name") String name, @Param("exceptId") long exceptId);

  boolean existsByCountryAndSlug(String country, String slug);

  long countByExternalIdIn(Collection<String> externalIds);

  /** Zápisy do číselníku (import, správa) po jednom — do konce transakce. */
  @Query(value = "SELECT count(*) FROM (SELECT pg_advisory_xact_lock(hashtextextended('retail-chain', 0))) AS l",
      nativeQuery = true)
  long lockForWrite();
}
