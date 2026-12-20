package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.FeedbackBlock;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.OffsetDateTime;

public interface FeedbackBlockRepository extends JpaRepository<FeedbackBlock, Long> {

  @Modifying
  @Query(value = "DELETE FROM core.feedback_block WHERE blocked_until IS NOT NULL AND blocked_until < :now",
      nativeQuery = true)
  int deleteExpired(@Param("now") OffsetDateTime now);
}
