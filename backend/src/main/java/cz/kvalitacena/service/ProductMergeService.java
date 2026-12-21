package cz.kvalitacena.service;

import cz.kvalitacena.config.CatalogProperties;
import cz.kvalitacena.db.entity.Media;
import cz.kvalitacena.db.entity.Product;
import cz.kvalitacena.db.entity.ProductScope;
import cz.kvalitacena.db.entity.ProductCreatedVia;
import cz.kvalitacena.db.entity.ProductStatus;
import cz.kvalitacena.db.entity.RecordType;
import cz.kvalitacena.db.entity.RecomputeReason;
import cz.kvalitacena.db.repo.MediaRepository;
import cz.kvalitacena.db.repo.ProductRepository;
import cz.kvalitacena.db.repo.RecordFlagRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.NotFoundException;
import cz.kvalitacena.exception.ValidationException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Arrays;
import java.util.List;

/** Moderátorské sloučení dvou duplicitních bezkódových produktů bez ztráty jejich vazeb. */
@Slf4j
@Service
@RequiredArgsConstructor
public class ProductMergeService {

  private final ProductRepository productRepository;
  private final MediaRepository mediaRepository;
  private final MediaStorage mediaStorage;
  private final RecordFlagRepository recordFlagRepository;
  private final PriceAggregationService priceAggregationService;
  private final CatalogProperties catalogProperties;
  private final JdbcTemplate jdbcTemplate;
  private final ProductMergeUnits productMergeUnits;

  @Transactional
  public Product merge(Long sourceId, Long targetId, Long moderatorUserId) {
    return merge(sourceId, targetId, moderatorUserId, false);
  }

  /**
   * Sloučení zboží z účtenky do skutečného zboží (ReceiptItemRematchService) — bez moderátora,
   * po hlasování (docs/reputace.md, „Zboží z účtenky"). Cílem smí být i zboží s EAN: zboží
   * z účtenky je jen zástupce, dokud někdo nepozná, co to je.
   */
  @Transactional
  public Product mergeReceiptItem(Long sourceId, Long targetId) {
    return merge(sourceId, targetId, null, true);
  }

