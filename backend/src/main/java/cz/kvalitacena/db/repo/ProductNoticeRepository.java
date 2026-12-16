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

  /** Veřejné v nativním SQL — stejná podmínka jako {@link #ACTIVE}, plus filtry přehledu. */
  String ACTIVE_SQL = "n.status = 'PUBLISHED' AND n.valid_from <= :today "
      + "AND (n.valid_until IS NULL OR n.valid_until >= :today) "
      + "AND (CAST(:kind AS VARCHAR) IS NULL OR n.kind = :kind) "
      + "AND (CAST(:sentiment AS VARCHAR) IS NULL OR n.sentiment = :sentiment) "
      // Filtr země zdroje a kořenové kategorie (nastavení uživatele) — vypnutý příznakem, ať
      // prázdný seznam nevyrobí neplatné IN ().
      + "AND (NOT :countriesOn OR n.country IN (:countries)) "
      + "AND (NOT :categoriesOn OR (:other AND n.category_id IS NULL) "
      + "     OR n.category_id IN (SELECT c.id FROM core.category c WHERE c.slug IN (:categories)))";

  /** Veřejný seznam s volitelným filtrem druhu, sentimentu, země a kategorie, nejnovější první. */
  @Query(value = "SELECT n.* FROM core.product_notice n WHERE " + ACTIVE_SQL
      + " ORDER BY n.published_at DESC, n.id DESC LIMIT :limit OFFSET :offset", nativeQuery = true)
  List<ProductNotice> findActivePage(@Param("kind") String kind, @Param("sentiment") String sentiment,
      @Param("countriesOn") boolean countriesOn, @Param("countries") Collection<String> countries,
      @Param("categoriesOn") boolean categoriesOn, @Param("categories") Collection<String> categories,
      @Param("other") boolean other, @Param("today") LocalDate today, @Param("limit") int limit,
      @Param("offset") int offset);

  @Query(value = "SELECT COUNT(*) FROM core.product_notice n WHERE " + ACTIVE_SQL, nativeQuery = true)
  long countActive(@Param("kind") String kind, @Param("sentiment") String sentiment,
      @Param("countriesOn") boolean countriesOn, @Param("countries") Collection<String> countries,
      @Param("categoriesOn") boolean categoriesOn, @Param("categories") Collection<String> categories,
      @Param("other") boolean other, @Param("today") LocalDate today);

  /** Fronta navržených vazeb — návrhy i zveřejněné nálezy s nepotvrzenou vazbou. */
  String WITH_SUGGESTED_SQL = "n.status IN ('DRAFT', 'PUBLISHED') AND EXISTS (SELECT 1 FROM core.product_notice_link l "
      + "WHERE l.notice_id = n.id AND l.status = 'SUGGESTED')";

  @Query(value = "SELECT n.* FROM core.product_notice n WHERE " + WITH_SUGGESTED_SQL
      + " ORDER BY n.updated_at DESC, n.id DESC LIMIT :limit OFFSET :offset", nativeQuery = true)
  List<ProductNotice> findWithSuggestedLinksPage(@Param("limit") int limit, @Param("offset") int offset);

  @Query(value = "SELECT COUNT(*) FROM core.product_notice n WHERE " + WITH_SUGGESTED_SQL, nativeQuery = true)
  long countWithSuggestedLinks();

  /**
   * Aktivní nálezy s potvrzenou vazbou na zboží, které má přihlášený uživatel — vlastní zápisy
   * cen (dokud jsou na uživatele navázané, docs/soukromi.md) a potvrzené řádky vlastních
   * účtenek. Počítá se na vyžádání, nikam se neukládá. Filtr kategorie jako v přehledu, země
   * záměrně ne (nález z jiné země se týká stejného EANu). Novost ({@code since}) i řazení se
   * počítají od novějšího ze zveřejnění nálezu a potvrzení vazby — vazba potvrzená až po
   * zveřejnění (moderátor, párování nově založeného zboží) je pro uživatele nová.
   */
  @Query(value = "SELECT n.* FROM core.product_notice n "
      + "JOIN (SELECT l.notice_id, MAX(COALESCE(l.confirmed_at, n0.published_at)) AS confirmed_at "
      + "      FROM core.product_notice_link l JOIN core.product_notice n0 ON n0.id = l.notice_id "
      + "      WHERE l.status = 'CONFIRMED' AND l.product_id IN (:productIds) GROUP BY l.notice_id) m "
      + "  ON m.notice_id = n.id "
      + "WHERE n.status = 'PUBLISHED' AND n.valid_from <= :today "
      + "AND (n.valid_until IS NULL OR n.valid_until >= :today) "
      + "AND (CAST(:since AS TIMESTAMPTZ) IS NULL "
      + "     OR GREATEST(n.published_at, m.confirmed_at) >= CAST(:since AS TIMESTAMPTZ)) "
      + "AND (NOT :categoriesOn OR (:other AND n.category_id IS NULL) "
      + "     OR n.category_id IN (SELECT c.id FROM core.category c WHERE c.slug IN (:categories))) "
      + "ORDER BY GREATEST(n.published_at, m.confirmed_at) DESC, n.id DESC LIMIT :limit", nativeQuery = true)
  List<ProductNotice> findActiveForOwnedProducts(@Param("productIds") Collection<Long> productIds,
      @Param("since") OffsetDateTime since, @Param("categoriesOn") boolean categoriesOn,
      @Param("categories") Collection<String> categories, @Param("other") boolean other,
      @Param("today") LocalDate today, @Param("limit") int limit);

  /** Fronta moderátora podle stavu, naposledy upravené první. */
  @Query(value = "SELECT * FROM core.product_notice WHERE status = :status "
      + "ORDER BY updated_at DESC, id DESC LIMIT :limit OFFSET :offset", nativeQuery = true)
  List<ProductNotice> findByStatusPage(@Param("status") String status, @Param("limit") int limit,
      @Param("offset") int offset);

  long countByStatus(NoticeStatus status);

  List<ProductNotice> findByCreatedAtAfterOrderByCreatedAtDesc(OffsetDateTime since);

  long countByOriginAndCreatedAtAfter(NoticeOrigin origin, OffsetDateTime since);

  /**
   * Denní strop návrhů do fronty moderátora — automaticky zveřejněné úřední nálezy se
   * nepočítají (jejich objem určují úřady, ne chyba v agentovi; ty brzdí strop zboží a běhu).
   */
  long countByOriginAndAutoPublishedFalseAndCreatedAtAfter(NoticeOrigin origin, OffsetDateTime since);

  /** Idempotence nálezu — jedna položka zdroje = jeden nález. */
  Optional<ProductNotice> findBySourceAndSourceKey(String source, String sourceKey);

  /**
   * Transakční advisory zámek pro denní strop návrhů agenta ({@code NoticeAgentService
   * .createDraft}) — drží se do commitu/rollbacku, stejný vzor jako
   * {@code PriceObservationRepository.lockForSubmit}. Vrací vždy 1.
   */
  @Query(value = "SELECT count(*) FROM (SELECT pg_advisory_xact_lock(hashtextextended('notice-agent-draft', 0))) AS l",
      nativeQuery = true)
  long lockAgentDrafts();

  /** Transakční advisory zámek pro denní strop zboží od agenta (NoticeMatchingService). Vrací 1. */
  @Query(value = "SELECT count(*) FROM (SELECT pg_advisory_xact_lock(hashtextextended('notice-agent-product', 0))) AS l",
      nativeQuery = true)
  long lockAgentProducts();

  /**
   * Upozornění se zámkem řádku do konce transakce — změny stavu (uložení, zveřejnění, zamítnutí,
   * stažení) se tak řadí za sebe. Bez něj by souběžné uložení načetlo PUBLISHED, stažení by
   * doběhlo první a UPDATE z uložení (bez verzování) by stažené upozornění znovu zveřejnil.
   */
  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("SELECT n FROM ProductNotice n WHERE n.id = :id")
  Optional<ProductNotice> findByIdForUpdate(@Param("id") Long id);
}
