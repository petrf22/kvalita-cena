package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.ProductNoticeTranslation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface ProductNoticeTranslationRepository
    extends JpaRepository<ProductNoticeTranslation, ProductNoticeTranslation.Key> {

  List<ProductNoticeTranslation> findByNoticeIdIn(Collection<Long> noticeIds);

  @Modifying
  @Query("DELETE FROM ProductNoticeTranslation t WHERE t.noticeId = :noticeId")
  void deleteByNoticeId(@Param("noticeId") Long noticeId);
}
