package cz.kvalitacena.controller;

import cz.kvalitacena.db.entity.FeedbackThreadStatus;
import cz.kvalitacena.db.entity.FeedbackThreadType;
import cz.kvalitacena.db.repo.AppUserRepository;
import cz.kvalitacena.exception.ErrorCode;
import cz.kvalitacena.exception.UnauthorizedException;
import cz.kvalitacena.security.ViewerContextResolver;
import cz.kvalitacena.service.FeedbackAdminService;
import lombok.RequiredArgsConstructor;
import org.springframework.graphql.data.method.annotation.Argument;
import org.springframework.graphql.data.method.annotation.MutationMapping;
import org.springframework.graphql.data.method.annotation.QueryMapping;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Controller;

import java.time.OffsetDateTime;
import java.util.List;

/**
 * Administrace zpětné vazby — jen {@code auth.app_user.is_admin}, záměrně ne moderátor obsahu
 * (soukromé zprávy nemá vidět každý moderátor). Každá metoda začíná {@code requireAdmin}, stejná
 * konvence jako {@code requireModerator} v {@link ModerationGraphQlController}.
 */
@Controller
@RequiredArgsConstructor
public class FeedbackAdminGraphQlController {

  private final FeedbackAdminService adminService;
  private final ViewerContextResolver viewerContextResolver;
  private final AppUserRepository appUserRepository;

  @QueryMapping
  public AdminFeedbackThreadPage adminFeedbackThreads(@Argument FeedbackThreadType type,
      @Argument FeedbackThreadStatus status, @Argument Integer first, @Argument Integer offset,
      Authentication authentication) {
    requireAdmin(authentication);
    return adminService.threads(type, status, first, offset);
  }

  @QueryMapping
  public int adminFeedbackUnreadCount(Authentication authentication) {
    requireAdmin(authentication);
    return adminService.unreadTotal();
  }

  @QueryMapping
  public AdminFeedbackThread adminFeedbackThread(@Argument Long id, Authentication authentication) {
    requireAdmin(authentication);
    return adminService.openThread(id);
  }

  @QueryMapping
  public FeedbackRatingPage feedbackRatings(@Argument Integer first, @Argument Integer offset,
      Authentication authentication) {
    requireAdmin(authentication);
    return adminService.ratings(first, offset);
  }

  @MutationMapping
  public AdminFeedbackThread adminReplyFeedback(@Argument Long id, @Argument String body,
      Authentication authentication) {
    requireAdmin(authentication);
    return adminService.reply(id, body);
  }

  @MutationMapping
  public AdminFeedbackThread adminAddFeedbackNote(@Argument Long id, @Argument String body,
      Authentication authentication) {
    requireAdmin(authentication);
    return adminService.addNote(id, body);
  }

  @MutationMapping
  public AdminFeedbackThread setFeedbackThreadStatus(@Argument Long id, @Argument FeedbackThreadStatus status,
      Authentication authentication) {
    requireAdmin(authentication);
    return adminService.setStatus(id, status);
  }

  @MutationMapping
  public AdminFeedbackThread setFeedbackMessageHidden(@Argument Long id, @Argument boolean hidden,
      Authentication authentication) {
    requireAdmin(authentication);
    return adminService.setMessageHidden(id, hidden);
  }

  @MutationMapping
  public AdminFeedbackThread blockFeedbackUser(@Argument Long threadId, @Argument String reason,
      @Argument OffsetDateTime until, Authentication authentication) {
    requireAdmin(authentication);
    return adminService.blockAuthor(threadId, reason, until);
  }

  @MutationMapping
  public AdminFeedbackThread unblockFeedbackUser(@Argument Long threadId, Authentication authentication) {
    requireAdmin(authentication);
    return adminService.unblockAuthor(threadId);
  }

  @QueryMapping
  public List<AdminFeedbackBlock> adminFeedbackBlocks(Authentication authentication) {
    requireAdmin(authentication);
    return adminService.activeBlocks();
  }

  @MutationMapping
  public boolean removeFeedbackBlock(@Argument Long id, Authentication authentication) {
    requireAdmin(authentication);
    return adminService.removeBlock(id);
  }

  private void requireAdmin(Authentication authentication) {
    Long userId = viewerContextResolver.resolve(authentication).userId();
    boolean admin = userId != null && appUserRepository.findById(userId).map(u -> u.isAdmin()).orElse(false);
    if (!admin) {
      throw new UnauthorizedException(ErrorCode.FEEDBACK_REQUIRES_ADMIN);
    }
  }
}
