package cz.kvalitacena.service;

import cz.kvalitacena.controller.PriceAnnouncementView;
import cz.kvalitacena.db.entity.PriceAnnouncement;
import cz.kvalitacena.db.repo.PriceAnnouncementRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Čtení akcí z letáků (docs/letaky.md). Jen čtecí vrstva nad core.price_announcement — nic
 * z toho nejde do agg.* ani do grafu vývoje ceny.
 */
@Service
@RequiredArgsConstructor
public class PriceAnnouncementService {

  private static final ZoneId ZONE = ZoneId.of("Europe/Prague");

  private final PriceAnnouncementRepository repository;

  /** Běžící a budoucí aktivní akce po zboží; skončené akce se nevracejí. */
  @Transactional(readOnly = true)
  public Map<Long, List<PriceAnnouncementView>> currentForProducts(Collection<Long> productIds) {
    if (productIds.isEmpty()) return Map.of();
    return repository.findCurrentForProducts(productIds, LocalDate.now(ZONE)).stream()
        .collect(Collectors.groupingBy(a -> a.getProduct().getId(), LinkedHashMap::new,
            Collectors.mapping(PriceAnnouncementService::toView, Collectors.toList())));
  }

  static PriceAnnouncementView toView(PriceAnnouncement a) {
    return new PriceAnnouncementView(a.getId(), a.getChain(), a.getPriceAmount(), a.getCurrency(), a.getPriceKind(),
        a.getQuantityBasis(), a.getMultibuyQty(), a.getMultibuyTotal(), a.getRegularPrice(), a.getUnitPrice(),
        a.getValidFrom(), a.getValidTo(), a.getOrigin());
  }
}
