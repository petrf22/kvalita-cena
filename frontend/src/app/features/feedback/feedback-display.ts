import { FeedbackThreadStatus } from '../../models/generated/enums';

/** Klíč v `history.state` — detail právě založeného vlákna poděkuje za odeslání. */
export const FEEDBACK_CREATED_STATE = 'feedbackCreated';

/**
 * Předvolba `nz-tag` ke stavu vlákna — modrá „čeká na správce", zelená „odpovězeno/vyřešeno",
 * šedá pro přečtené a uzavřené. Barvy si drží ng-zorro, appka žádný vlastní odstín nepřidává.
 */
export function feedbackStatusColor(status: FeedbackThreadStatus): string {
  switch (status) {
    case FeedbackThreadStatus.New:
      return 'processing';
    case FeedbackThreadStatus.Answered:
    case FeedbackThreadStatus.Resolved:
      return 'success';
    default:
      return 'default';
  }
}
