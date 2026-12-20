package cz.kvalitacena.controller;

import cz.kvalitacena.config.LeafletProperties;
import cz.kvalitacena.db.entity.LeafletItemStatus;
import cz.kvalitacena.db.entity.LeafletStatus;
import cz.kvalitacena.db.entity.Product;
import cz.kvalitacena.db.repo.AppUserRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.UnauthorizedException;
import cz.kvalitacena.security.ViewerContext;
import cz.kvalitacena.security.ViewerContextResolver;
import cz.kvalitacena.service.LeafletApprovalService;
import cz.kvalitacena.service.LeafletModerationService;
import cz.kvalitacena.service.LeafletSourceAdminService;
import cz.kvalitacena.service.PriceAnnouncementService;
import cz.kvalitacena.service.fx.FxRateService;
import lombok.RequiredArgsConstructor;
import org.springframework.graphql.data.method.annotation.Argument;
import org.springframework.graphql.data.method.annotation.BatchMapping;
import org.springframework.graphql.data.method.annotation.ContextValue;
import org.springframework.graphql.data.method.annotation.MutationMapping;
import org.springframework.graphql.data.method.annotation.QueryMapping;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Akční letáky (docs/letaky.md): moderace ({@code requireModerator}), zdroje jen pro admina
 * ({@code requireAdmin}, vzor FeedbackAdminGraphQlController) a veřejné čtení akcí u zboží.
 */
@Controller
@RequiredArgsConstructor
public class LeafletGraphQlController {

  private static final ZoneId ZONE = ZoneId.of("Europe/Prague");

  private final LeafletModerationService moderationService;
  private final LeafletApprovalService approvalService;
  private final LeafletSourceAdminService sourceAdminService;
  private final PriceAnnouncementService announcementService;
  private final LeafletProperties properties;
  private final ViewerContextResolver viewerContextResolver;
  private final AppUserRepository appUserRepository;
  private final FxRateService fxRateService;

  // --- moderace

  @QueryMapping
  public LeafletPageResult moderationLeaflets(@Argument LeafletStatus status, @Argument Integer first,
      @Argument Integer offset, Authentication authentication) {
    requireModerator(authentication);
    return moderationService.list(status, first, offset);
  }

  @QueryMapping
  public LeafletDetailView moderationLeaflet(@Argument Long id, Authentication authentication) {
    return moderationService.detail(id, requireModerator(authentication));
  }

  @QueryMapping
  public LeafletSettings leafletSettings(Authentication authentication) {
    requireModerator(authentication);
    return new LeafletSettings(properties.getBulkApproveMinConfidence(), properties.getMaxFileMb());
  }

  @MutationMapping
  public LeafletDetailView updateLeafletHeader(@Argument Long id, @Argument LeafletHeaderInput input,
      Authentication authentication) {
    return moderationService.updateHeader(id, input, requireModerator(authentication));
  }

  @MutationMapping
  public LeafletItemView updateLeafletItem(@Argument Long id, @Argument LeafletItemInput input,
      Authentication authentication) {
    return moderationService.updateItem(id, input, requireModerator(authentication));
  }

  @MutationMapping
  public LeafletItemView addLeafletItem(@Argument Long leafletId, @Argument LeafletItemInput input,
      Authentication authentication) {
    return moderationService.addItem(leafletId, input, requireModerator(authentication));
  }

  @MutationMapping
  public List<LeafletItemView> setLeafletItemsStatus(@Argument List<Long> ids, @Argument LeafletItemStatus status,
      Authentication authentication) {
    return moderationService.setItemsStatus(ids, status, requireModerator(authentication));
  }

  @MutationMapping
  public LeafletDetailView approveLeaflet(@Argument Long id, Authentication authentication) {
    return approvalService.approve(id, requireModerator(authentication));
  }

  @MutationMapping
  public LeafletDetailView rejectLeaflet(@Argument Long id, @Argument String reason, Authentication authentication) {
    return moderationService.reject(id, reason, requireModerator(authentication));
  }

