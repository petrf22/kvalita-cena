package cz.kvalitacena.service;

import cz.kvalitacena.controller.LeafletDetailView;
import cz.kvalitacena.db.entity.AnnouncementStatus;
import cz.kvalitacena.db.entity.Category;
import cz.kvalitacena.db.entity.Leaflet;
import cz.kvalitacena.db.entity.LeafletItem;
import cz.kvalitacena.db.entity.LeafletItemStatus;
import cz.kvalitacena.db.entity.LeafletStatus;
import cz.kvalitacena.db.entity.PriceAnnouncement;
import cz.kvalitacena.db.entity.PriceKind;
import cz.kvalitacena.db.entity.Product;
import cz.kvalitacena.db.entity.QuantityBasis;
import cz.kvalitacena.db.entity.RetailChain;
import cz.kvalitacena.db.entity.UnitBase;
import cz.kvalitacena.config.I18nProperties;
import cz.kvalitacena.db.repo.CategoryRepository;
import cz.kvalitacena.db.repo.LeafletItemRepository;
import cz.kvalitacena.db.repo.LeafletRepository;
import cz.kvalitacena.db.repo.PriceAnnouncementRepository;
import cz.kvalitacena.db.repo.ProductRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.NotFoundException;
import cz.kvalitacena.exception.ValidationException;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;

/**
 * Schválení akčního letáku (docs/letaky.md, „Moderace", krok 4) — JEDINÉ místo, kde z letáku
 * vzniká zboží a {@link PriceAnnouncement}. Celé v jedné transakci: chyba u kterékoli položky
 * (neúplná, kolize se zveřejněnou akcí) vrátí všechno a moderátor dostane číslo položky.
 * Oznámení do agg.* ani do core.price_observation nevstupuje (docs/letaky.md, „Zásady").
 */
@Service
@RequiredArgsConstructor
public class LeafletApprovalService {

  private static final ZoneId ZONE = ZoneId.of("Europe/Prague");

  private final LeafletRepository leafletRepository;
  private final LeafletItemRepository itemRepository;
  private final ProductRepository productRepository;
  private final CategoryRepository categoryRepository;
  private final PriceAnnouncementRepository announcementRepository;
  private final ProductCatalogService productCatalogService;
  private final CurrencyResolver currencyResolver;
  private final I18nProperties i18nProperties;
  private final LeafletModerationService moderationService;
  private final ProductScopeService productScopeService;
  private final ProductOverlayService productOverlayService;