  private Product merge(Long sourceId, Long targetId, Long moderatorUserId, boolean receiptItem) {
    if (sourceId.equals(targetId)) {
      throw new ValidationException(ErrorCode.MODERATION_PRODUCT_MERGE_SAME);
    }
    Product source = productRepository.findById(sourceId)
        .orElseThrow(() -> new NotFoundException(ErrorCode.MODERATION_RECORD_NOT_FOUND));
    Product target = productRepository.findById(targetId)
        .orElseThrow(() -> new NotFoundException(ErrorCode.MODERATION_RECORD_NOT_FOUND));
    // Zboží z účtenky je jen zástupce, dokud někdo nepozná, co to je — smí se sloučit i do
    // zboží s EAN, po hlasování (receiptItem) i rukou moderátora, když se hlasy neshodnou.
    // A smí mít EAN samo (řádek s kódem, který neznal katalog ani OFF): ten pak jde s ostatními
    // kódy na cíl (mergeCodes), ať sken stejného kódu najde skutečné zboží, ne sloučený zbytek.
    boolean receiptSource = source.getCreatedVia() == ProductCreatedVia.RECEIPT;
    boolean targetAllowed = target.isGeneric() || receiptSource;
    if (!(source.isGeneric() || receiptSource) || !targetAllowed
        || source.getStatus() == ProductStatus.MERGED || target.getStatus() == ProductStatus.MERGED
        || source.getStatus() == ProductStatus.REJECTED || target.getStatus() == ProductStatus.REJECTED) {
      throw new ValidationException(ErrorCode.MODERATION_PRODUCT_MERGE_INVALID);
    }
    if (!observationsFitTargetScope(sourceId, target) || !announcementsFitTargetScope(sourceId, target)) {
      throw new ValidationException(ErrorCode.MODERATION_PRODUCT_MERGE_SCOPE_MISMATCH);
    }
    if (noticeLotsTooLongToJoin(sourceId, targetId)) {
      throw new ValidationException(ErrorCode.MODERATION_PRODUCT_MERGE_NOTICE_LOT_CONFLICT);
    }
    // Ceny zdroje musí po přesunu znamenat totéž co ceny cíle (za kg/l/kus/balení), jinak by se
    // v agregátu míchala cena za kelímek s cenou za kg (ProductMergeUnits). Platí pro zboží
    // z účtenky i pro moderátorské sloučení ručně založených duplicit — liší se jen chyba.
    ErrorCode unitMismatch = receiptItem || receiptSource
        ? ErrorCode.RECEIPT_ITEM_REMATCH_UNIT_MISMATCH
        : ErrorCode.MODERATION_PRODUCT_MERGE_UNIT_MISMATCH;
    ProductMergeUnits.Compatibility units = productMergeUnits.requireCompatible(source, target, unitMismatch);
    boolean adoptAnnouncements = productMergeUnits.requireAnnouncementsCompatible(source, target, unitMismatch);
    productMergeUnits.adoptTargetNetContent(sourceId, units, units.adoptingSubmitters());
    if (adoptAnnouncements) {
      productMergeUnits.adoptAnnouncementNetContent(sourceId, target);
    }

    List<Long> storeIds = jdbcTemplate.queryForList(
        "SELECT DISTINCT store_id FROM core.price_observation WHERE product_id IN (?, ?)",
        Long.class, sourceId, targetId);

    removeDuplicateMedia(sourceId, targetId, moderatorUserId);
    mergeCodes(sourceId, targetId);
    mergeReviews(sourceId, targetId, moderatorUserId);
    mergeUserEdits(sourceId, targetId);
    mergeAliases(source, target);
    mergeObservations(sourceId, targetId);
    // Názvy na účtenkách: unikátnost je (označení, rozsah) bez zboží, takže kolize s cílem
    // nastat nemůže — stačí přepsat product_id. Spárované řádky účtenek jdou s nimi, jinak by
    // sloučení rozbilo párování, které předtím fungovalo (docs/rozvoj.md).
    jdbcTemplate.update("UPDATE core.product_store_label SET product_id = ? WHERE product_id = ?", targetId, sourceId);
    jdbcTemplate.update("UPDATE core.receipt_line SET product_id = ? WHERE product_id = ?", targetId, sourceId);
    // Upozornění ke zboží (docs/upozorneni.md) platí pro sloučené zboží dál — stažení z prodeje
    // nesmí sloučením zmizet.
    mergeNoticeLinks(sourceId, targetId);
    mergeAnnouncements(sourceId, targetId);
    // Odmítnutý návrh zdroje je po sloučení odmítnutím cíle — je to stejné zboží.
    jdbcTemplate.update("UPDATE core.receipt_line SET rejected_product_id = ? WHERE rejected_product_id = ?",
        targetId, sourceId);

    // Staré agregáty zdroje už nesmějí nikde přežít. Cíl se přepočítá z právě sjednocených
    // observací; frontu zdroje mažeme, jinak by plánovač znovu vytvořil osiřelé agregáty.
    jdbcTemplate.update("DELETE FROM agg.price_current WHERE product_id = ?", sourceId);
    jdbcTemplate.update("DELETE FROM agg.price_daily WHERE product_id = ?", sourceId);
    jdbcTemplate.update("DELETE FROM agg.recompute_queue WHERE product_id = ?", sourceId);

    jdbcTemplate.update("UPDATE core.media SET record_id = ? WHERE record_type = 'PRODUCT' AND record_id = ?",
        targetId, sourceId);
    recordFlagRepository.resolveAllPending(RecordType.PRODUCT.name(), sourceId, moderatorUserId, "UPHELD");
    jdbcTemplate.update("UPDATE core.product SET merged_into_id = ? WHERE merged_into_id = ?", targetId, sourceId);

    // hiddenAt se NEnuluje — flagy se uzavírají jako UPHELD (ModerationService.applyHiddenAt
    // pro UPHELD taky nikdy neodkrývá), zrušení moderátorského skrytí zdroje by tomu
    // odporovalo. Na viditelnost výsledku to nemá vliv: MERGED produkt se dál dohledá jen
    // přes mergedInto (ProductGraphQlController.product), findSimilarByName MERGED vynechává.
    source.setStatus(ProductStatus.MERGED);
    source.setMergedInto(target);
    productRepository.save(source);

    storeIds.forEach(storeId ->
        priceAggregationService.enqueueRecompute(targetId, storeId, RecomputeReason.MODERATION));
    if (receiptItem) {
      log.info("Zboží z účtenky {} sloučeno do {} po hlasování ({} dotčených obchodů)",
          sourceId, targetId, storeIds.size());
    } else {
      log.info("Moderátor {} sloučil bezkódový produkt {} do {} ({} dotčených obchodů)",
          moderatorUserId, sourceId, targetId, storeIds.size());
    }
    return target;
  }

