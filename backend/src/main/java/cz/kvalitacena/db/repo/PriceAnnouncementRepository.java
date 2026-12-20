package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.AnnouncementStatus;
import cz.kvalitacena.db.entity.PriceAnnouncement;
import cz.kvalitacena.db.entity.PriceKind;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;

public interface PriceAnnouncementRepository extends JpaRepository<PriceAnnouncement, Long> {

  /** Aktivní akce, které ještě neskončily (běžící i budoucí) — Product.announcements. */
  @Query("""
      SELECT a FROM PriceAnnouncement a JOIN FETCH a.chain
      WHERE a.product.id IN :productIds AND a.status = cz.kvalitacena.db.entity.AnnouncementStatus.ACTIVE
        AND a.validTo >= :today
      ORDER BY a.validFrom, a.chain.name, a.id
      """)
  List<PriceAnnouncement> findCurrentForProducts(@Param("productIds") Collection<Long> productIds,
      @Param("today") LocalDate today);

  boolean existsByProductIdAndChainIdAndPriceKindAndValidFromAndStatus(Long productId, Long chainId,
      PriceKind priceKind, LocalDate validFrom, AnnouncementStatus status);
}
