package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.ClientKind;
import cz.kvalitacena.db.entity.FeedbackRatingValue;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.UnauthorizedException;
import cz.kvalitacena.security.ViewerContextResolver;
import cz.kvalitacena.service.FeedbackThreadService;
import jakarta.servlet.http.HttpServletRequest;
import lombok.RequiredArgsConstructor;
import org.springframework.graphql.data.method.annotation.Argument;
import org.springframework.graphql.data.method.annotation.MutationMapping;
import org.springframework.graphql.data.method.annotation.QueryMapping;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;

/**
 * Uživatelská strana zpětné vazby (soukromá vlákna, {@link FeedbackThreadService}). Všechno kromě
 * {@code feedbackSettings}, {@code feedbackUnreadCount} a {@code submitFeedbackRating} vyžaduje
 * přihlášení; autorizace je predikát tady ({@code requireLoggedIn}), stejně jako v
 * {@link MyContributionsGraphQlController}. Druh klienta se čte z hlavičky X-Client-Kind, ne
 * z argumentu — IP ani User-Agent se nečtou vůbec (docs/soukromi.md, „Zpětná vazba").
 */
@Controller
@RequiredArgsConstructor
public class FeedbackGraphQlController {

  private final FeedbackThreadService threadService;
  private final ViewerContextResolver viewerContextResolver;
  private final HttpServletRequest servletRequest;

  @QueryMapping
  public FeedbackSettings feedbackSettings() {
    return threadService.settings();
  }

  /** Pro odznak v menu — nepřihlášený dostane 0, ne chybu (odznak se ptá na každé stránce). */
  @QueryMapping
  public int feedbackUnreadCount(Authentication authentication) {
    Long userId = viewerContextResolver.resolve(authentication).userId();
    return userId == null ? 0 : threadService.unreadCount(userId);
  }

  @QueryMapping
  public FeedbackThreadPage myFeedbackThreads(@Argument Integer first, @Argument Integer offset,
      Authentication authentication) {
    return threadService.myThreads(requireLoggedIn(authentication), first, offset);
  }

  @QueryMapping
  public FeedbackThreadDetail myFeedbackThread(@Argument Long id, Authentication authentication) {
    return threadService.openThread(requireLoggedIn(authentication), id);
  }

  @MutationMapping
  public FeedbackThreadDetail createFeedbackThread(@Argument CreateFeedbackThreadInput input,
      Authentication authentication) {
    return threadService.create(requireLoggedIn(authentication), input, resolveClientKind());
  }

  @MutationMapping
  public FeedbackThreadDetail replyFeedbackThread(@Argument Long id, @Argument String body,
      Authentication authentication) {
    return threadService.reply(requireLoggedIn(authentication), id, body);
  }

  @MutationMapping
  public Boolean deleteFeedbackThread(@Argument Long id, Authentication authentication) {
    threadService.delete(requireLoggedIn(authentication), id);
    return true;
  }

  @MutationMapping
  public Boolean submitFeedbackRating(@Argument FeedbackRatingValue value, @Argument String comment,
      @Argument String appVersion, Authentication authentication) {
    Long userId = viewerContextResolver.resolve(authentication).userId();
    threadService.rate(userId, value, comment, appVersion, resolveClientKind());
    return true;
  }

  private long requireLoggedIn(Authentication authentication) {
    Long userId = viewerContextResolver.resolve(authentication).userId();
    if (userId == null) {
      throw new UnauthorizedException(ErrorCode.FEEDBACK_REQUIRES_LOGIN);
    }
    return userId;
  }

  private ClientKind resolveClientKind() {
    String header = servletRequest.getHeader("X-Client-Kind");
    return "ANDROID".equalsIgnoreCase(header) ? ClientKind.ANDROID : ClientKind.WEB;
  }
}
