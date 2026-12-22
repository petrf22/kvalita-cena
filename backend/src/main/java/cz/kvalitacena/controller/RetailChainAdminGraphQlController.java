package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.ChainStatus;
import cz.kvalitacena.db.entity.RetailChain;
import cz.kvalitacena.db.repo.AppUserRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.UnauthorizedException;
import cz.kvalitacena.service.RetailChainAdminService;
import cz.kvalitacena.security.ViewerContextResolver;
import lombok.RequiredArgsConstructor;
import org.springframework.graphql.data.method.annotation.Argument;
import org.springframework.graphql.data.method.annotation.MutationMapping;
import org.springframework.graphql.data.method.annotation.QueryMapping;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;

/** Správa řetězců (docs/retezce.md) — jen admin. Veřejný výběr je {@code StoreGraphQlController.chains}. */
@Controller
@RequiredArgsConstructor
public class RetailChainAdminGraphQlController {

  private final RetailChainAdminService service;
  private final ViewerContextResolver viewerContextResolver;
  private final AppUserRepository appUserRepository;

  @QueryMapping
  public RetailChainPage adminChains(@Argument String query, @Argument String country, @Argument ChainStatus status,
      @Argument Boolean hidden, @Argument Integer first, @Argument Integer offset, Authentication authentication) {
    requireAdmin(authentication);
    return service.list(query, country, status, hidden, first, offset);
  }

  @MutationMapping
  public RetailChain createChain(@Argument String country, @Argument RetailChainInput input,
      Authentication authentication) {
    requireAdmin(authentication);
    return service.create(country, input);
  }

  @MutationMapping
  public RetailChain updateChain(@Argument Long id, @Argument int version, @Argument RetailChainInput input,
      Authentication authentication) {
    requireAdmin(authentication);
    return service.update(id, version, input);
  }

  @MutationMapping
  public RetailChain setChainHidden(@Argument Long id, @Argument boolean hidden, Authentication authentication) {
    requireAdmin(authentication);
    return service.setHidden(id, hidden);
  }

  private void requireAdmin(Authentication authentication) {
    Long userId = viewerContextResolver.resolve(authentication).userId();
    if (userId == null || !appUserRepository.findById(userId).map(u -> u.isAdmin()).orElse(false)) {
      throw new UnauthorizedException(ErrorCode.CHAIN_REQUIRES_ADMIN);
    }
  }
}