  private boolean observationsFitTargetScope(Long sourceId, Product target) {
    if (target.getCatalogScope() == ProductScope.GLOBAL
        || target.getCatalogScope() == ProductScope.LEGACY_GLOBAL) {
      return true;
    }
    Long incompatible;
    if (target.getCatalogScope() == ProductScope.STORE) {
      incompatible = jdbcTemplate.queryForObject(
          "SELECT count(*) FROM core.price_observation WHERE product_id = ? AND store_id <> ?",
          Long.class, sourceId, target.getScopeStore().getId());
    } else {
      incompatible = jdbcTemplate.queryForObject("""
          SELECT count(*) FROM core.price_observation po
          JOIN core.store s ON s.id = po.store_id
          WHERE po.product_id = ? AND s.chain_id IS DISTINCT FROM ?
          """, Long.class, sourceId, target.getScopeChain().getId());
    }
    return incompatible != null && incompatible == 0;
  }

  /**
   * Akce z letáků zdroje musí sedět na rozsah cíle stejně jako observace: zboží řetězce smí nést
   * jen akce téhož řetězce, zboží jedné provozovny žádnou (ProductScopeService.isAvailableInChain).
   */
  private boolean announcementsFitTargetScope(Long sourceId, Product target) {
    if (target.getCatalogScope() == ProductScope.GLOBAL
        || target.getCatalogScope() == ProductScope.LEGACY_GLOBAL) {
      return true;
    }
    Long incompatible = target.getCatalogScope() == ProductScope.STORE
        ? jdbcTemplate.queryForObject("SELECT count(*) FROM core.price_announcement WHERE product_id = ?",
            Long.class, sourceId)
        : jdbcTemplate.queryForObject(
            "SELECT count(*) FROM core.price_announcement WHERE product_id = ? AND chain_id IS DISTINCT FROM ?",
            Long.class, sourceId, target.getScopeChain().getId());
    return incompatible != null && incompatible == 0;
  }

  private void removeDuplicateMedia(Long sourceId, Long targetId, Long moderatorUserId) {
    List<Media> targetMedia = mediaRepository
        .findByRecordTypeAndRecordIdOrderBySortOrderAscIdAsc(RecordType.PRODUCT, targetId);
    List<Media> duplicates = mediaRepository
        .findByRecordTypeAndRecordIdOrderBySortOrderAscIdAsc(RecordType.PRODUCT, sourceId).stream()
        .filter(source -> targetMedia.stream().anyMatch(target -> Arrays.equals(source.getSha256(), target.getSha256())))
        .toList();
    for (Media duplicate : duplicates) {
      jdbcTemplate.update("""
          UPDATE core.record_flag SET resolved_at = CURRENT_TIMESTAMP, resolved_by_user_id = ?, resolution = 'UPHELD'
          WHERE record_type = 'PHOTO' AND record_id = ? AND resolved_at IS NULL
          """, moderatorUserId, duplicate.getId());
      mediaStorage.delete(duplicate.getStorageKey());
      mediaRepository.delete(duplicate);
    }
    if (!duplicates.isEmpty()) mediaRepository.flush();
  }

  /**
   * Šarže zdroje i cíle u téže vazby se při sloučení spojí (mergeNoticeLinks) — jen když mají
   * obě vazby stejný stav a obě šarži. Když se spojení do sloupce nevejde, sloučení se odmítne
   * — moderátor šarže nejdřív sjednotí v upozornění; oříznout by znamenalo tiše ztratit část
   * dotčených šarží.
   */
  /**
   * Akce z letáků (docs/letaky.md) přejdou na cíl. Stejná aktivní akce u cíle (týž řetězec, druh
   * a začátek — uq_price_announcement_active) by po přepsání kolidovala; duplicitu zdroje proto
   * stáhneme, je to táž akce téhož zboží. Položky letáků jdou s nimi, ať detail letáku ukazuje
   * zboží, které existuje.
   */
  private void mergeAnnouncements(Long sourceId, Long targetId) {
    jdbcTemplate.update("""
        UPDATE core.price_announcement s
        SET status = 'WITHDRAWN', withdrawn_reason = 'merged into product ' || ?, withdrawn_at = CURRENT_TIMESTAMP
        WHERE s.product_id = ? AND s.status = 'ACTIVE'
          AND EXISTS (SELECT 1 FROM core.price_announcement t
                      WHERE t.product_id = ? AND t.status = 'ACTIVE' AND t.chain_id = s.chain_id
                        AND t.price_kind = s.price_kind AND t.valid_from = s.valid_from)
        """, targetId, sourceId, targetId);
    jdbcTemplate.update("UPDATE core.price_announcement SET product_id = ? WHERE product_id = ?", targetId, sourceId);
    jdbcTemplate.update("UPDATE ai.leaflet_item SET product_id = ? WHERE product_id = ?", targetId, sourceId);
  }

