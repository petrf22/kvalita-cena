package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.LeafletItem;
import cz.kvalitacena.db.entity.LeafletItemStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface LeafletItemRepository extends JpaRepository<LeafletItem, Long> {

  List<LeafletItem> findByLeafletIdOrderByPageNoAscSeqAsc(Long leafletId);

  long countByLeafletIdAndStatus(Long leafletId, LeafletItemStatus status);

  long countByLeafletId(Long leafletId);

  @Query("SELECT COALESCE(MAX(i.seq), 0) FROM LeafletItem i WHERE i.leafletId = :leafletId")
  int maxSeq(@Param("leafletId") Long leafletId);

  @Modifying
  @Query("DELETE FROM LeafletItem i WHERE i.leafletId = :leafletId")
  void deleteByLeafletId(@Param("leafletId") Long leafletId);

  /** Počty položek po letácích a stavech pro seznam letáků — [leafletId, status, count]. */
  @Query("""
      SELECT i.leafletId, i.status, COUNT(i) FROM LeafletItem i
      WHERE i.leafletId IN :ids GROUP BY i.leafletId, i.status
      """)
  List<Object[]> countByLeafletIdsGrouped(@Param("ids") Collection<Long> ids);

  /**
   * Kandidáti ze zboží katalogu k názvu z letáku (docs/letaky.md): globální zboží a bezkódové
   * položky TOHO řetězce, podobnost přes primární název, překlady a název z OFF. Označení
   * z účtenek (core.product_store_label) záměrně ne — zkratky pokladny a marketingové názvy
   * z letáku jsou jiný slovník (docs/rozvoj.md, „Mapování…", otevřené otázky). Vrací
   * [product_id, score]. Hodnoty z OFF se jen porovnávají, nikam se nekopírují.
   */
  @Query(value = """
      WITH hits AS (
        SELECT p.id AS product_id,
               GREATEST(similarity(core.norm_text(p.name), core.norm_text(:name)),
                        word_similarity(core.norm_text(:name), core.norm_text(p.name))) AS score
        FROM core.product p
        WHERE p.status IN ('ACTIVE', 'DRAFT') AND p.name IS NOT NULL
          AND (p.catalog_scope IN ('GLOBAL', 'LEGACY_GLOBAL')
            OR (p.catalog_scope = 'CHAIN' AND p.scope_chain_id = :chainId))
          AND (core.norm_text(p.name) % core.norm_text(:name) OR core.norm_text(:name) <% core.norm_text(p.name))
        UNION ALL
        SELECT pn.product_id,
               GREATEST(similarity(core.norm_text(pn.name), core.norm_text(:name)),
                        word_similarity(core.norm_text(:name), core.norm_text(pn.name)))
        FROM core.product_name pn JOIN core.product p ON p.id = pn.product_id
        WHERE p.status IN ('ACTIVE', 'DRAFT')
          AND (p.catalog_scope IN ('GLOBAL', 'LEGACY_GLOBAL')
            OR (p.catalog_scope = 'CHAIN' AND p.scope_chain_id = :chainId))
          AND (core.norm_text(pn.name) % core.norm_text(:name) OR core.norm_text(:name) <% core.norm_text(pn.name))
        UNION ALL
        SELECT op_p.id,
               GREATEST(similarity(core.norm_text(op.product_name), core.norm_text(:name)),
                        word_similarity(core.norm_text(:name), core.norm_text(op.product_name)))
        FROM off.product op
        JOIN core.product_code pc ON pc.code = op.gtin AND pc.code_type = 'GTIN'
        JOIN core.product op_p ON op_p.id = pc.product_id
        WHERE op.fetch_status = 'FOUND' AND op.product_name IS NOT NULL
          AND op_p.status IN ('ACTIVE', 'DRAFT') AND op_p.catalog_scope IN ('GLOBAL', 'LEGACY_GLOBAL')
          AND (core.norm_text(op.product_name) % core.norm_text(:name) OR core.norm_text(:name) <% core.norm_text(op.product_name))
      )
      SELECT product_id, MAX(score) AS score FROM hits
      WHERE score >= :threshold
      GROUP BY product_id
      ORDER BY MAX(score) DESC, product_id
      LIMIT :limit
      """, nativeQuery = true)
  List<Object[]> findCandidates(@Param("name") String name, @Param("chainId") Long chainId,
      @Param("threshold") double threshold, @Param("limit") int limit);
}
