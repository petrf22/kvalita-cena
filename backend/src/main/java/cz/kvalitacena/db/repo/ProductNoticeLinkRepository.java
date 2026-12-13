package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.NoticeLinkStatus;
import cz.kvalitacena.db.entity.ProductNoticeLink;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface ProductNoticeLinkRepository extends JpaRepository<ProductNoticeLink, Long> {

  List<ProductNoticeLink> findByNoticeIdInOrderByIdAsc(Collection<Long> noticeIds);

  @Modifying
  @Query("DELETE FROM ProductNoticeLink l WHERE l.noticeId = :noticeId")
  void deleteByNoticeId(@Param("noticeId") Long noticeId);

  @Modifying
  @Query("DELETE FROM ProductNoticeLink l WHERE l.noticeId = :noticeId AND l.status = :status")
  void deleteByNoticeIdAndStatus(@Param("noticeId") Long noticeId, @Param("status") NoticeLinkStatus status);

  long countByNoticeIdAndStatus(Long noticeId, NoticeLinkStatus status);
}