  private boolean noticeLotsTooLongToJoin(Long sourceId, Long targetId) {
    Boolean tooLong = jdbcTemplate.queryForObject("""
        SELECT EXISTS (
          SELECT 1 FROM core.product_notice_link t
          JOIN core.product_notice_link s
            ON t.notice_id = s.notice_id AND t.chain_id IS NOT DISTINCT FROM s.chain_id
          WHERE t.product_id = ? AND s.product_id = ?
            AND t.status = s.status
            AND t.lot_text IS NOT NULL AND s.lot_text IS NOT NULL AND t.lot_text <> s.lot_text
            AND length(t.lot_text) + 2 + length(s.lot_text) > ?)
        """, Boolean.class, targetId, sourceId, ProductNoticeService.MAX_LOT);
    return Boolean.TRUE.equals(tooLong);
  }

  /**
   * Vazby upozornění přejdou na cíl. Má-li upozornění vazbu na zdroj i cíl ve stejném řetězci,
   * zůstane jen ta cílová (uq_product_notice_link) — potvrzení ze zdroje se do ní přenese.
   * Šarže (lot_text NULL = celé zboží, ne chybějící údaj):
   * <ul>
   *   <li>potvrzená + navržená → jen šarže potvrzené; šarži, kterou odhadl agent a nikdo
   *       nepotvrdil, sloučení nesmí zveřejnit (docs/upozorneni.md, „AI nerozhoduje"),</li>
   *   <li>stejný stav a jedna bez šarže → bez šarže; vazba na celé zboží se nesmí zúžit,</li>
   *   <li>jinak se šarže spojí („cíl; zdroj"), aby sloučením nic nezmizelo — délku hlídá předem
   *       noticeLotsTooLongToJoin.</li>
   * </ul>
   */
  private void mergeNoticeLinks(Long sourceId, Long targetId) {
    jdbcTemplate.update("""
        UPDATE core.product_notice_link t
        SET status = CASE WHEN s.status = 'CONFIRMED' THEN 'CONFIRMED' ELSE t.status END,
            -- Cílová vazba potvrzená až sloučením je pro majitele cílového zboží nová.
            confirmed_at = CASE
              WHEN t.status = 'CONFIRMED' THEN t.confirmed_at
              WHEN s.status = 'CONFIRMED' THEN CURRENT_TIMESTAMP
            END,
            lot_text = CASE
              WHEN t.status <> s.status
                THEN CASE WHEN t.status = 'CONFIRMED' THEN t.lot_text ELSE s.lot_text END
              WHEN t.lot_text IS NULL OR s.lot_text IS NULL THEN NULL
              WHEN s.lot_text = t.lot_text THEN t.lot_text
              ELSE t.lot_text || '; ' || s.lot_text
            END
        FROM core.product_notice_link s
        WHERE t.product_id = ? AND s.product_id = ?
          AND t.notice_id = s.notice_id AND t.chain_id IS NOT DISTINCT FROM s.chain_id
        """, targetId, sourceId);
    jdbcTemplate.update("""
        DELETE FROM core.product_notice_link s
        USING core.product_notice_link t
        WHERE s.product_id = ? AND t.product_id = ?
          AND t.notice_id = s.notice_id AND t.chain_id IS NOT DISTINCT FROM s.chain_id
        """, sourceId, targetId);
    jdbcTemplate.update("UPDATE core.product_notice_link SET product_id = ? WHERE product_id = ?", targetId, sourceId);
  }

  private void mergeCodes(Long sourceId, Long targetId) {
    jdbcTemplate.update("""
        DELETE FROM core.product_code source
        USING core.product_code target
        WHERE source.product_id = ? AND target.product_id = ?
          AND source.code = target.code AND source.code_type = target.code_type
          AND COALESCE(source.chain_id, 0) = COALESCE(target.chain_id, 0)
        """, sourceId, targetId);
    jdbcTemplate.update("UPDATE core.product_code SET product_id = ? WHERE product_id = ?", targetId, sourceId);
  }

