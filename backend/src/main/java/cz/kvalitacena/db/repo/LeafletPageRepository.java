package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.LeafletPage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface LeafletPageRepository extends JpaRepository<LeafletPage, Long> {

  List<LeafletPage> findByLeafletIdOrderByPageNoAsc(Long leafletId);

  Optional<LeafletPage> findByLeafletIdAndPageNo(Long leafletId, int pageNo);
}