  @MutationMapping
  public LeafletDetailView requeueLeaflet(@Argument Long id, Authentication authentication) {
    return moderationService.requeue(id, requireModerator(authentication));
  }

  @MutationMapping
  public boolean withdrawPriceAnnouncement(@Argument Long id, @Argument String reason, Authentication authentication) {
    requireModerator(authentication);
    moderationService.withdrawAnnouncement(id, reason);
    return true;
  }

  // --- zdroje (admin)

  @QueryMapping
  public List<LeafletSourceView> leafletSources(Authentication authentication) {
    requireAdmin(authentication);
    return sourceAdminService.list();
  }

  @MutationMapping
  public LeafletSourceView createLeafletSource(@Argument LeafletSourceInput input, Authentication authentication) {
    requireAdmin(authentication);
    return sourceAdminService.create(input);
  }

  @MutationMapping
  public LeafletSourceView updateLeafletSource(@Argument Long id, @Argument LeafletSourceInput input,
      Authentication authentication) {
    requireAdmin(authentication);
    return sourceAdminService.update(id, input);
  }

  @MutationMapping
  public boolean deleteLeafletSource(@Argument Long id, Authentication authentication) {
    requireAdmin(authentication);
    return sourceAdminService.delete(id);
  }

  @MutationMapping
  public LeafletSourceView checkLeafletSourceNow(@Argument Long id, Authentication authentication) {
    requireAdmin(authentication);
    return sourceAdminService.checkNow(id);
  }

  // --- veřejné čtení

  @BatchMapping(typeName = "Product", field = "announcements")
  public Map<Product, List<PriceAnnouncementView>> productAnnouncements(List<Product> products) {
    Map<Long, List<PriceAnnouncementView>> byProduct = announcementService
        .currentForProducts(products.stream().map(Product::getId).distinct().toList());
    Map<Product, List<PriceAnnouncementView>> result = new LinkedHashMap<>();
    products.forEach(p -> result.put(p, byProduct.getOrDefault(p.getId(), List.of())));
    return result;
  }

  /**
   * Přepočet jednotkové ceny do zobrazovací měny kurzem k začátku platnosti akce (docs/lokalizace.md
   * — kurz k datu ceny, nikdy dnešní). Budoucí akce: kurz k dnešku, protože budoucí lístek není.
   */
  @BatchMapping(typeName = "PriceAnnouncement", field = "converted")
  public Map<PriceAnnouncementView, ConvertedPrice> announcementConverted(List<PriceAnnouncementView> announcements,
      @ContextValue(name = "displayCurrency", required = false) String displayCurrency) {
    LocalDate today = LocalDate.now(ZONE);
    Map<PriceAnnouncementView, ConvertedPrice> result = new LinkedHashMap<>();
    for (PriceAnnouncementView a : announcements) {
      LocalDate rateAt = a.validFrom().isAfter(today) ? today : a.validFrom();
      result.put(a, displayCurrency == null || a.unitPrice() == null ? null
          : ConvertedPrice.from(fxRateService.convert(a.unitPrice(), a.currency(), displayCurrency, rateAt)));
    }
    return result;
  }

  private Long requireModerator(Authentication authentication) {
    ViewerContext viewer = viewerContextResolver.resolve(authentication);
    if (!viewer.moderator()) {
      throw new UnauthorizedException(ErrorCode.MODERATION_REQUIRES_ROLE);
    }
    return viewer.userId();
  }

  private void requireAdmin(Authentication authentication) {
    Long userId = viewerContextResolver.resolve(authentication).userId();
    boolean admin = userId != null && appUserRepository.findById(userId).map(u -> u.isAdmin()).orElse(false);
    if (!admin) {
      throw new UnauthorizedException(ErrorCode.LEAFLET_REQUIRES_ADMIN);
    }
  }
}