  private void mergeReviews(Long sourceId, Long targetId, Long moderatorUserId) {
    jdbcTemplate.update("""
        UPDATE core.record_flag SET resolved_at = CURRENT_TIMESTAMP, resolved_by_user_id = ?, resolution = 'UPHELD'
        WHERE record_type = 'REVIEW' AND resolved_at IS NULL AND record_id IN (
          SELECT source.id FROM core.product_review source
          JOIN core.product_review target ON target.product_id = ? AND target.user_id = source.user_id
          WHERE source.product_id = ?)
        """, moderatorUserId, targetId, sourceId);
    // Při kolizi jednoho autora má přednost recenze už připojená k cíli; jinak by sloučení
    // tiše přepsalo text, který moderátor právě zvolil jako kanonický produkt.
    jdbcTemplate.update("""
        DELETE FROM core.product_review source
        USING core.product_review target
        WHERE source.product_id = ? AND target.product_id = ? AND source.user_id = target.user_id
        """, sourceId, targetId);
    jdbcTemplate.update("UPDATE core.product_review SET product_id = ? WHERE product_id = ?", targetId, sourceId);
  }

  private void mergeUserEdits(Long sourceId, Long targetId) {
    jdbcTemplate.update("""
        DELETE FROM core.product_user_edit source
        USING core.product_user_edit target
        WHERE source.product_id = ? AND target.product_id = ? AND source.user_id = target.user_id
        """, sourceId, targetId);
    jdbcTemplate.update("UPDATE core.product_user_edit SET product_id = ? WHERE product_id = ?", targetId, sourceId);
  }

  private void mergeAliases(Product source, Product target) {
    // Moderátorem potvrzený původní název zdroje je užitečný alias cíle i bez dalších hlasů.
    jdbcTemplate.update("""
        INSERT INTO core.product_alias(product_id, name, status, activated_at)
        SELECT ?, ?, 'ACTIVE', CURRENT_TIMESTAMP
        WHERE core.norm_text(?) <> core.norm_text(?)
        ON CONFLICT (product_id, core.norm_text(name))
        DO UPDATE SET status = 'ACTIVE', activated_at = COALESCE(core.product_alias.activated_at, CURRENT_TIMESTAMP)
        """, target.getId(), source.getName(), source.getName(), target.getName());

    jdbcTemplate.update("""
        UPDATE core.product_alias target SET
          status = CASE WHEN source.status = 'ACTIVE' THEN 'ACTIVE' ELSE target.status END,
          activated_at = CASE WHEN source.status = 'ACTIVE'
            THEN COALESCE(target.activated_at, source.activated_at, CURRENT_TIMESTAMP)
            ELSE target.activated_at END
        FROM core.product_alias source
        WHERE source.product_id = ? AND target.product_id = ?
          AND core.norm_text(source.name) = core.norm_text(target.name)
        """, source.getId(), target.getId());
    jdbcTemplate.update("""
        INSERT INTO core.product_alias_confirmation(alias_id, user_id, created_at)
        SELECT target.id, confirmation.user_id, confirmation.created_at
        FROM core.product_alias source
        JOIN core.product_alias target ON target.product_id = ?
          AND core.norm_text(target.name) = core.norm_text(source.name)
        JOIN core.product_alias_confirmation confirmation ON confirmation.alias_id = source.id
        WHERE source.product_id = ? AND confirmation.user_id IS NOT NULL
        ON CONFLICT (alias_id, user_id) WHERE user_id IS NOT NULL DO NOTHING
        """, target.getId(), source.getId());
    jdbcTemplate.update("""
        DELETE FROM core.product_alias source
        USING core.product_alias target
        WHERE source.product_id = ? AND target.product_id = ?
          AND core.norm_text(source.name) = core.norm_text(target.name)
        """, source.getId(), target.getId());
    jdbcTemplate.update("UPDATE core.product_alias SET product_id = ? WHERE product_id = ?",
        target.getId(), source.getId());
    jdbcTemplate.update("""
        UPDATE core.product_alias alias SET status = 'ACTIVE', activated_at = COALESCE(activated_at, CURRENT_TIMESTAMP)
        WHERE alias.product_id = ? AND alias.status = 'PENDING' AND (
          SELECT count(DISTINCT user_id) FROM core.product_alias_confirmation WHERE alias_id = alias.id
        ) >= ?
        """, target.getId(), catalogProperties.getAliasConfirmations());
  }

  private void mergeObservations(Long sourceId, Long targetId) {
    jdbcTemplate.update("""
        DELETE FROM core.price_observation source
        USING core.price_observation target
        WHERE source.product_id = ? AND target.product_id = ?
          AND source.store_id = target.store_id AND source.submitter_id = target.submitter_id
          AND source.submitter_id IS NOT NULL AND source.price_kind = target.price_kind
          AND core.day_utc(source.observed_at) = core.day_utc(target.observed_at)
        """, sourceId, targetId);
    jdbcTemplate.update("UPDATE core.price_observation SET product_id = ? WHERE product_id = ?", targetId, sourceId);
  }
}
