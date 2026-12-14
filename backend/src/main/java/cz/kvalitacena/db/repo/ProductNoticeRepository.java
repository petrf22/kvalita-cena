package cz.kvalitacena.db.repo;

import cz.kvalitacena.db.entity.NoticeOrigin;
import cz.kvalitacena.db.entity.NoticeStatus;
import cz.kvalitacena.db.entity.ProductNotice;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ProductNoticeRepository extends JpaRepository<ProductNotice, Long> {

  /** Veřejné = zveřejněné a v době platnosti (docs/upozorneni.md). */
  String ACTIVE = "n.status = cz.kvalitacena.db.entity.NoticeStatus.PUBLISHED AND n.validFrom <= :today "
      + "AND (n.validUntil IS NULL OR n.validUntil >= :today)";

  /** Aktivní upozornění s potvrzenou vazbou na některé ze zboží — Product.notices/noticeBadge dávkově. */
  @Query("SELECT DISTINCT n FROM ProductNotice n, ProductNoticeLink l WHERE l.noticeId = n.id "
      + "AND l.status = cz.kvalitacena.db.entity.NoticeLinkStatus.CONFIRMED AND l.productId IN :productIds AND "
      + ACTIVE)
  List<ProductNotice> findActiveForProducts(@Param("productIds") Collection<Long> productIds,
      @Param("today") LocalDate today);

  /** Veřejné v nativním SQL — stejná podmínka jako {@link #ACTIVE}. */
  String ACTIVE_SQL = "n.status = 'PUBLISHED' AND n.valid_from <= :today "
      + "AND (n.valid_until IS NULL OR n.valid_until >= :today) "
      + "AND (CAST(:kind AS VARCHAR) IS NULL OR n.kind = :kind) "
      + "AND (CAST(:sentiment AS VARCHAR) IS NULL OR n.sentiment = :sentiment)";

  /** Veřejný seznam s volitelným filtrem druhu a sentimentu, nejnovější první. */
  @Query(value = "SELECT n.* FROM core.product_notice n WHERE " + ACTIVE_SQL
      + " ORDER BY n.published_at DESC, n.id DESC LIMIT :limit OFFSET :offset", nativeQuery = true)
  List<ProductNotice> findActivePage(@Param("kind") String kind, @Param("sentiment") String sentiment,
      @Param("today") LocalDate today, @Param("limit") int limit, @Param("offset") int offset);

  @Query(value = "SELECT COUNT(*) FROM core.product_notice n WHERE " + ACTIVE_SQL, nativeQuery = true)
  long countActive(@Param("kind") String kind, @Param("sentiment") String sentiment,
      @Param("today") LocalDate today);

  /** Fronta moderátora podle stavu, naposledy upravené první. */
  @Query(value = "SELECT * FROM core.product_notice WHERE status = :status "
      + "ORDER BY updated_at DESC, id DESC LIMIT :limit OFFSET :offset", nativeQuery = true)
  List<ProductNotice> findByStatusPage(@Param("status") String status, @Param("limit") int limit,
      @Param("offset") int offset);

  long countByStatus(NoticeStatus status);

  List<ProductNotice> findByCreatedAtAfterOrderByCreatedAtDesc(OffsetDateTime since);

  long countByOriginAndCreatedAtAfter(NoticeOrigin origin, OffsetDateTime since);

  /**
   * Transakční advisory zámek pro denní strop návrhů agenta ({@code NoticeAgentService
   * .createDraft}) — drží se do commitu/rollbacku, stejný vzor jako
   * {@code PriceObservationRepository.lockForSubmit}. Vrací vždy 1.
   */
  @Query(value = "SELECT count(*) FROM (SELECT pg_advisory_xact_lock(hashtextextended('notice-agent-draft', 0))) AS l",
      nativeQuery = true)
  long lockAgentDrafts();

  /**
   * Upozornění se zámkem řádku do konce transakce — změny stavu (uložení, zveřejnění, zamítnutí,
   * stažení) se tak řadí za sebe. Bez něj by souběžné uložení načetlo PUBLISHED, stažení by
   * doběhlo první a UPDATE z uložení (bez verzování) by stažené upozornění znovu zveřejnil.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("SELECT n FROM ProductNotice n WHERE n.id = :id")
  Optional<ProductNotice> findByIdForUpdate(@Param("id") Long id);
}