  @Transactional
  public LeafletDetailView approve(Long leafletId, Long moderatorId) {
    Leaflet leaflet = leafletRepository.findForUpdateById(leafletId)
        .orElseThrow(() -> new NotFoundException(ErrorCode.LEAFLET_NOT_FOUND));
    if (leaflet.getStatus() != LeafletStatus.RECOGNIZED) {
      throw new ValidationException(ErrorCode.LEAFLET_STATE_INVALID);
    }
    RetailChain chain = leaflet.getChain();
    if (chain == null || leaflet.getValidFrom() == null || leaflet.getValidTo() == null) {
      throw new ValidationException(ErrorCode.LEAFLET_HEADER_INCOMPLETE);
    }
    LocalDate today = LocalDate.now(ZONE);
    if (leaflet.getValidTo().isBefore(today)) {
      throw new ValidationException(ErrorCode.LEAFLET_EXPIRED);
    }
    long pending = itemRepository.countByLeafletIdAndStatus(leafletId, LeafletItemStatus.PENDING);
    if (pending > 0) {
      throw new ValidationException(ErrorCode.LEAFLET_ITEMS_PENDING, pending);
    }
    String currency = currencyResolver.forCountry(chain.getCountry());
    String nameLang = languageOf(chain.getCountry());
    List<LeafletItem> items = itemRepository.findByLeafletIdOrderByPageNoAscSeqAsc(leafletId);
    for (LeafletItem item : items) {
      if (item.getStatus() != LeafletItemStatus.APPROVED) continue;
      String label = String.valueOf(item.getSeq());
      boolean multibuyIncomplete = item.getPriceKind() == PriceKind.MULTIBUY
          && (item.getMultibuyQty() == null || item.getMultibuyTotal() == null);
      if ((item.getPriceAmount() == null && item.getPriceKind() != PriceKind.MULTIBUY) || multibuyIncomplete
          || (item.getProductId() == null && (!item.isCreateProduct() || item.getName() == null))) {
        throw new ValidationException(ErrorCode.LEAFLET_ITEM_INCOMPLETE, label);
      }
      Product product;
      if (item.getProductId() != null) {
        product = productRepository.findById(item.getProductId())
            .orElseThrow(() -> new ValidationException(ErrorCode.LEAFLET_ITEM_INCOMPLETE, label));
        // Zboží mezitím sloučené (moderace duplicit) — akce patří cíli sloučení.
        while (product.getMergedInto() != null) {
          product = product.getMergedInto();
        }
        // Akce řetězce B nesmí viset na zboží, které je jen v řetězci A nebo v jedné provozovně
        // (výběr bez rozsahu, změna řetězce v hlavičce po výběru zboží).
        if (!productScopeService.isAvailableInChain(product, chain)) {
          throw new ValidationException(ErrorCode.LEAFLET_ITEM_PRODUCT_SCOPE, label);
        }
        item.setProductId(product.getId());
      } else {
        Category category = item.getCategoryId() == null ? null : categoryRepository.findById(item.getCategoryId()).orElse(null);
        product = productCatalogService.leafletItem(item.getName(), item.getBrand(), category, item.getNetContentValue(),
            item.getNetContentUom(), item.isVariableWeight(), item.getQuantityBasis(), chain, nameLang, moderatorId,
            label).product();
        item.setProductId(product.getId());
        item.setCreateProduct(false);
      }
      LocalDate from = item.getValidFrom() != null ? item.getValidFrom() : leaflet.getValidFrom();
      LocalDate to = item.getValidTo() != null ? item.getValidTo() : leaflet.getValidTo();
      if (from.isAfter(to)) {
        throw new ValidationException(ErrorCode.LEAFLET_ITEM_INCOMPLETE, label);
      }
      if (announcementRepository.existsByProductIdAndChainIdAndPriceKindAndValidFromAndStatus(
          product.getId(), chain.getId(), item.getPriceKind(), from, AnnouncementStatus.ACTIVE)) {
        throw new ValidationException(ErrorCode.LEAFLET_ANNOUNCEMENT_DUPLICATE, label);
      }
      // Snapshot gramáže jako u observace (docs/letaky.md, „Datový model"): váhové zboží má
      // cenu za kg/l, ostatní za balení vydělenou net_content_base produktu. Gramáž z veřejné
      // vrstvy (applyOverlay bez osobního patche) — zboží z Open Food Facts má v core.product
      // gramáž NULL a 15 Kč za 150g jogurt by jinak vyšlo 15 Kč/kg místo 100 Kč/kg.
      Product effective = productOverlayService.applyOverlay(product, null);
      QuantityBasis basis = quantityBasis(effective);
      BigDecimal netContentBase = basis == QuantityBasis.PACKAGE && effective.getNetContentBase() != null
          && effective.getNetContentBase().signum() > 0 ? effective.getNetContentBase() : BigDecimal.ONE;
      BigDecimal priceAmount = item.getPriceAmount();
      if (item.getPriceKind() == PriceKind.MULTIBUY) {
        // Stejná konvence jako PriceObservationService: částka = součet za N kusů, gramáž × N,
        // takže unit_price vyjde za kg/l/ks po slevě.
        netContentBase = netContentBase.multiply(BigDecimal.valueOf(item.getMultibuyQty()));
        priceAmount = item.getMultibuyTotal();
      }
      PriceAnnouncement announcement = announcementRepository.save(PriceAnnouncement.builder()
          .product(product)
          .chain(chain)
          .priceAmount(priceAmount)
          .currency(currency)
          .priceKind(item.getPriceKind())
          .quantityBasis(basis)
          .multibuyQty(item.getPriceKind() == PriceKind.MULTIBUY ? item.getMultibuyQty() : null)
          .multibuyTotal(item.getPriceKind() == PriceKind.MULTIBUY ? item.getMultibuyTotal() : null)
          .regularPrice(item.getRegularPrice())
          .netContentBase(netContentBase.setScale(6, RoundingMode.HALF_UP))
          .validFrom(from)
          .validTo(to)
          .build());
      item.setAnnouncementId(announcement.getId());
    }
    leaflet.setStatus(LeafletStatus.APPROVED);
    leaflet.setDecidedByUserId(moderatorId);
    leaflet.setDecidedAt(OffsetDateTime.now());
    return moderationService.toDetail(leaflet, moderatorId);
  }

  private static QuantityBasis quantityBasis(Product product) {
    if (!product.isVariableWeight()) return QuantityBasis.PACKAGE;
    return product.getUnitBase() == UnitBase.VOLUME ? QuantityBasis.PER_L : QuantityBasis.PER_KG;
  }

  private String languageOf(String country) {
    String locale = country == null ? null : i18nProperties.getCountryLocale().get(country);
    return locale == null ? null : Locale.forLanguageTag(locale.replace('_', '-')).getLanguage();
  }
}
