package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.FeedbackBlock;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;
import java.util.List;

public interface FeedbackBlockRepository extends JpaRepository<FeedbackBlock, Long> {

  /** Platné blokace pro správce, nejnovější první. */
  @Query(value = "SELECT * FROM core.feedback_block WHERE blocked_until IS NULL OR blocked_until > :now "
      + "ORDER BY created_at DESC, id DESC", nativeQuery = true)
  List<FeedbackBlock> findActive(@Param("now") OffsetDateTime now);

  @Modifying
  @Query(value = "DELETE FROM core.feedback_block WHERE id = :blockId", nativeQuery = true)
  int deleteByBlockId(@Param("blockId") long blockId);

  @Modifying
  @Query(value = "DELETE FROM core.feedback_block WHERE blocked_until IS NOT NULL AND blocked_until < :now",
      nativeQuery = true)
  int deleteExpired(@Param("now") OffsetDateTime now);
}
