package cz.kvalitacena.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import cz.kvalitacena.config.LeafletProperties;
import cz.kvalitacena.db.entity.ChainStatus;
import cz.kvalitacena.db.entity.Leaflet;
import cz.kvalitacena.db.entity.LeafletItem;
import cz.kvalitacena.db.entity.LeafletPage;
import cz.kvalitacena.db.entity.LeafletSource;
import cz.kvalitacena.db.entity.LeafletStatus;
import cz.kvalitacena.db.entity.NetContentUom;
import cz.kvalitacena.db.entity.PriceKind;
import cz.kvalitacena.db.entity.QuantityBasis;
import cz.kvalitacena.db.entity.RetailChain;
import cz.kvalitacena.db.repo.LeafletItemRepository;
import cz.kvalitacena.db.repo.LeafletPageRepository;
import cz.kvalitacena.db.repo.LeafletRepository;
import cz.kvalitacena.db.repo.LeafletSourceRepository;
import cz.kvalitacena.db.repo.RetailChainRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.NotFoundException;
import cz.kvalitacena.exception.ValidationException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Akční letáky na straně agenta a souborů (docs/letaky.md, „Strojové API pro agenta"). Agent
 * nic nerozhoduje: vrací návrh položek, server k nim dohledá kandidáty ze zboží katalogu
 * a leták čeká na moderátora. Zboží ani oznámení tady nevznikají nikdy
 * ({@link LeafletApprovalService}).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class LeafletService {

  private static final int MAX_TEXT = 200;
  private static final BigDecimal MAX_AMOUNT = new BigDecimal("99999999.99");
  private static final BigDecimal MAX_NET_CONTENT = new BigDecimal("1000000");

  private final LeafletRepository leafletRepository;
  private final LeafletPageRepository pageRepository;
  private final LeafletItemRepository itemRepository;
  private final LeafletSourceRepository sourceRepository;
  private final RetailChainRepository chainRepository;
  private final MediaStorage mediaStorage;
  private final CountryResolver countryResolver;
  private final LeafletProperties properties;
  private final ObjectMapper objectMapper = new ObjectMapper();

  // --- DTO strojového API

  public record RegisterResult(Long id, boolean created, LeafletStatus status) {
  }

  /** {@code country}: v ní agent hledá řetězec podle názvu z letáku (Billa je v CZ, SK i AT). */
  public record LeaseJob(Long id, String contentType, String originalName, String originalUrl,
      Long chainId, String chainName, String country, String sourceName, OffsetDateTime leaseUntil, String filePath) {
  }

  public record SourceDue(Long id, Long chainId, String chainName, String name, String fetchKind, String url,
      String linkPattern, int maxLinks, List<String> allowedHosts) {
  }

  public record ChainInfo(Long id, String name, String country, List<String> aliases) {
  }

  /** Jedna položka z výstupu modelu — souřadnice relativní 0–1 k vyrenderované stránce. */
  public record ResultItem(Integer page, Double x, Double y, Double w, Double h, String rawText, String name,
      String brand, BigDecimal netContentValue, String netContentUom, Boolean variableWeight,
      BigDecimal price, BigDecimal regularPrice, String priceKind, Integer multibuyQty, BigDecimal multibuyTotal,
      LocalDate validFrom, LocalDate validTo, Double confidence, String quantityBasis) {
  }

  public record ResultRequest(OffsetDateTime leaseUntil, Long chainId, String title, LocalDate validFrom,
      LocalDate validTo, List<ResultItem> items, Map<String, Object> models) {
  }

  /** Hotové přečtení stránky: odpověď modelu, čistí ji až agent. */
  public record PageReading(int page, String model, Map<String, Object> data) {
  }

  public record StoredFile(byte[] content, String contentType) {
  }

  // --- příjem letáku

  /**
   * Nový leták z agenta (zdroj) nebo z ručního nahrání moderátorem. Stejný soubor (sha256)
   * vrátí už existující leták — agent tak pozná, že zdroj leták nezměnil.
   */
  @Transactional
  public RegisterResult register(byte[] content, String originalName, Long sourceId, String originalUrl,
      Long chainId, String country, Long uploadedByUserId) {
    if (country != null && !countryResolver.isSupported(country)) {
      throw new ValidationException(ErrorCode.UNSUPPORTED_COUNTRY);
    }
    long maxBytes = (long) properties.getMaxFileMb() * 1024 * 1024;
    LeafletFileType type = LeafletFileType.detect(content)
        .orElseThrow(() -> new ValidationException(ErrorCode.LEAFLET_FILE_INVALID, properties.getMaxFileMb()));
    if (content.length > maxBytes) {
      throw new ValidationException(ErrorCode.LEAFLET_FILE_INVALID, properties.getMaxFileMb());
    }
    String sha = sha256(content);
    Optional<Leaflet> existing = leafletRepository.findByFileSha256(sha);
    if (existing.isPresent()) {
      return new RegisterResult(existing.get().getId(), false, existing.get().getStatus());
    }
    LeafletSource source = sourceId == null ? null : sourceRepository.findById(sourceId)
        .orElseThrow(() -> new NotFoundException(ErrorCode.LEAFLET_SOURCE_NOT_FOUND));
    RetailChain chain = source != null ? source.getChain()
        : chainId == null ? null : chainRepository.findById(chainId)
            .orElseThrow(() -> new NotFoundException(ErrorCode.CHAIN_NOT_FOUND));
    String key = mediaStorage.storeLeafletFile(content, type.extension());
    Leaflet leaflet = leafletRepository.save(Leaflet.builder()
        .source(source)
        .chain(chain)
        .country(country)
        .uploadedByUserId(uploadedByUserId)
        .fileSha256(sha)
        .fileStorageKey(key)
        .fileContentType(type.contentType())
        .originalName(truncate(originalName, 300))
        .originalUrl(truncate(originalUrl, 1000))
        .build());
    return new RegisterResult(leaflet.getId(), true, leaflet.getStatus());
  }

  // --- fronta pro agenta

  @Transactional
  public List<LeaseJob> lease(Integer requested) {
    int limit = Math.max(1, Math.min(requested == null ? 1 : requested, properties.getMaxLeaseBatch()));
    OffsetDateTime now = OffsetDateTime.now();
    // Na milisekundy: konec lease je identifikátor pronájmu a musí přežít cestu JSON → DB.
    OffsetDateTime leaseUntil = now.plusMinutes(properties.getLeaseMinutes()).truncatedTo(ChronoUnit.MILLIS);
    List<LeaseJob> result = new ArrayList<>();
    for (Leaflet leaflet : leafletRepository.lockAvailable(now, limit)) {
      if (leaflet.getFileStorageKey() == null) {
        // Soubor už smazala retence — není co číst.
        leaflet.setStatus(LeafletStatus.FAILED);
        leaflet.setLastError("file gone");
        leaflet.setLeaseUntil(null);
        continue;
      }
      if (leaflet.getAttempts() >= properties.getMaxAttempts()) {
        // Vrátil se jen proto, že vypršel lease (agent spadl bez /fail) — bez téhle větve by se
        // vyzvedával dokola a limit pokusů by neplatil nikdy (vzor ai.receipt_job).
        leaflet.setStatus(LeafletStatus.FAILED);
        leaflet.setLeaseUntil(null);
        leaflet.setLastError("lease expired after " + leaflet.getAttempts() + " attempts");
        continue;
      }
      leaflet.setStatus(LeafletStatus.PROCESSING);
      leaflet.setLeasedAt(now);
      leaflet.setLeaseUntil(leaseUntil);
      leaflet.setAttempts((short) (leaflet.getAttempts() + 1));
      RetailChain chain = leaflet.getChain();
      result.add(new LeaseJob(leaflet.getId(), leaflet.getFileContentType(), leaflet.getOriginalName(),
          leaflet.getOriginalUrl(), chain == null ? null : chain.getId(), chain == null ? null : chain.getName(),
          countryOf(leaflet),
          leaflet.getSource() == null ? null : leaflet.getSource().getName(), leaseUntil,
          "/api/agent/leaflets/" + leaflet.getId() + "/file"));
    }
    return result;
  }

  /** Země letáku: řetězce, jinak zvolená při nahrání, jinak země účtu nahrávajícího. */
  private String countryOf(Leaflet leaflet) {
    return leaflet.getChain() != null ? leaflet.getChain().getCountry()
        : countryResolver.resolve(leaflet.getCountry(), leaflet.getUploadedByUserId());
  }

  @Transactional(readOnly = true)
  public Optional<StoredFile> file(Long id) {
    return leafletRepository.findById(id)
        .filter(l -> l.getFileStorageKey() != null)
        .flatMap(l -> mediaStorage.load(l.getFileStorageKey(), MediaStorage.Variant.FULL)
            .map(bytes -> new StoredFile(bytes, l.getFileContentType())));
  }

  /**
   * Vyrenderované stránky od agenta, po dávkách (docs/letaky.md, „Agent“): {@code offset = 0}
   * nahradí stránky předchozího pokusu, další dávka navazuje přesně za poslední uloženou stránkou.
   * Dávky drží jeden multipart request pod limitem částí Tomcatu i pod
   * {@code spring.servlet.multipart.max-request-size} i u letáku s {@code app.leaflet.max-pages}
   * stránkami. Jen JPEG/PNG: stejný obrázek dostane model i moderátor, výřezy položek
   * ({@code bbox}) jsou relativní k němu.
   *
   * <p>Soubory a databáze se drží v kroku: staré soubory se mažou až PO commitu (rollback by jinak
   * vrátil řádky bez souborů) a nově zapsané se při rollbacku uklidí (jinak by zůstaly bez řádku,
   * mimo dosah retence).
   */
  @Transactional
  public int storePages(Long id, OffsetDateTime leaseUntil, int offset, List<byte[]> pages) {
    Leaflet leaflet = requireLeased(id, leaseUntil);
    if (pages.isEmpty() || offset < 0 || offset + pages.size() > properties.getMaxPages()) {
      throw new ValidationException(ErrorCode.LEAFLET_FILE_INVALID, properties.getMaxFileMb());
    }
    List<LeafletFileType> types = new ArrayList<>();
    for (byte[] content : pages) {
      types.add(LeafletFileType.detect(content)
          .filter(t -> t == LeafletFileType.JPEG || t == LeafletFileType.PNG)
          .orElseThrow(() -> new ValidationException(ErrorCode.LEAFLET_FILE_INVALID, properties.getMaxFileMb())));
    }
    List<LeafletPage> existing = pageRepository.findByLeafletIdOrderByPageNoAsc(id);
    List<String> obsoleteKeys = new ArrayList<>();
    if (offset == 0) {
      existing.forEach(p -> obsoleteKeys.add(p.getStorageKey()));
      pageRepository.deleteAll(existing);
      pageRepository.flush();
    } else if (existing.size() != offset) {
      // Dávka nenavazuje (ztracená předchozí dávka, souběžný pokus) — agent začne znovu od 0.
      throw new ValidationException(ErrorCode.LEAFLET_STATE_INVALID);
    }
    List<String> storedKeys = new ArrayList<>();
    deleteFilesOnOutcome(obsoleteKeys, storedKeys);
    int pageNo = offset + 1;
    for (int i = 0; i < pages.size(); i++) {
      byte[] content = pages.get(i);
      int[] size = dimensions(content);
      String key = mediaStorage.storeLeafletFile(content, types.get(i).extension());
      storedKeys.add(key);
      pageRepository.save(LeafletPage.builder()
          .leafletId(id).pageNo(pageNo++).storageKey(key).imageSha256(sha256(content))
          .width(size[0]).height(size[1]).build());
    }
    leaflet.setPageCount(offset + pages.size());
    return offset + pages.size();
  }

  /** Celý leták jednou dávkou (ruční nástroje, testy). */
  @Transactional
  public int storePages(Long id, OffsetDateTime leaseUntil, List<byte[]> pages) {
    return storePages(id, leaseUntil, 0, pages);
  }

  /**
   * Stránky letáku, které už model přečetl — v předchozím pokusu nebo v jiném letáku se stejným
   * obrázkem stránky. Agent je modelu znovu neposílá (docs/letaky.md, „Co se čte jen jednou").
   */
  @Transactional
  public List<PageReading> readings(Long id, OffsetDateTime leaseUntil) {
    requireLeased(id, leaseUntil);
    pageRepository.touchReadings(id, OffsetDateTime.now());
    List<PageReading> result = new ArrayList<>();
    for (Object[] row : pageRepository.findReadings(id)) {
      try {
        result.add(new PageReading(((Number) row[0]).intValue(), (String) row[1],
            objectMapper.readValue((String) row[2], new TypeReference<Map<String, Object>>() { })));
      } catch (JsonProcessingException e) {
        log.warn("Přečtení stránky {} letáku {} nejde načíst — přečte se znovu", row[0], id, e);
      }
    }
    return result;
  }

  /**
   * Uloží přečtení hned po stránce, aby ho nezahodila chyba jiné stránky ani odeslání výsledku.
   * Platí první zápis; {@code replace} pošle agent, jen když uložené přečtení neprošlo jeho
   * kontrolou — jinak by se taková stránka četla při každém dalším pokusu.
   */
  @Transactional
  public void saveReading(Long id, OffsetDateTime leaseUntil, int pageNo, String model, Map<String, Object> data,
      boolean replace) {
    requireLeased(id, leaseUntil);
    LeafletPage page = pageRepository.findByLeafletIdAndPageNo(id, pageNo)
        .orElseThrow(() -> new ValidationException(ErrorCode.LEAFLET_STATE_INVALID));
    String json = toJson(data);
    if (json == null || page.getImageSha256() == null) {
      throw new ValidationException(ErrorCode.LEAFLET_STATE_INVALID);
    }
    if (replace) {
      pageRepository.replaceReading(page.getImageSha256(), truncate(model, 100), json);
    } else {
      pageRepository.insertReading(page.getImageSha256(), truncate(model, 100), json);
    }
  }

  /** Po commitu smaže nahrazené soubory, po rollbacku nově zapsané. */
  private void deleteFilesOnOutcome(List<String> afterCommit, List<String> afterRollback) {
    TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
      @Override
      public void afterCompletion(int status) {
        List<String> keys = status == STATUS_COMMITTED ? afterCommit : afterRollback;
        for (String key : keys) {
          try {
            deleteQuietly(key);
          } catch (RuntimeException e) {
            log.warn("Soubor letáku {} se nepodařilo smazat", key, e);
          }
        }
      }
    });
  }

  /**
   * Výsledek rozpoznání — jen návrh. Nahradí položky předchozího pokusu, dohledá kandidáty
   * a leták předá moderátorovi ({@code RECOGNIZED}). Výsledek k už ukončenému letáku nebo ze
   * staršího pronájmu se ignoruje (agent nedostal odpověď a hlásí znovu).
   */
  @Transactional
  public void submitResult(Long id, ResultRequest request) {
    Leaflet leaflet = leafletRepository.findForUpdateById(id)
        .orElseThrow(() -> new NotFoundException(ErrorCode.LEAFLET_NOT_FOUND));
    if (leaflet.getStatus() != LeafletStatus.PROCESSING || !sameLease(leaflet, request.leaseUntil())) {
      log.warn("Výsledek letáku {} mimo platný pronájem (stav {}) — ignoruje se", id, leaflet.getStatus());
      return;
    }
    List<ResultItem> items = request.items() == null ? List.of() : request.items();
    if (items.size() > properties.getMaxItems()) {
      throw new ValidationException(ErrorCode.LEAFLET_FILE_INVALID, properties.getMaxFileMb());
    }
    if (leaflet.getChain() == null && request.chainId() != null) {
      // Řetězec jiné země by letáku dal i cizí měnu (LeafletApprovalService) — starší agent
      // zemi úlohy nezná a páruje jen podle názvu.
      String country = countryOf(leaflet);
      chainRepository.findById(request.chainId())
          .filter(chain -> chain.getCountry().equals(country))
          .ifPresent(leaflet::setChain);
    }
    leaflet.setTitle(truncate(request.title(), 200));
    LocalDate from = request.validFrom();
    LocalDate to = request.validTo();
    if (from != null && to != null && from.isAfter(to)) {
      from = null;
      to = null;
    }
    leaflet.setValidFrom(from);
    leaflet.setValidTo(to);
    leaflet.setModels(toJson(request.models()));
    itemRepository.deleteByLeafletId(id);
    itemRepository.flush();
    int seq = 1;
    List<LeafletItem> saved = new ArrayList<>();
    for (ResultItem item : items) {
      LeafletItem entity = toEntity(id, seq, item, leaflet.getPageCount());
      if (entity == null) continue;
      seq++;
      saved.add(entity);
    }
    Long chainId = leaflet.getChain() == null ? null : leaflet.getChain().getId();
    for (LeafletItem item : saved) {
      item.setCandidates(candidatesJson(item.getName(), chainId));
    }
    itemRepository.saveAll(saved);
    leaflet.setStatus(LeafletStatus.RECOGNIZED);
    leaflet.setProcessedAt(OffsetDateTime.now());
    leaflet.setLeaseUntil(null);
    leaflet.setLastError(null);
  }

  /**
   * {@code resultRejected}: server odmítl obsah výsledku (např. přes {@code max-items}). Ze stejných
   * přečtení by vznikl znovu, leták proto selže hned a přečtení se smažou. Nové čtení spustí až
   * moderátor návratem do fronty. Výpadek při odesílání přečtení nemaže.
   */
  @Transactional
  public void fail(Long id, String error, OffsetDateTime leaseUntil, boolean resultRejected) {
    Leaflet leaflet = leafletRepository.findForUpdateById(id)
        .orElseThrow(() -> new NotFoundException(ErrorCode.LEAFLET_NOT_FOUND));
    if (leaflet.getStatus() != LeafletStatus.PROCESSING) {
      log.warn("Chyba letáku {} nahlášená mimo zpracování (stav {}) — ignoruje se", id, leaflet.getStatus());
      return;
    }
    if (leaseUntil != null && !sameLease(leaflet, leaseUntil)) {
      log.warn("Chyba letáku {} z neplatného pronájmu — ignoruje se", id);
      return;
    }
    leaflet.setLeaseUntil(null);
    leaflet.setLastError(truncate(error, 500));
    if (resultRejected) {
      pageRepository.deleteReadings(id);
    }
    leaflet.setStatus(resultRejected || leaflet.getAttempts() >= properties.getMaxAttempts()
        ? LeafletStatus.FAILED : LeafletStatus.QUEUED);
  }

  // --- zdroje

  @Transactional(readOnly = true)
  public List<SourceDue> sourcesDue() {
    return sourceRepository.findDue(OffsetDateTime.now()).stream()
        .map(s -> new SourceDue(s.getId(), s.getChain().getId(), s.getChain().getName(), s.getName(),
            s.getFetchKind().name(), s.getUrl(), s.getLinkPattern(), properties.getMaxLinksPerSource(),
            LeafletSourceAdminService.allowedHostList(s.getAllowedHosts())))
        .toList();
  }

  @Transactional
  public void sourceChecked(Long id, String error) {
    LeafletSource source = sourceRepository.findById(id)
        .orElseThrow(() -> new NotFoundException(ErrorCode.LEAFLET_SOURCE_NOT_FOUND));
    source.setLastCheckedAt(OffsetDateTime.now());
    source.setLastError(truncate(error, 500));
  }

  @Transactional(readOnly = true)
  public List<ChainInfo> chains() {
    return chainRepository.findAll().stream()
        .filter(c -> !c.isHidden() && ChainStatus.SELECTABLE.contains(c.getStatus()))
        .map(c -> new ChainInfo(c.getId(), c.getName(), c.getCountry(), c.getAliases()))
        .sorted((a, b) -> a.name().compareToIgnoreCase(b.name()))
        .toList();
  }

  // --- kandidáti (sdílené s moderací při změně názvu nebo řetězce)

  /** JSON pole {@code [{"productId":…, "score":…}]} — jen návrh, nic se nepropojuje. */
  String candidatesJson(String name, Long chainId) {
    if (name == null || name.isBlank()) return "[]";
    List<Map<String, Object>> list = new ArrayList<>();
    for (Object[] row : itemRepository.findCandidates(name, chainId, properties.getCandidateMinSimilarity(),
        properties.getCandidatesPerItem())) {
      Map<String, Object> c = new LinkedHashMap<>();
      c.put("productId", ((Number) row[0]).longValue());
      c.put("score", Math.round(((Number) row[1]).doubleValue() * 100) / 100.0);
      list.add(c);
    }
    return toJson(list);
  }

  // --- retence souborů

  /**
   * Smaže soubor a stránky letáků po retenci (docs/letaky.md, „Zásady"). Rozpoznaná data
   * a oznámení zůstávají; detail letáku pak jen nemá obrázky. Stejně dlouho od posledního
   * použití se drží i přečtení stránek.
   */
  @Scheduled(cron = "0 40 3 * * *", zone = "Europe/Prague")
  @Transactional
  public void purgeFiles() {
    LocalDate validBefore = LocalDate.now().minusDays(properties.getFileRetentionDays());
    OffsetDateTime createdBefore = OffsetDateTime.now().minusDays(properties.getFileRetentionDays());
    List<Leaflet> purgeable = leafletRepository.findPurgeable(validBefore, createdBefore, 200);
    for (Leaflet leaflet : purgeable) {
      deleteQuietly(leaflet.getFileStorageKey());
      leaflet.setFileStorageKey(null);
      for (LeafletPage page : pageRepository.findByLeafletIdOrderByPageNoAsc(leaflet.getId())) {
        deleteQuietly(page.getStorageKey());
        page.setStorageKey(null);
      }
      leaflet.setFilesPurgedAt(OffsetDateTime.now());
    }
    pageRepository.deleteReadingsUnusedSince(createdBefore);
    if (!purgeable.isEmpty()) {
      log.info("Retence letáků: smazány soubory {} letáků", purgeable.size());
    }
  }

  // --- pomocné

  private Leaflet requireLeased(Long id, OffsetDateTime leaseUntil) {
    Leaflet leaflet = leafletRepository.findForUpdateById(id)
        .orElseThrow(() -> new NotFoundException(ErrorCode.LEAFLET_NOT_FOUND));
    if (leaflet.getStatus() != LeafletStatus.PROCESSING || !sameLease(leaflet, leaseUntil)) {
      throw new ValidationException(ErrorCode.LEAFLET_STATE_INVALID);
    }
    return leaflet;
  }

  /** Bez leaseUntil (ruční nástroj) platí jen kontrola stavu. */
  private static boolean sameLease(Leaflet leaflet, OffsetDateTime leaseUntil) {
    return leaseUntil == null || (leaflet.getLeaseUntil() != null && leaseUntil.isEqual(leaflet.getLeaseUntil()));
  }

  /** Položka z výstupu modelu → návrh; nesmyslné hodnoty se zahodí, ne opraví. */
  private LeafletItem toEntity(Long leafletId, int seq, ResultItem item, int pageCount) {
    String name = truncate(blankToNull(item.name()), MAX_TEXT);
    if (name == null && blankToNull(item.rawText()) == null) return null;
    int page = item.page() == null ? 1 : item.page();
    if (page < 1 || (pageCount > 0 && page > pageCount)) page = 1;
    NetContentUom uom = parseUom(item.netContentUom());
    BigDecimal content = netContent(item.netContentValue());
    // Váhové zboží gramáž nemá (formular-zbozi.md) — model ji občas pošle i tak.
    if (uom == null || content == null || Boolean.TRUE.equals(item.variableWeight())) {
      uom = null;
      content = null;
    }
    PriceKind kind = parseKind(item.priceKind());
    Integer qty = item.multibuyQty() != null && item.multibuyQty() >= 2 && item.multibuyQty() <= 99 ? item.multibuyQty() : null;
    BigDecimal total = positive(item.multibuyTotal(), MAX_AMOUNT);
    if (kind == PriceKind.MULTIBUY && (qty == null || total == null)) {
      kind = PriceKind.PROMO;
      qty = null;
      total = null;
    } else if (kind != PriceKind.MULTIBUY) {
      qty = null;
      total = null;
    }
    LocalDate from = item.validFrom();
    LocalDate to = item.validTo();
    if (from != null && to != null && from.isAfter(to)) {
      from = null;
      to = null;
    }
    BigDecimal[] bbox = bbox(item);
    return LeafletItem.builder()
        .leafletId(leafletId)
        .pageNo(page)
        .seq(seq)
        .bboxX(bbox == null ? null : bbox[0])
        .bboxY(bbox == null ? null : bbox[1])
        .bboxW(bbox == null ? null : bbox[2])
        .bboxH(bbox == null ? null : bbox[3])
        .rawText(truncate(blankToNull(item.rawText()), 1000))
        .name(name)
        .brand(truncate(blankToNull(item.brand()), 120))
        .netContentValue(content == null ? null : content.setScale(3, RoundingMode.HALF_UP))
        .netContentUom(uom)
        .variableWeight(Boolean.TRUE.equals(item.variableWeight()))
        .quantityBasis(Boolean.TRUE.equals(item.variableWeight())
            ? ("PER_L".equals(item.quantityBasis()) ? QuantityBasis.PER_L : QuantityBasis.PER_KG) : null)
        .priceAmount(positive(item.price(), MAX_AMOUNT))
        .regularPrice(positive(item.regularPrice(), MAX_AMOUNT))
        .priceKind(kind)
        .multibuyQty(qty)
        .multibuyTotal(total)
        .validFrom(from)
        .validTo(to)
        .confidence(item.confidence() == null ? null
            : BigDecimal.valueOf(Math.max(0, Math.min(1, item.confidence()))).setScale(2, RoundingMode.HALF_UP))
        .build();
  }

  private static BigDecimal[] bbox(ResultItem item) {
    if (item.x() == null || item.y() == null || item.w() == null || item.h() == null) return null;
    double x = clamp(item.x());
    double y = clamp(item.y());
    double w = Math.min(clamp(item.w()), 1 - x);
    double h = Math.min(clamp(item.h()), 1 - y);
    if (w <= 0 || h <= 0) return null;
    return new BigDecimal[] {scale5(x), scale5(y), scale5(w), scale5(h)};
  }

  private static double clamp(double v) {
    return Double.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;
  }

  private static BigDecimal scale5(double v) {
    return BigDecimal.valueOf(v).setScale(5, RoundingMode.HALF_UP);
  }

  private static NetContentUom parseUom(String raw) {
    if (raw == null) return null;
    try {
      NetContentUom uom = NetContentUom.valueOf(raw.trim().toUpperCase());
      return uom == NetContentUom.PCS ? null : uom;
    } catch (IllegalArgumentException e) {
      return null;
    }
  }

  private static PriceKind parseKind(String raw) {
    if (raw == null) return PriceKind.PROMO;
    try {
      PriceKind kind = PriceKind.valueOf(raw.trim().toUpperCase());
      return kind == PriceKind.CLUB_CARD || kind == PriceKind.MULTIBUY ? kind : PriceKind.PROMO;
    } catch (IllegalArgumentException e) {
      return PriceKind.PROMO;
    }
  }

  /** Gramáž na tři místa jako ruční oprava (LeafletModerationService.apply) — 0,125 kg je 0,125, ne 0,13. */
  private static BigDecimal netContent(BigDecimal value) {
    return value == null || value.signum() <= 0 || value.compareTo(MAX_NET_CONTENT) > 0
        ? null : value.setScale(3, RoundingMode.HALF_UP);
  }

  /** Peněžní částka na haléře. */
  private static BigDecimal positive(BigDecimal value, BigDecimal max) {
    return value == null || value.signum() <= 0 || value.compareTo(max) > 0 ? null : value.setScale(2, RoundingMode.HALF_UP);
  }

  private int[] dimensions(byte[] content) {
    try (ImageInputStream in = ImageIO.createImageInputStream(new ByteArrayInputStream(content))) {
      Iterator<ImageReader> readers = ImageIO.getImageReaders(in);
      if (!readers.hasNext()) throw new IOException("no reader");
      ImageReader reader = readers.next();
      try {
        reader.setInput(in);
        return new int[] {reader.getWidth(0), reader.getHeight(0)};
      } finally {
        reader.dispose();
      }
    } catch (IOException e) {
      throw new ValidationException(ErrorCode.LEAFLET_FILE_INVALID, e, properties.getMaxFileMb());
    }
  }

  private void deleteQuietly(String key) {
    if (key != null) mediaStorage.delete(key);
  }

  private String toJson(Object value) {
    if (value == null) return null;
    try {
      return objectMapper.writeValueAsString(value);
    } catch (JsonProcessingException e) {
      return null;
    }
  }

  static String sha256(byte[] content) {
    try {
      return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
    } catch (NoSuchAlgorithmException e) {
      throw new IllegalStateException(e);
    }
  }

  private static String blankToNull(String s) {
    return s == null || s.isBlank() ? null : s.trim();
  }

  private static String truncate(String s, int max) {
    return s == null ? null : s.length() <= max ? s : s.substring(0, max);
  }
}
