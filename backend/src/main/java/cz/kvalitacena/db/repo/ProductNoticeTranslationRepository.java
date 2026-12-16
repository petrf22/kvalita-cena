package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.ProductNoticeTranslation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface ProductNoticeTranslationRepository
    extends JpaRepository<ProductNoticeTranslation, ProductNoticeTranslation.Key> {

  List<ProductNoticeTranslation> findByNoticeIdIn(Collection<Long> noticeIds);
}
