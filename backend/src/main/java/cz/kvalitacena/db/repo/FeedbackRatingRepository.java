package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.FeedbackRating;
import cz.kvalitacena.db.entity.FeedbackRatingValue;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface FeedbackRatingRepository extends JpaRepository<FeedbackRating, Long> {

  @Query(value = "SELECT * FROM core.feedback_rating ORDER BY created_at DESC, id DESC "
      + "LIMIT :limit OFFSET :offset", nativeQuery = true)
  List<FeedbackRating> findPage(@Param("limit") int limit, @Param("offset") int offset);

  long countByValue(FeedbackRatingValue value);
}
