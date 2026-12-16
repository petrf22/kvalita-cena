package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.ProductNoticeSubject;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface ProductNoticeSubjectRepository extends JpaRepository<ProductNoticeSubject, Long> {

  List<ProductNoticeSubject> findByNoticeIdIn(Collection<Long> noticeIds);

  /** Nálezy, jejichž zdroj uvádí tenhle EAN — párování nově vzniklého zboží (C). */
  List<ProductNoticeSubject> findByGtin14In(Collection<String> gtins);
}
